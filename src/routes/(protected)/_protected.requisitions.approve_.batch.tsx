import { useQueryClient } from '@tanstack/react-query';
import type { ErrorComponentProps, HistoryState } from '@tanstack/react-router';
import { createFileRoute, redirect, useRouterState } from '@tanstack/react-router';
import { isAxiosError } from 'axios';
import { ClipboardCheckIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { ErrorFallback } from '@/components/app-shell/error-fallback';
import { DataTableEmpty } from '@/components/data-table/data-table';
import { DiscardChangesDialog } from '@/components/display/discard-changes-dialog';
import { DraftStatus, DraftStatusSkeleton } from '@/components/display/draft-status';
import { InvalidSubmitDialog } from '@/components/display/invalid-submit-dialog';
import { ActionTooltip } from '@/components/shared/action-tooltip';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Workspace,
  WorkspaceContent,
  WorkspaceDescription,
  WorkspaceFooter,
  WorkspaceHeader,
  WorkspaceHeading,
  WorkspaceIcon,
  WorkspaceTitle,
} from '@/components/workspace/workspace';
import { requireRouteRights } from '@/features/auth/lib/access';
import { supervisoryNodesWithRight } from '@/features/auth/lib/requisition-access';
import { currencySettingsOptions } from '@/features/reference-data/api/queries';
import {
  approveBatchRequisitions,
  fetchBatchRequisitions,
  saveBatchRequisitions,
} from '@/features/requisitions/api/api';
import { batchRequisitionsOptions } from '@/features/requisitions/api/queries';
import { BatchCards } from '@/features/requisitions/components/batch-cards';
import { BatchContext } from '@/features/requisitions/components/batch-context';
import { BatchGrid, type BatchGridHandle } from '@/features/requisitions/components/batch-grid';
import { batchFieldId } from '@/features/requisitions/components/batch-quantity';
import { RemovedCopyDialog } from '@/features/requisitions/components/removed-copy-dialog';
import {
  RequisitionCopyBadge,
  RequisitionCopyContext,
  RequisitionCopyNotice,
} from '@/features/requisitions/components/requisition-copy-notice';
import { RequisitionOutdatedAlert } from '@/features/requisitions/components/requisition-outdated-alert';
import { RequisitionPricesNotice } from '@/features/requisitions/components/requisition-prices-notice';
import { SetAllApprovedZeroButton } from '@/features/requisitions/components/set-all-approved-zero-button';
import { type BatchDrafts, useBatchDrafts } from '@/features/requisitions/hooks/use-batch-drafts';
import { removeApprovedFromLists } from '@/features/requisitions/lib/approval-cache';
import {
  batchApprovable,
  batchIds,
  batchLabel,
  batchQuantityEditable,
  batchRows,
  batchSaveBody,
  lineInvalid,
  orderBatch,
  parseBatchResult,
} from '@/features/requisitions/lib/batch';
import {
  type BatchReason,
  batchReason,
  batchReasonText,
} from '@/features/requisitions/lib/batch-reason';
import { recoverBatchApprovals } from '@/features/requisitions/lib/batch-recovery';
import type { BatchResponse } from '@/features/requisitions/lib/batch-types';
import { prepareRequisitionAccess } from '@/features/requisitions/lib/offline-access';
import {
  type BatchMembership,
  cachedBatchMembership,
  captureBatch,
  fetchBatchMembership,
  readBatch,
  verifyBatchMembership,
} from '@/features/requisitions/lib/offline-batch';
import {
  beginCopy,
  confirmBatchApproval,
  RequisitionCopyRemovedError,
  readCopy,
  retireCopy,
} from '@/features/requisitions/lib/offline-copies';
import { useCardLayout } from '@/hooks/use-card-view';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText, isSilentApiError } from '@/lib/api-error';
import { DraftConflictError } from '@/lib/draft-store';
import { getFlag } from '@/lib/feature-flags';
import { queryKeys } from '@/lib/key-factory';
import { onlineOrDevice, requireOnline } from '@/lib/local-data';
import { isOnline, useOnline } from '@/lib/online';
import { reportApiError } from '@/lib/report-error';
import { revealField } from '@/lib/reveal-field';
import { RIGHTS } from '@/lib/rights';
import { isSecureOrigin } from '@/lib/secure-context';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';
import { uploadAccessEpoch } from '@/lib/upload-access';
import {
  currentApprovalNodes,
  freshRequisitionAccess,
  requireApprovalNode,
} from '@/routes/-requisition-access';

export const Route = createFileRoute('/(protected)/_protected/requisitions/approve_/batch')({
  validateSearch: z.object({ ids: z.string().catch(''), program: z.string().optional() }),
  loaderDeps: ({ search }) => ({ ids: batchIds(search.ids), program: search.program }),
  beforeLoad: () => {
    if (!getFlag('BATCH_APPROVE_SCREEN'))
      throw redirect({ to: '/requisitions/approve', replace: true });
  },
  preload: false,
  gcTime: 0,
  pendingMinMs: 0,
  staleTime: Infinity,
  loader: async ({ route, location, context: { queryClient }, deps: { ids, program } }) => {
    const scope = getSessionScope();
    await prepareRequisitionAccess(queryClient);
    await requireRouteRights(queryClient, route);
    const copyLeases = isSecureOrigin ? Promise.all(ids.map(beginCopy)) : Promise.resolve([]);
    void copyLeases.catch(() => undefined);
    let copyResult: Promise<unknown> | undefined;
    let membership: Promise<BatchMembership> | undefined;
    const selected =
      location?.state.requisitionBatchSession === scope
        ? (location.state.requisitionBatchRecords ?? [])
        : [];
    const picked = selected.filter(
      (row) => ids.includes(row.id) && (!program || row.program.id === program),
    );
    const cachedMembership =
      picked.length === ids.length && ids.length
        ? { found: picked, remaining: new Set<string>() }
        : cachedBatchMembership(queryClient, ids, program);
    const loaded = await onlineOrDevice(
      async () => {
        const batch = queryClient.fetchQuery(batchRequisitionsOptions(ids));
        const readMembership = () =>
          fetchBatchMembership(ids, scope, program, !!cachedMembership).catch((error: unknown) => ({
            error,
          }));
        if (!cachedMembership) membership = readMembership();
        const [response, currency] = await Promise.all([
          batch,
          queryClient.ensureQueryData(currencySettingsOptions()),
        ]);
        assertSessionScope(scope);
        membership ??= readMembership();
        if (isSecureOrigin) {
          copyResult = membership
            .then((found) => {
              assertSessionScope(scope);
              return copyLeases.then((leases) =>
                captureBatch(leases, response, currency, 'wait', found),
              );
            })
            .then(
              () => undefined,
              (error: unknown) => error,
            );
        }
        return { response, currency, fetchedAt: undefined as number | undefined };
      },
      () => readBatch(ids),
    );
    if (loaded.fetchedAt !== undefined) membership = undefined;
    const fresh = isOnline() && loaded.fetchedAt === undefined;
    const recovered = fresh
      ? await recoverBatchApprovals(ids, loaded.response)
      : { response: loaded.response, removed: new Map<string, string>() };
    return {
      ...loaded,
      response: recovered.response,
      removed: recovered.removed,
      ids,
      copyResult,
      membership,
      cachedMembership,
      copyLeases: await copyLeases,
      accessEpoch: fresh ? uploadAccessEpoch() : undefined,
    };
  },
  component: BatchPage,
  pendingComponent: BatchPending,
  errorComponent: BatchError,
  staticData: { rights: [RIGHTS.requisitionApprove], crumbKey: 'requisitions.batch.crumb' },
});
function BatchHeader() {
  const { t } = useTranslation();
  return (
    <WorkspaceHeader>
      <WorkspaceHeading>
        <WorkspaceIcon>
          <ClipboardCheckIcon />
        </WorkspaceIcon>
        <WorkspaceTitle>{t('requisitions.batch.title')}</WorkspaceTitle>
        <WorkspaceDescription>{t('requisitions.batch.description')} </WorkspaceDescription>
      </WorkspaceHeading>
    </WorkspaceHeader>
  );
}
function BatchError(props: ErrorComponentProps) {
  const { t } = useTranslation();
  const navigate = Route.useNavigate();
  const state = useRouterState({ select: (s) => s.location.state });
  return (
    <ErrorFallback
      {...props}
      title={t('requisitions.batch.load-error-title')}
      description={t('requisitions.batch.load-error-description')}
      back={
        <Button variant="outline" onClick={() => void navigate(approvalReturn(state))}>
          {t('requisitions.approve.title')}
        </Button>
      }
    />
  );
}
function BatchPending() {
  const { t } = useTranslation();
  return (
    <>
      <Workspace width="wide">
        <BatchHeader />
        <WorkspaceContent>
          <div className="flex flex-wrap justify-between gap-2">
            <SetAllApprovedZeroButton disabled />
            <DraftStatusSkeleton />
          </div>
          <div className="h-128">
            <Skeleton fill />
          </div>
        </WorkspaceContent>
      </Workspace>
      <WorkspaceFooter width="wide">
        <Button size="lg" variant="outline" disabled>
          {t('dialog.cancel')}
        </Button>
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="lg" variant="outline" disabled>
            {t('requisitions.batch.sync')}
          </Button>
          <Button size="lg" disabled>
            {t('requisitions.batch.verifying')}
          </Button>
        </div>
      </WorkspaceFooter>
    </>
  );
}
function BatchDraftStatus({ drafts }: { drafts: BatchDrafts }) {
  const { t } = useTranslation();
  const status = useSyncExternalStore(drafts.subscribeStatus, drafts.getStatus);
  if (status.error instanceof RequisitionCopyRemovedError) return <RemovedCopyDialog />;
  return drafts.deviceAvailable ? (
    <DraftStatus
      {...status}
      labels={{
        copy: null,
        conflictDescription: t('requisitions.edit.draft-conflict-description'),
      }}
      onRetry={drafts.retry}
      onResolve={drafts.resolve}
    />
  ) : (
    <p role="note">{t('requisitions.batch.memory')}</p>
  );
}
function approvalReturn(state: HistoryState) {
  return state.requisitionReturn?.to === '/requisitions/approve' ||
    state.requisitionReturn?.to === '/requisitions/view'
    ? state.requisitionReturn
    : { to: '/requisitions/approve' as const, search: {} };
}
const actionCopy = {
  approve: ['requisitions.batch.approve', 'requisitions.batch.approve-confirm'],
  remove: ['requisitions.batch.remove', 'requisitions.batch.remove-confirm'],
  anyway: ['requisitions.batch.anyway', 'requisitions.batch.anyway-confirm'],
  update: ['requisitions.edit.update', 'requisitions.edit.actions.update-confirm'],
  revert: ['requisitions.batch.revert', 'requisitions.batch.revert-confirm'],
} as const;
type Action = 'approve' | 'revert' | 'anyway' | 'update' | 'remove';
class BatchActionError extends Error {
  constructor(
    readonly key:
      | 'requisitions.batch.review-refreshed'
      | 'requisitions.batch.save-failed'
      | 'requisitions.offline.failed-description',
  ) {
    super(key);
  }
}

function BatchPage() {
  const search = Route.useSearch();
  const loaded = Route.useLoaderData();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = Route.useNavigate();
  const locationState = useRouterState({ select: (state) => state.location.state });
  const [response, setResponse] = useState(loaded.response);
  const [copyFailure, setCopyFailure] = useState<unknown>();
  const [copyResult, setCopyResult] = useState(loaded.copyResult);
  const copyRevision = useRef(0);
  const accessEpoch = useRef(loaded.accessEpoch);
  const membership = useRef<BatchMembership | undefined>(loaded.cachedMembership);
  const membershipRevision = useRef(0);
  const [membershipFailure, setMembershipFailure] = useState(false);
  const [verifiedOpening, setVerifiedOpening] = useState<typeof loaded>();
  const opening = useRef(loaded);
  if (opening.current !== loaded) {
    opening.current = loaded;
    setCopyFailure(undefined);
    setCopyResult(loaded.copyResult);
    copyRevision.current++;
    membershipRevision.current++;
    membership.current = loaded.cachedMembership;
    setMembershipFailure(false);
    setResponse(loaded.response);
  }
  const applyMembership = useCallback(
    (found: BatchMembership): found is Exclude<BatchMembership, { error: unknown }> => {
      membership.current = found;
      const verified = !('error' in found);
      setMembershipFailure(!verified);
      if (verified) setVerifiedOpening(loaded);
      return verified;
    },
    [loaded],
  );
  useEffect(() => {
    let active = true;
    if (!loaded.membership) return;
    const scope = getSessionScope();
    const revision = membershipRevision.current;
    void loaded.membership.then((found) => {
      if (!active || scope !== getSessionScope() || revision !== membershipRevision.current) return;
      if (loaded.cachedMembership) return;
      applyMembership(found);
      setResponse((current) => orderBatch(verifyBatchMembership(current, found), loaded.ids));
    });
    return () => {
      active = false;
    };
  }, [loaded, applyMembership]);
  const membershipVerified =
    !membershipFailure &&
    (!loaded.membership ||
      verifiedOpening === loaded ||
      (!!loaded.cachedMembership && membership.current === loaded.cachedMembership));
  const records = response.requisitionDtos;
  const drafts = useBatchDrafts(records);
  const meta = useSyncExternalStore(
    (listener) => drafts.subscribe('meta', listener),
    () => drafts.version('meta'),
  );
  const online = useOnline();
  const layout = useCardLayout<HTMLDivElement>();
  const [reasons, setReasons] = useState(new Map<string, BatchReason>());
  const [action, setAction] = useState<Action | null>(null);
  const [target, setTarget] = useState<string[]>([]);
  const [dialog, setDialog] = useState<string | Map<string, string> | { error: unknown } | null>(
    () =>
      loaded.removed.size
        ? [...loaded.removed.values()]
            .map((label) =>
              t('requisitions.batch.failure-line', {
                requisition: label,
                reason: t('requisitions.batch.possibly-approved'),
              }),
            )
            .join('\n')
        : null,
  );
  const [dialogCount, setDialogCount] = useState(loaded.removed.size || 1);
  const [invalid, setInvalid] = useState<string | null>(null);
  const invalidTarget = useRef<string | null>(null);
  const grid = useRef<BatchGridHandle>(null);
  const busy = useRef(false);
  const leaving = useRef(false);
  const dirty = useSyncExternalStore(
    (listener) => drafts.subscribe('dirty', listener),
    drafts.dirty,
  );
  const needsRefresh = useRef<string[]>([]);
  const scope = useRef(getSessionScope()).current;
  const ids = records.map((r) => r.id);
  const unresolved = records.filter((r) => drafts.unresolved(r.id));
  const outdated = records.filter((r) => batchApprovable(r) && drafts.outdated(r.id));
  const returnToList = () => navigate(approvalReturn(locationState));
  const replaceIds = (next: readonly string[]) =>
    navigate({
      to: '/requisitions/approve/batch',
      search: { ids: next.join(','), program: search.program },
      replace: true,
      state: locationState,
    });
  const recordLabel = (id: string) => {
    const record = records.find((r) => r.id === id);
    return record
      ? batchLabel(record)
      : (response.requisitionErrors?.find((error) => error.requisitionId === id)?.label ??
          locationState.requisitionBatchLabels?.[id] ??
          t('requisitions.requisition-label', { id: id.slice(0, 8) }));
  };
  const report = (failures: Map<string, string>) => {
    setReasons(new Map([...failures].map(([id, message]) => [id, batchReason(message)])));
    if (failures.size) setDialog(failures);
  };
  const refresh = async () => {
    membershipRevision.current++;
    const [result, found] = await Promise.all([
      fetchBatchRequisitions(ids),
      fetchBatchMembership(ids, scope, search.program),
    ]);
    assertSessionScope(scope);
    applyMembership(found);
    return orderBatch(verifyBatchMembership(result, found), ids);
  };
  const retireUnavailable = async (fresh: BatchResponse) => {
    const unavailable = records
      .filter((record) => {
        const next = fresh.requisitionDtos?.find((next) => next.id === record.id);
        return next && !batchApprovable(next);
      })
      .map((record) => record.id);
    if (!unavailable.length) return;
    await drafts.clear(unavailable, fresh.requisitionDtos, false);
    drafts.releaseCopies(unavailable);
    if (isSecureOrigin) {
      try {
        for (const id of unavailable) await retireCopy(await beginCopy(id));
      } catch (error) {
        assertSessionScope(scope);
        setCopyFailure(error);
      }
    }
    assertSessionScope(scope);
  };
  const reconcile = async (fresh: BatchResponse) => {
    const removed = ids.filter((id) =>
      drafts.unresolvedChanged(
        id,
        fresh.requisitionDtos?.find((r) => r.id === id),
      ),
    );
    if (removed.length) {
      await drafts.clear(removed, [], false);
      const labels = removed.map(recordLabel).join(', ');
      const description = t('requisitions.batch.failure-line', {
        requisition: labels,
        reason: t('requisitions.batch.possibly-approved'),
      });
      setDialogCount(removed.length);
      setDialog(description);
      toast.warning(t('requisitions.batch.status-uncertain'), { description });
    }
    return removed;
  };
  const mutation = useSessionMutation({
    mutationFn: async (kind: 'sync' | Action | 'check') => {
      if (kind !== 'revert' && kind !== 'remove') requireOnline();
      try {
        await drafts.flush();
      } catch (error) {
        if (isSilentApiError(error)) throw error;
        if (!(error instanceof DraftConflictError)) reportApiError(error);
        throw new BatchActionError('requisitions.batch.save-failed');
      }
      if (kind !== 'revert' && kind !== 'remove' && accessEpoch.current !== uploadAccessEpoch()) {
        const epoch = uploadAccessEpoch();
        const access = await freshRequisitionAccess(queryClient);
        assertSessionScope(scope);
        for (const record of records) {
          const copy = await readCopy(record.id);
          assertSessionScope(scope);
          if (!copy) {
            if (!loaded.accessEpoch)
              throw new BatchActionError('requisitions.offline.failed-description');
            continue;
          }
          const nodes = copy.summary.supervisoryNode
            ? await currentApprovalNodes(queryClient, access, copy.summary)
            : supervisoryNodesWithRight(
                access.user,
                access.roles,
                RIGHTS.requisitionApprove,
                copy.summary.program.id,
              );
          assertSessionScope(scope);
          requireApprovalNode(nodes);
        }
        if (kind !== 'check') {
          const fresh = await refresh();
          assertSessionScope(scope);
          if (
            records.some((record) => {
              const next = fresh.requisitionDtos?.find((next) => next.id === record.id);
              return (
                !next ||
                next.status !== record.status ||
                next.modifiedDate !== record.modifiedDate ||
                batchApprovable(next) !== batchApprovable(record)
              );
            })
          ) {
            setResponse(fresh);
            throw new BatchActionError('requisitions.batch.review-refreshed');
          }
        }
        requireOnline();
        if (epoch !== uploadAccessEpoch())
          throw new BatchActionError('requisitions.batch.review-refreshed');
        accessEpoch.current = epoch;
      }
      if (kind === 'revert' || kind === 'update') {
        await drafts.clear(kind === 'update' ? target : ids);
        return;
      }
      if (kind === 'anyway') {
        await drafts.mark(target, false);
        return;
      }
      if (kind === 'remove') {
        const kept = ids.filter((id) => !target.includes(id));
        await drafts.clear(target, [], false);
        if (!kept.length) {
          leaving.current = true;
          await returnToList();
        } else await replaceIds(kept);
        assertSessionScope(scope);
        return;
      }
      if (kind === 'check') {
        const fresh = await refresh();
        const removed = await reconcile(fresh);
        assertSessionScope(scope);
        const kept = ids.filter((id) => !removed.includes(id));
        if (removed.length) {
          if (kept.length) await replaceIds(kept);
          else await returnToList();
          assertSessionScope(scope);
        } else {
          setResponse(orderBatch(fresh, ids));
          toast.warning(t('requisitions.batch.status-uncertain'), {
            description: t('requisitions.batch.uncertain'),
          });
        }
        return;
      }
      if (needsRefresh.current.length) {
        const fresh = await refresh();
        const affected = needsRefresh.current;
        needsRefresh.current = [];
        setResponse(fresh);
        report(new Map(affected.map((id) => [id, 'requisitions.batch.review-refreshed'])));
        return;
      }
      const checkingMembership =
        kind === 'approve' &&
        !loaded.cachedMembership &&
        records.some((record) => !record.modifiedDate)
          ? fetchBatchMembership(ids, scope, search.program).catch((error: unknown) => ({ error }))
          : undefined;
      if (checkingMembership) membershipRevision.current++;
      const failures = new Map<string, string>();
      const eligible = records.filter((r) => {
        const invalidNumber =
          batchQuantityEditable(r) &&
          r.requisitionLineItems.some(
            (l) =>
              lineInvalid(l, drafts.text(r.id, l)) &&
              (kind === 'approve' || drafts.text(r.id, l).trim() !== ''),
          );
        const reason = !batchApprovable(r)
          ? r.approvalAvailable === false
            ? 'requisitions.batch.no-longer-awaiting'
            : 'requisitions.batch.possibly-approved'
          : drafts.unresolved(r.id)
            ? 'requisitions.batch.uncertain'
            : drafts.outdated(r.id)
              ? 'requisitions.edit.outdated-title'
              : invalidNumber
                ? 'requisitions.batch.invalid-requisition'
                : undefined;
        if (reason) failures.set(r.id, reason);
        return !reason;
      });
      if (!eligible.length) {
        report(failures);
        return;
      }
      assertSessionScope(scope);
      let saveResponse: BatchResponse;
      try {
        saveResponse = await saveBatchRequisitions(
          batchSaveBody(eligible, drafts.quantities(), drafts.bulkZeroIds()),
        );
        assertSessionScope(scope);
      } catch (error) {
        assertSessionScope(scope);
        needsRefresh.current = eligible.map((r) => r.id);
        try {
          const fresh = await refresh();
          setResponse(fresh);
        } catch {
          assertSessionScope(scope);
        }
        assertSessionScope(scope);
        throw error;
      }
      await queryClient.invalidateQueries({
        queryKey: [...queryKeys.requisitions.all, 'batch'],
        refetchType: 'none',
      });
      assertSessionScope(scope);
      const save = parseBatchResult(
        saveResponse,
        eligible.map((r) => r.id),
      );
      for (const [id, reason] of save.failed)
        failures.set(id, reason || 'requisitions.batch.save-failed');
      needsRefresh.current = eligible.map((r) => r.id);
      membershipRevision.current++;
      const fresh = orderBatch(
        {
          ...saveResponse,
          requisitionDtos: records.map(
            (record) =>
              saveResponse.requisitionDtos?.find((saved) => saved.id === record.id) ?? record,
          ),
        },
        ids,
      );
      assertSessionScope(scope);
      setResponse(fresh);
      await drafts.clear(save.succeeded, fresh.requisitionDtos, false);
      assertSessionScope(scope);
      if (isSecureOrigin && save.succeeded.length) {
        const captureRevision = ++copyRevision.current;
        setCopyFailure(undefined);
        const leases = loaded.copyLeases.filter((lease) => save.succeeded.includes(lease.id));
        const result = captureBatch(
          leases,
          orderBatch(fresh, save.succeeded),
          loaded.currency,
          'read',
          membership.current,
        ).then(
          () => {
            if (mutation.isCurrent() && captureRevision === copyRevision.current)
              setCopyFailure(null);
          },
          (error: unknown) => {
            if (mutation.isCurrent() && captureRevision === copyRevision.current)
              setCopyFailure(error);
          },
        );
        setCopyResult(result);
      }
      needsRefresh.current = [];
      if (kind === 'sync') {
        const revision = membershipRevision.current;
        void fetchBatchMembership(ids, scope, search.program)
          .then((found) => {
            if (scope !== getSessionScope() || revision !== membershipRevision.current) return;
            applyMembership(found);
          })
          .catch(() => {});
        report(failures);
        if (save.succeeded.length)
          toast.success(t('requisitions.batch.synced', { count: save.succeeded.length }), {
            description: t('requisitions.batch.synced-description'),
          });
        return;
      }
      if (checkingMembership) {
        const found = await checkingMembership;
        assertSessionScope(scope);
        if (!applyMembership(found)) throw found.error;
        setResponse(orderBatch(verifyBatchMembership(fresh, found), ids));
        for (const id of found.remaining) failures.set(id, 'requisitions.batch.no-longer-awaiting');
      }
      const available = new Set(fresh.requisitionDtos?.filter(batchApprovable).map((r) => r.id));
      const saved = save.succeeded.filter((id) => available.has(id) && !failures.has(id));
      for (const id of save.succeeded)
        if (!available.has(id))
          failures.set(
            id,
            fresh.requisitionDtos?.some((record) => record.id === id)
              ? 'requisitions.batch.no-longer-awaiting'
              : parseBatchResult(fresh, [id]).failed.get(id) || t('requisitions.batch.missing'),
          );
      let approved: string[] = [];
      const confirmApprovals = async (result: BatchResponse) => {
        try {
          const outcomes = await Promise.allSettled(
            (result.requisitionDtos ?? []).map(async (record) => {
              const lease = loaded.copyLeases.find((lease) => lease.id === record.id);
              if (lease && approved.includes(record.id)) await confirmBatchApproval(lease, record);
            }),
          );
          assertSessionScope(scope);
          const failed = outcomes.find((outcome) => outcome.status === 'rejected');
          if (failed) throw failed.reason;
        } catch (error) {
          assertSessionScope(scope);
          copyRevision.current++;
          if (leaving.current)
            toast.warning(t('requisitions.offline.unavailable-label'), {
              description: t('requisitions.offline.unavailable-description'),
            });
          else setCopyFailure(error);
        }
      };
      if (saved.length) {
        let confirmed = false;
        let resolvedApprovals: string[] = [];
        let approvalResult: BatchResponse | undefined;
        await drafts.mark(saved, true);
        try {
          const approvalResponse = await approveBatchRequisitions(saved);
          assertSessionScope(scope);
          confirmed = true;
          approvalResult = approvalResponse;
          const approval = parseBatchResult(approvalResponse, saved);
          approved = approval.succeeded;
          if (failures.size || approval.failed.size)
            setResponse((previous) => ({
              ...previous,
              requisitionDtos: previous.requisitionDtos.map(
                (record) =>
                  approvalResponse.requisitionDtos?.find((next) => next.id === record.id) ?? record,
              ),
            }));
          resolvedApprovals = saved.filter(
            (id) =>
              approved.includes(id) ||
              approvalResponse.requisitionErrors?.some((error) => error.requisitionId === id),
          );
          let approvedElsewhere = false;
          for (const [id, reason] of approval.failed) {
            const alreadyApproved = approvalResponse.requisitionErrors
              ?.find((e) => e.requisitionId === id)
              ?.errorMessage?.messageKey?.endsWith('requisitionMustBeAuthorized');
            if (alreadyApproved) approvedElsewhere = true;
            failures.set(
              id,
              alreadyApproved
                ? 'requisitions.batch.possibly-approved'
                : reason || 'requisitions.batch.missing',
            );
          }
          if (isSecureOrigin && failures.size) await confirmApprovals(approvalResponse);
          if (approvedElsewhere) {
            try {
              const latest = await refresh();
              await retireUnavailable(latest);
              assertSessionScope(scope);
              setResponse(latest);
            } catch (error) {
              assertSessionScope(scope);
              setCopyFailure(error);
            }
          }
        } catch (error) {
          assertSessionScope(scope);
          if (isSilentApiError(error)) throw error;
          if (!(error instanceof DraftConflictError)) reportApiError(error);
          const uncertain = !isAxiosError(error) || !error.response || error.response.status >= 500;
          if (!uncertain) {
            await drafts.mark(saved, false);
          }
          const message = uncertain
            ? 'requisitions.batch.uncertain'
            : apiErrorText(error, 'error.description', t, { write: true });
          if (message !== null) for (const id of saved) failures.set(id, message);
          try {
            const latest = await refresh();
            await retireUnavailable(latest);
            const removed = await reconcile(latest);
            assertSessionScope(scope);
            setResponse(latest);
            for (const id of removed) failures.delete(id);
          } catch {
            assertSessionScope(scope);
          }
        }
        if (confirmed && !failures.size) {
          removeApprovedFromLists(queryClient, approved);
          void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
          void queryClient.invalidateQueries({ queryKey: queryKeys.requisitions.all });
          toast.success(t('requisitions.batch.approved', { count: approved.length }), {
            description: t('requisitions.batch.approved-description'),
          });
          leaving.current = true;
          await returnToList();
          assertSessionScope(scope);
        }
        if (isSecureOrigin && approvalResult && leaving.current)
          await confirmApprovals(approvalResult);
        if (confirmed && !leaving.current) {
          await drafts.mark(resolvedApprovals, false);
        }
      }
      if (!leaving.current) removeApprovedFromLists(queryClient, approved);
      await drafts.clear(approved, [], false);
      assertSessionScope(scope);
      if (leaving.current) return;
      void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.requisitions.all });
      if (approved.length)
        toast.success(t('requisitions.batch.approved', { count: approved.length }), {
          description: t('requisitions.batch.approved-description'),
        });
      report(failures);
      if (!failures.size) {
        leaving.current = true;
        await returnToList();
      } else {
        await replaceIds(ids.filter((id) => failures.has(id)));
      }
      assertSessionScope(scope);
    },
    onError: (error, kind) => {
      if (isSilentApiError(error)) return;
      if (!(error instanceof BatchActionError || error instanceof DraftConflictError))
        reportApiError(error);
      if (kind === 'approve' && leaving.current) {
        toast.warning(t('requisitions.offline.unavailable-label'), {
          description: t('requisitions.offline.unavailable-description'),
        });
        return;
      }
      setDialogCount(1);
      setDialog({ error });
    },
    onSettled: (_data, _error, kind) => {
      if (kind === 'approve' && leaving.current) return;
      busy.current = false;
      setAction(null);
    },
  });
  const run = (kind: Parameters<typeof mutation.mutate>[0]) => {
    if (busy.current) return;
    busy.current = true;
    mutation.mutate(kind);
  };
  const requestFailure =
    dialog && typeof dialog === 'object' && !(dialog instanceof Map)
      ? dialog.error instanceof BatchActionError
        ? t(dialog.error.key)
        : apiErrorText(dialog.error, 'error.description', t)
      : null;
  const pending = mutation.isPending;
  const recoveryRecords = pending ? [] : unresolved;
  const guard = useDiscardGuard(dirty, {
    allowLeave: () => leaving.current,
    pending,
    flushBeforeLeave: drafts.deviceAvailable
      ? async () => {
          try {
            await drafts.flush();
            return true;
          } catch {
            return false;
          }
        }
      : undefined,
  });
  const recoveredOpening = useRef(false);
  useEffect(() => {
    if (recoveredOpening.current || !loaded.removed.size) return;
    recoveredOpening.current = true;
    void replaceIds(ids);
  });
  const initialReconcile = useRef(false);
  useEffect(() => {
    if (!online || initialReconcile.current || !drafts.ready() || !unresolved.length) return;
    initialReconcile.current = true;
    if (unresolved.some((r) => drafts.unresolvedChanged(r.id, r))) run('check');
  });
  const context = useMemo(
    () => ({
      records,
      rows: batchRows(records),
      drafts,
      currency: loaded.currency,
      disabled: pending,
      reasons,
    }),
    [records, drafts, loaded.currency, pending, reasons],
  );
  const refused = parseBatchResult(
    response,
    loaded.ids.filter((id) => !loaded.removed.has(id)),
  ).failed;
  const approve = () => {
    if (!membershipVerified) return;
    const first = records
      .filter(batchQuantityEditable)
      .flatMap((record) =>
        record.requisitionLineItems
          .filter((line) => lineInvalid(line, drafts.text(record.id, line)))
          .map((line) => batchFieldId(record.id, line.id)),
      )[0];
    if (first) {
      invalidTarget.current = first;
      setInvalid(first);
    } else setAction('approve');
  };
  return (
    <RequisitionCopyContext
      value={{
        representation: 'batch',
        expected: records.some(batchApprovable),
        local: loaded.fetchedAt !== undefined,
        id: ids[0],
        result: copyResult,
        failure: copyFailure,
      }}
    >
      <Workspace width="wide">
        <BatchHeader />
        <WorkspaceContent>
          <div ref={layout.measure} className="min-w-0" data-batch-version={meta}>
            <div className="mb-4 flex flex-col gap-3">
              {membershipFailure && (
                <Alert variant="destructive">
                  <AlertTitle>{t('requisitions.batch.verification-failed')}</AlertTitle>
                  <AlertDescription>
                    <Button
                      variant="outline"
                      disabled={pending || !online}
                      onClick={() => run('check')}
                    >
                      {t('error.try-again')}
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              <RequisitionCopyNotice
                representation="batch"
                expected={records.some(batchApprovable)}
                local={loaded.fetchedAt !== undefined}
                id={ids[0]}
                result={copyResult}
                failure={copyFailure}
              />
              <div className="flex flex-wrap justify-end gap-2">
                {!!records.length && (
                  <div className="me-auto">
                    <SetAllApprovedZeroButton
                      disabled={
                        pending ||
                        (online && !membershipVerified) ||
                        !drafts.canSetAllApprovedZero()
                      }
                      apply={() => drafts.setAllApprovedZero()}
                    />
                  </div>
                )}
                <div
                  className="flex flex-wrap items-center justify-end gap-2"
                  data-tour={TOUR_ANCHORS.batchStatus}
                >
                  <RequisitionCopyBadge />
                  <BatchDraftStatus drafts={drafts} />
                </div>
              </div>
              {[...refused].map(([id, reason]) => (
                <Alert key={id} variant="warning">
                  <AlertTitle>{recordLabel(id)}</AlertTitle>
                  <AlertDescription>
                    {batchReasonText(reason ? batchReason(reason) : reasons.get(id), t)}
                  </AlertDescription>
                </Alert>
              ))}
              {outdated.map((r) => (
                <RequisitionOutdatedAlert key={r.id} label={batchLabel(r)}>
                  <Button
                    variant="warning"
                    disabled={pending}
                    onClick={() => {
                      setTarget([r.id]);
                      setAction('update');
                    }}
                  >
                    {t('requisitions.edit.update')}
                  </Button>
                </RequisitionOutdatedAlert>
              ))}
              {recoveryRecords.map((r) => (
                <Alert key={r.id} variant="warning" actionLayout="flow">
                  <AlertTitle>{batchLabel(r)}</AlertTitle>
                  <AlertDescription>{t('requisitions.batch.uncertain')}</AlertDescription>
                  <AlertAction>
                    <div className="flex flex-wrap gap-2">
                      <ActionTooltip reason={!online ? t('offline.action-description') : undefined}>
                        <Button
                          variant="warning"
                          disabled={pending || !online}
                          focusableWhenDisabled={!online}
                          aria-description={!online ? t('offline.action-description') : undefined}
                          onClick={() => run('check')}
                        >
                          {t('requisitions.batch.check')}
                        </Button>
                      </ActionTooltip>
                      <ActionTooltip reason={!online ? t('offline.action-description') : undefined}>
                        <Button
                          variant="warning"
                          disabled={pending || !online}
                          focusableWhenDisabled={!online}
                          aria-description={!online ? t('offline.action-description') : undefined}
                          onClick={() => {
                            setTarget([r.id]);
                            setAction('anyway');
                          }}
                        >
                          {t('requisitions.batch.anyway')}
                        </Button>
                      </ActionTooltip>
                      <Button
                        variant="outline"
                        disabled={pending}
                        onClick={() => {
                          setTarget([r.id]);
                          setAction('remove');
                        }}
                      >
                        {t('requisitions.batch.remove')}
                      </Button>
                    </div>
                  </AlertAction>
                </Alert>
              ))}
            </div>
            <BatchContext value={context}>
              {!records.length ? (
                <DataTableEmpty
                  title={t('requisitions.approve.empty')}
                  description={t('requisitions.approve.empty-description')}
                  icon={<ClipboardCheckIcon />}
                />
              ) : layout.cards ? (
                <BatchCards />
              ) : (
                <BatchGrid ref={grid} />
              )}
            </BatchContext>
            <div className="mt-4">
              <RequisitionPricesNotice />
            </div>
          </div>
        </WorkspaceContent>
      </Workspace>
      <WorkspaceFooter width="wide">
        <Button size="lg" variant="outline" disabled={pending} onClick={() => void returnToList()}>
          {t('dialog.cancel')}
        </Button>
        <div
          className="flex flex-wrap justify-end gap-2"
          data-tour={pending || !online || !records.length ? undefined : TOUR_ANCHORS.batchActions}
        >
          {!online && (
            <p role="note" className="basis-full text-end text-muted-foreground text-sm">
              {t('offline.action-description')}
            </p>
          )}
          {(records.some((record) => record.status !== 'IN_APPROVAL') ||
            drafts.bulkZeroIds().size > 0) && (
            <Button
              size="lg"
              variant="outline"
              disabled={pending || !records.length}
              onClick={() => setAction('revert')}
            >
              {t('requisitions.batch.revert')}
            </Button>
          )}
          <Button
            size="lg"
            variant="outline"
            disabled={pending || !online || !records.some(batchApprovable) || !drafts.ready()}
            aria-description={!online ? t('offline.action-description') : undefined}
            onClick={() => run('sync')}
          >
            {t('requisitions.batch.sync')}
          </Button>
          <Button
            size="lg"
            disabled={
              pending ||
              !membershipVerified ||
              !online ||
              !records.some(batchApprovable) ||
              !!unresolved.length ||
              !drafts.ready()
            }
            aria-description={!online ? t('offline.action-description') : undefined}
            onClick={approve}
          >
            {t(
              membershipVerified || membershipFailure
                ? 'requisitions.batch.approve'
                : 'requisitions.batch.verifying',
            )}
          </Button>
        </div>
      </WorkspaceFooter>
      <AlertDialog
        open={!!action}
        onOpenChange={(open) => {
          if (!open && !pending) setAction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(actionCopy[action ?? 'revert'][0])}</AlertDialogTitle>
            <AlertDialogDescription>{t(actionCopy[action ?? 'revert'][1])}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{t('dialog.cancel')}</AlertDialogCancel>
            <Button disabled={pending} onClick={() => action && run(action)}>
              {t('requisitions.batch.confirm')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <InvalidSubmitDialog
        open={!!invalid}
        title={t('requisitions.batch.invalid-title')}
        description={t('requisitions.batch.invalid-description')}
        closeLabel={t('dialog.close')}
        finalFocus={() => false}
        onOpenChange={(open) => {
          if (!open) setInvalid(null);
        }}
        onOpenChangeComplete={(open) => {
          if (open) return;
          const id = invalidTarget.current ?? '';
          if (grid.current) grid.current.reveal(id);
          const element = document.getElementById(id);
          invalidTarget.current = null;
          if (element) revealField(element, !!element.closest('li'));
        }}
      />
      <InvalidSubmitDialog
        open={!!dialog}
        title={t('requisitions.batch.errors', {
          count: dialog instanceof Map ? dialog.size : dialogCount,
        })}
        description={
          <span className="whitespace-pre-line">
            {dialog instanceof Map
              ? ids
                  .filter((id) => dialog.has(id))
                  .map((id) => {
                    const reason = dialog.get(id);
                    return t('requisitions.batch.failure-line', {
                      requisition: recordLabel(id),
                      reason: batchReasonText(
                        batchReason(
                          (reason || 'requisitions.batch.missing').replaceAll(id, recordLabel(id)),
                        ),
                        t,
                      ),
                    });
                  })
                  .join('\n')
              : typeof dialog === 'string'
                ? batchReasonText(batchReason(dialog), t)
                : requestFailure &&
                  ids.reduce(
                    (message, id) => message.replaceAll(id, recordLabel(id)),
                    requestFailure,
                  )}
          </span>
        }
        closeLabel={t('dialog.close')}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
      />
      <DiscardChangesDialog
        {...guard.dialog}
        description={t(
          isSecureOrigin
            ? 'requisitions.edit.discard-description'
            : 'orders.edit.discard-description',
        )}
      />
    </RequisitionCopyContext>
  );
}
