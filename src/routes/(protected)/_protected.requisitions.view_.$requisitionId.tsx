import { useStore } from '@tanstack/react-form';
import {
  useQuery,
  useQueryClient,
  useSuspenseQueries,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { createFileRoute, type ErrorComponentProps, Link, useRouter } from '@tanstack/react-router';
import { isAxiosError } from 'axios';
import { ClipboardListIcon, PrinterIcon } from 'lucide-react';
import {
  type ComponentProps,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { ListError } from '@/components/app-shell/list-error';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import { RecordError } from '@/components/app-shell/record-error';
import { DiscardChangesDialog } from '@/components/display/discard-changes-dialog';
import { InvalidSubmitDialog } from '@/components/display/invalid-submit-dialog';
import { toDateValue } from '@/components/form/date-value';
import { ActionTooltip } from '@/components/shared/action-tooltip';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import {
  Workspace,
  WorkspaceActions,
  WorkspaceContent,
  WorkspaceDescription,
  WorkspaceHeader,
  WorkspaceHeading,
  WorkspaceIcon,
  WorkspaceTitle,
} from '@/components/workspace/workspace';
import { permissionsOptions } from '@/features/auth/api/queries';
import { ForbiddenError } from '@/features/auth/lib/access';
import {
  type requireRequisitionView,
  supervisoryNodesWithRight,
} from '@/features/auth/lib/requisition-access';
import { useLoginData } from '@/features/auth/store/login-data';
import {
  currencySettingsOptions,
  deploymentTimeZoneOptions,
  facilityOptions,
  orderablesByIdentitiesOptions,
  processingPeriodOptions,
  programLookupOptions,
  requisitionGroupOptions,
} from '@/features/reference-data/api/queries';
import type { Orderable, Program, RejectionReason } from '@/features/reference-data/lib/types';
import {
  approveRequisition,
  authorizeRequisition,
  createRequisitionActionAttempt,
  deleteRequisition,
  fetchRequisition,
  fetchRequisitionReport,
  rejectRequisition,
  saveRequisition,
  skipRequisition,
  submitRequisition,
} from '@/features/requisitions/api/api';
import {
  requisitionGridQueries,
  requisitionOptions,
  requisitionStatusMessagesOptions,
  unskipSettingOptions,
} from '@/features/requisitions/api/queries';
import { AddProductsDialog } from '@/features/requisitions/components/add-products-dialog';
import { AdjustmentsEditorDialog } from '@/features/requisitions/components/adjustments-editor-dialog';
import { RejectReasonsDialog } from '@/features/requisitions/components/reject-reasons-dialog';
import {
  RequisitionActionDialog,
  RequisitionErrorDialog,
  RequisitionValidationDialog,
} from '@/features/requisitions/components/requisition-action-dialogs';
import { RequisitionComments } from '@/features/requisitions/components/requisition-comments';
import {
  RequisitionCopyContext,
  RequisitionCopyNotice,
} from '@/features/requisitions/components/requisition-copy-notice';
import { RequisitionFooter } from '@/features/requisitions/components/requisition-footer';
import { RequisitionHeader } from '@/features/requisitions/components/requisition-header';
import { RequisitionMergeDialog } from '@/features/requisitions/components/requisition-merge-dialog';
import { RequisitionOutdatedAlert } from '@/features/requisitions/components/requisition-outdated-alert';
import {
  RequisitionPricesNotice,
  showsIndicativePrices,
} from '@/features/requisitions/components/requisition-prices-notice';
import {
  type PendingEditing,
  RequisitionCommentsSkeleton,
  RequisitionHeaderSkeleton,
  RequisitionTabsPending,
} from '@/features/requisitions/components/requisition-skeletons';
import { RequisitionTabs } from '@/features/requisitions/components/requisition-tabs';
import { StockCountDateDialog } from '@/features/requisitions/components/stock-count-date-dialog';
import { useRequisitionForm } from '@/features/requisitions/hooks/use-requisition-form';
import { removeApprovedFromLists } from '@/features/requisitions/lib/approval-cache';
import { isApprovalKind, requisitionCapabilities } from '@/features/requisitions/lib/capabilities';
import {
  applyRequisitionDraft,
  buildRequisitionDraft,
  draftForPermittedFields,
  type RequisitionDraft,
} from '@/features/requisitions/lib/draft';
import {
  type DraftFieldConflict,
  draftBaseValues,
  mergeRequisitionDraft,
} from '@/features/requisitions/lib/draft-merge';
import {
  ApprovalInProgress,
  type RequisitionFailure,
  RequisitionRetryConflict,
  toRequisitionFailure,
} from '@/features/requisitions/lib/failure';
import { buildLines, filterLines, skippedLineIds } from '@/features/requisitions/lib/lines';
import {
  malawiLineDefaults,
  withMalawiLineDefaults,
} from '@/features/requisitions/lib/malawi-line-defaults';
import { isNonOrderingPeriod } from '@/features/requisitions/lib/malawi-period-warning';
import {
  prepareRequisitionAccess,
  requisitionNodesOptions,
} from '@/features/requisitions/lib/offline-access';
import { captureSingle } from '@/features/requisitions/lib/offline-capture-single';
import {
  attachCopyLease,
  beginCopy,
  newerServerRecord,
  retireCopy,
} from '@/features/requisitions/lib/offline-copies';
import { hydrateSingle, readSingle } from '@/features/requisitions/lib/offline-single';
import {
  applyPatientChanges,
  parsePatients,
  patientCountError,
  patientsForProduct,
  validatePatients,
} from '@/features/requisitions/lib/patients';
import { requisitionReturnTarget } from '@/features/requisitions/lib/requisition-return';
import { requisitionSearchSchema } from '@/features/requisitions/lib/search-facilities';
import { defaultRequisitionTab, hidesSkipped } from '@/features/requisitions/lib/template';
import type { RequisitionRecord } from '@/features/requisitions/lib/types';
import { hasUnsyncedRequisitionDraft } from '@/features/requisitions/lib/unsynced-device-work';
import { validateRequisition } from '@/features/requisitions/lib/validation';
import { useDeploymentTimeZone } from '@/hooks/use-deployment-time-zone';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { usePrintReport } from '@/hooks/use-print-report';
import { useQuantityUnit } from '@/hooks/use-quantity-unit';
import { useReloadForUser } from '@/hooks/use-reload-for-user';
import { useSearchNavigation } from '@/hooks/use-search-navigation';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { isSilentApiError } from '@/lib/api-error';
import { DraftConflictError } from '@/lib/draft-store';
import { deviceQueryKey, queryKeys } from '@/lib/key-factory';
import { LocalDataUnavailableError, onlineOrDevice, requireOnline } from '@/lib/local-data';
import { isDeviceAccess } from '@/lib/offline-access';
import { isOnline, useOnline } from '@/lib/online';
import { openReport } from '@/lib/open-report';
import { randomId } from '@/lib/random-id';
import { reportApiError } from '@/lib/report-error';
import { REQUISITION_STATUS, REQUISITION_STATUSES } from '@/lib/requisition-status';
import { revealField } from '@/lib/reveal-field';
import { RIGHTS } from '@/lib/rights';
import { getRequisitionWarning } from '@/lib/runtime-config';
import { isSecureOrigin } from '@/lib/secure-context';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';
import { detailPagingSchema, textFilterSchema } from '@/lib/table-search';
import { uploadAccessEpoch } from '@/lib/upload-access';
import {
  currentApprovalNodes,
  freshRequisitionAccess,
  requireRequisitionViewWithDevice,
} from '@/routes/-requisition-access';

const dialogFlag = z.boolean().optional().catch(undefined);
const searchSchema = requisitionSearchSchema.extend({
  ...detailPagingSchema.shape,
  tab: z.enum(['fullSupply', 'nonFullSupply', 'patients']).optional().catch(undefined),
  product: textFilterSchema,
  skipped: dialogFlag,
  history: dialogFlag,
  rejection: dialogFlag,
  comment: dialogFlag,
  adjustments: textFilterSchema,
  addProduct: dialogFlag,
  dialog: z.enum(['reject-reasons']).optional().catch(undefined),
});
type EditorAction = Parameters<ComponentProps<typeof RequisitionFooter>['onAction']>[0];
type RequisitionData = {
  record: RequisitionRecord;
  userId: string;
  access: Awaited<ReturnType<typeof requireRequisitionView>>;
  copyResult?: Promise<unknown>;
  accessEpoch?: string;
};

const CLOSED_DIALOGS = {
  history: undefined,
  rejection: undefined,
  comment: undefined,
  adjustments: undefined,
  addProduct: undefined,
  dialog: undefined,
};
let shownRequisitionId: string | undefined;

export const Route = createFileRoute('/(protected)/_protected/requisitions/view_/$requisitionId')({
  validateSearch: searchSchema,
  staticData: {
    rights: [RIGHTS.requisitionView],
    crumbKey: 'requisitions.requisition',
    crumbParentSearch: (search) => requisitionSearchSchema.parse(search),
  },
  preload: false,
  loader: async ({ context: { queryClient }, params, cause }) => {
    await prepareRequisitionAccess(queryClient);
    const userId = useLoginData.getState().referenceDataUserId;
    const lease = isSecureOrigin ? await beginCopy(params.requisitionId) : undefined;
    let copyResult: Promise<unknown> | undefined;
    const serverOptions = requisitionOptions(params.requisitionId);
    queryClient.prefetchQuery(currencySettingsOptions());
    const known = queryClient
      .getQueriesData<{
        content?: { id: string; program: { id: string }; processingPeriod?: { id: string } }[];
      }>({ queryKey: queryKeys.requisitions.all })
      .flatMap(([, data]) => data?.content ?? [])
      .find((row) => row.id === params.requisitionId);
    const previous = queryClient.getQueryData(serverOptions.queryKey);
    const reference = previous ?? known;
    if (reference) {
      queryClient.prefetchQuery(programLookupOptions(reference.program.id));
      if (reference.processingPeriod)
        queryClient.prefetchQuery(processingPeriodOptions(reference.processingPeriod.id));
    }

    const options = {
      ...serverOptions,
      queryFn: () =>
        onlineOrDevice(
          () => fetchRequisition(params.requisitionId),
          async () => {
            const copy = await readSingle(params.requisitionId);
            await prepareRequisitionAccess(queryClient);
            hydrateSingle(queryClient, copy.single.record, copy.single.references);
            return copy.single.record;
          },
        ),
    };
    const state = queryClient.getQueryState(options.queryKey);
    const sameRecord = cause === 'stay' && shownRequisitionId === params.requisitionId;
    shownRequisitionId = undefined;
    const userChanged = () => !userId || useLoginData.getState().referenceDataUserId !== userId;
    const [access, record] =
      (await Promise.all([
        requireRequisitionViewWithDevice(queryClient),
        sameRecord && !state?.error && !state?.isInvalidated
          ? queryClient.ensureQueryData(options)
          : queryClient.fetchQuery({ ...options, staleTime: 0 }),
        queryClient.ensureQueryData(deploymentTimeZoneOptions()),
      ]).catch((error: unknown) => {
        if (userChanged()) return undefined;
        throw error;
      })) ?? [];
    if (!userId || userChanged() || !access || !record) return;
    queryClient.prefetchQuery(unskipSettingOptions());
    queryClient.prefetchQuery(requisitionStatusMessagesOptions(record.id));
    queryClient.prefetchQuery(facilityOptions(record.facility.id));
    const [products, approvedProducts, period, currency, program] = requisitionGridQueries(record);
    queryClient.prefetchQuery(products);
    queryClient.prefetchQuery(approvedProducts);
    queryClient.prefetchQuery(period);
    queryClient.prefetchQuery(currency);
    queryClient.prefetchQuery(program);
    if (lease) {
      attachCopyLease(record, lease);
      if (isOnline() && !isDeviceAccess(record)) {
        copyResult = captureSingle(queryClient, lease, record).then(
          () => undefined,
          (error: unknown) => error,
        );
      }
    }
    shownRequisitionId = record.id;
    return {
      record,
      userId,
      access,
      copyResult,
      accessEpoch: isOnline() && !isDeviceAccess(record) ? uploadAccessEpoch() : undefined,
    };
  },
  component: RequisitionPage,
  pendingComponent: RequisitionPending,
  errorComponent: DetailError,
});

function RequisitionWorkspace({
  heading,
  actions,
  children,
}: {
  heading: ReactNode;
  actions: ReactNode;
  children: ReactNode;
}) {
  return (
    <Workspace width="wide">
      <WorkspaceHeader>
        {heading}
        <WorkspaceActions>{actions}</WorkspaceActions>
      </WorkspaceHeader>
      <WorkspaceContent>{children}</WorkspaceContent>
    </Workspace>
  );
}

function requisitionDetailKey(id: string) {
  const key = queryKeys.requisitions.detail(id);
  return isOnline() ? key : deviceQueryKey(key);
}

function RequisitionPage() {
  const data = Route.useLoaderData();
  const quantity = useQuantityUnit();
  const userId = useReloadForUser(
    data?.userId,
    requisitionDetailKey(Route.useParams().requisitionId),
  );
  if (!data || data.userId !== userId) return null;
  return (
    <QueryBoundary
      resetKey={data.record.id}
      errorComponent={(props) => (
        <RequisitionReadShell data={data} quantity={quantity}>
          <SectionError {...props} />
        </RequisitionReadShell>
      )}
      pendingFallback={<RequisitionReadShell data={data} quantity={quantity} />}
    >
      <RequisitionBody key={`${userId}:${data.record.id}`} data={data} quantity={quantity} />
    </QueryBoundary>
  );
}

function RequisitionReadShell({
  data,
  quantity,
  children,
}: {
  data: RequisitionData;
  quantity: ReturnType<typeof useQuantityUnit>;
  children?: ReactNode;
}) {
  const record = data.record;
  const search = Route.useSearch();
  const { openDialog, closeDialog } = useSearchNavigation<typeof search>(CLOSED_DIALOGS, {
    keepState: true,
  });
  const pending = pendingPolicy(
    record,
    data.access,
    useCachedProgram(record.program.id),
    useCachedUnskipSetting(),
  );
  return (
    <>
      <RequisitionWorkspace
        heading={
          <QueryBoundary
            resetKey={record.id}
            errorComponent={SectionError}
            pendingFallback={<RequisitionHeadingSkeleton />}
          >
            <RequisitionHeading record={record} />
          </QueryBoundary>
        }
        actions={<PrintPending />}
      >
        <div className="flex flex-col gap-4">
          <RequisitionCopyNotice
            representation="single"
            local={isDeviceAccess(record)}
            id={data.record.id}
            result={data.copyResult}
          />
          <QueryBoundary
            resetKey={record.id}
            errorComponent={SectionError}
            pendingFallback={<RequisitionHeaderSkeleton record={record} />}
          >
            <RequisitionHeader record={record} />
          </QueryBoundary>
          <QueryBoundary
            resetKey={record.id}
            errorComponent={SectionError}
            pendingFallback={
              <RequisitionCommentsSkeleton record={record} canComment={pending.policy.comments} />
            }
          >
            <RequisitionComments
              record={record}
              pending
              canComment={pending.policy.comments}
              history={search.history}
              rejection={search.rejection}
              onHistory={() => void openDialog({ history: true })}
              onRejection={() => void openDialog({ rejection: true })}
              onClose={closeDialog}
            />
          </QueryBoundary>
          {children && showsIndicativePrices(record.status) && <RequisitionPricesNotice />}
          {children ?? (
            <RequisitionTabsPending
              record={record}
              tab={search.tab}
              search={{ product: search.product, skipped: search.skipped }}
              showNonFullSupply={pending.showNonFullSupply}
              editing={pending.editing}
              supplyingStock={pending.supplyingStock}
              unit={quantity.unit}
              canSwitch={quantity.canSwitch}
            />
          )}
        </div>
      </RequisitionWorkspace>
      <RequisitionPendingFooter policy={pending.policy} />
    </>
  );
}

function lifecycleLanded(kind: EditorAction, fresh: RequisitionRecord, node?: string | null) {
  if (kind === 'approve')
    return (
      ['APPROVED', 'RELEASED', 'RELEASED_WITHOUT_ORDER'].includes(fresh.status) ||
      (fresh.status === 'IN_APPROVAL' && fresh.supervisoryNode !== node)
    );
  if (kind === 'reject') return fresh.status === 'REJECTED';
  return REQUISITION_STATUSES.slice(kind === 'authorize' ? 3 : 2, 8).includes(fresh.status);
}

class PatientsPayloadError extends Error {}
class MissingRejectionComment extends Error {}

function reportRequisitionActionError(error: unknown) {
  if (
    !(
      error instanceof DraftConflictError ||
      error instanceof RequisitionRetryConflict ||
      error instanceof ApprovalInProgress
    )
  )
    reportApiError(error);
}

function RequisitionBody({
  data,
  quantity,
}: {
  data: RequisitionData;
  quantity: ReturnType<typeof useQuantityUnit>;
}) {
  const [record, setRecord] = useState(data.record);
  const [loaderOutdated, setLoaderOutdated] = useState(false);
  const [copyFailure, setCopyFailure] = useState<unknown>();
  const [copyResult, setCopyResult] = useState(data.copyResult);
  const captureVersion = useRef(0);
  const copyOpening = useRef(data.copyResult);
  if (copyOpening.current !== data.copyResult) {
    copyOpening.current = data.copyResult;
    captureVersion.current++;
    setCopyFailure(undefined);
    setCopyResult(data.copyResult);
  }
  const accessEpoch = useRef(data.accessEpoch);
  const currentData = { ...data, record };
  const [{ data: facility }, { data: requisitionProgram }] = useSuspenseQueries({
    queries: [facilityOptions(record.facility.id), programLookupOptions(record.program.id)],
  });
  const operatorCode = facility.operator?.code;
  const programCode = requisitionProgram.code;
  const lineDefaults = useMemo(
    () => malawiLineDefaults(operatorCode, programCode),
    [operatorCode, programCode],
  );
  const editor = useRequisitionForm(record, data.record, lineDefaults);
  const addedLines = useStore(editor.form.store, (state) => state.values.draft.addedLines);
  const gridRecord = useMemo(
    () =>
      withMalawiLineDefaults(
        {
          ...record,
          requisitionLineItems: [...record.requisitionLineItems, ...addedLines],
        },
        lineDefaults,
      ),
    [record, addedLines, lineDefaults],
  );

  const search = Route.useSearch();
  const { unit, setUnit, canSwitch } = quantity;
  const { t } = useTranslation();
  const online = useOnline();
  const router = useRouter();
  const queryClient = useQueryClient();
  const policy = useRequisitionPolicy(currentData);
  const [{ data: products }, { data: approved }, { data: period }, , { data: program }] =
    useSuspenseQueries({ queries: requisitionGridQueries(gridRecord) });
  const currentLines = (draft = editor.draft) =>
    buildLines(applyRequisitionDraft(record, draft, undefined, lineDefaults), products, approved);
  const timeZone = useDeploymentTimeZone();
  const today = toDateValue(new Date(), timeZone);
  const [action, setAction] = useState<
    ComponentProps<typeof RequisitionActionDialog>['action'] | null
  >(null);
  const [dateAction, setDateAction] = useState<Extract<
    EditorAction,
    'submit' | 'submitAndAuthorize' | 'authorize'
  > | null>(null);
  const [validation, setValidation] = useState<{
    allSkipped: boolean;
    patient?: string;
    target?: { id: string; field: string; fullSupply: boolean };
  } | null>(null);
  const [commentRequired, setCommentRequired] = useState(false);
  const commentArea = useRef<HTMLDivElement>(null);
  const hasRejectionComment = useStore(editor.form.store, (state) =>
    Boolean(state.values.draft.draftStatusMessage.trim()),
  );
  const [rejectReasons, setRejectReasons] = useState<readonly RejectionReason[] | undefined>();
  const [serverStatus, setServerStatus] = useState<RequisitionRecord['status'] | null>(null);
  const [failure, setFailure] = useState<RequisitionFailure | null>(null);
  const posting = useRef(false);
  const refreshPending = useRef(false);
  const finished = useRef(false);
  const [attempt] = useState(createRequisitionActionAttempt);
  const [busy, setBusy] = useState(false);
  const [refreshingSaved, setRefreshingSaved] = useState(false);
  const uncertain = useRef<{
    kind: 'submit' | 'submitAndAuthorize' | 'authorize' | 'approve' | 'reject';
    node?: string | null;
    keyUsed?: boolean;
    status: RequisitionRecord['status'];
    modifiedDate: RequisitionRecord['modifiedDate'];
  } | null>(null);
  const [uncertainty, setUncertainty] = useState<typeof uncertain.current>(null);
  const updateUncertain = (next: typeof uncertain.current) => {
    uncertain.current = next;
    setUncertainty(next);
  };
  const latest = useRef({ record, editor });
  latest.current = { record, editor };
  const requireRejectionComment = (kind: string) =>
    kind === 'reject' &&
    !uncertain.current &&
    !latest.current.editor.draft.draftStatusMessage.trim();
  const [opening] = useState(() =>
    requisitionReturnTarget(router.state.location.state, router.state.location.search),
  );
  const startCapture = async (fresh: RequisitionRecord, scope: number) => {
    const lease = await beginCopy(fresh.id);
    assertSessionScope(scope);
    attachCopyLease(fresh, lease);
    const version = ++captureVersion.current;
    const result = captureSingle(queryClient, lease, fresh, 'read').then(
      () => {
        if (scope === getSessionScope() && version === captureVersion.current) setCopyFailure(null);
      },
      (error: unknown) => {
        if (scope === getSessionScope() && version === captureVersion.current)
          setCopyFailure(error);
        return error;
      },
    );
    setCopyResult(result);
  };
  const reload = async (keepKey = false) => {
    const scope = getSessionScope();
    requireOnline();
    const fresh = await fetchRequisition(record.id);
    assertSessionScope(scope);
    await editor.device.update(fresh);
    assertSessionScope(scope);
    if (isSecureOrigin) await startCapture(fresh, scope);
    setLoaderOutdated(false);
    setRecord(fresh);
    queryClient.setQueryData(requisitionOptions(record.id).queryKey, fresh);
    setFailure(null);
    setServerStatus(null);
    updateUncertain(null);
    refreshPending.current = false;
    if (!keepKey) attempt.key = randomId();
    return fresh;
  };
  const refreshSaved = async () => {
    const scope = getSessionScope();
    const saved = await fetchRequisition(record.id);
    assertSessionScope(scope);
    if (finished.current) return saved;
    const { record: previous, editor: currentEditor } = latest.current;
    const draft = currentEditor.form.state.values.draft;
    const next = mergeRequisitionDraft(
      saved,
      draft,
      draftBaseValues(previous, draft),
      previous,
      {},
      attemptedSave.current,
      lineDefaults,
    ).draft;
    editor.form.setFieldValue('draft', next);
    editor.device.write(next, saved);
    setRecord(saved);
    latest.current = { record: saved, editor };
    refreshPending.current = false;
    queryClient.setQueryData(requisitionOptions(saved.id).queryKey, saved);
    await editor.device.flush({ allowFailure: true });
    assertSessionScope(scope);
    if (isSecureOrigin) await startCapture(saved, scope);
    return saved;
  };
  const needsReconcile = useRef(false);
  const saveFailed = useRef(false);
  const attemptedSave = useRef<RequisitionRecord | undefined>(undefined);
  const acceptedDraft = useRef<string | undefined>(undefined);
  const [merge, setMerge] = useState<{
    fresh: RequisitionRecord;
    draft: RequisitionDraft;
    base: ReturnType<typeof draftBaseValues>;
    original: RequisitionRecord;
    conflicts: DraftFieldConflict[];
  } | null>(null);
  const reconciliationVersion = useRef(0);
  const adoptMerge = async (draft: RequisitionDraft, fresh: RequisitionRecord, scope: number) => {
    await editor.device.rebase(draft, fresh);
    assertSessionScope(scope);
    editor.form.setFieldValue('draft', draft);
    const previous = latest.current.record;
    if (
      previous.status !== fresh.status ||
      previous.supervisoryNode !== fresh.supervisoryNode ||
      previous.facility.id !== fresh.facility.id ||
      previous.program.id !== fresh.program.id
    )
      accessEpoch.current = undefined;
    setRecord(fresh);
    latest.current = { record: fresh, editor };
    queryClient.setQueryData(requisitionOptions(fresh.id).queryKey, fresh);
    setLoaderOutdated(false);
    needsReconcile.current = false;
    refreshPending.current = false;
  };
  const reconcile = async (server?: RequisitionRecord) => {
    const scope = getSessionScope();
    requireOnline();
    const original = latest.current.record;
    reconciliationVersion.current += 1;
    const fresh = server ?? (await fetchRequisition(original.id));
    assertSessionScope(scope);
    const draft = editor.device.recoveryDraft() ?? latest.current.editor.form.state.values.draft;
    const base = {
      ...(editor.device.outdated ? {} : draftBaseValues(original, draft)),
      ...editor.device.baseValues(),
    };
    const result = mergeRequisitionDraft(
      fresh,
      draft,
      base,
      original,
      {},
      attemptedSave.current,
      lineDefaults,
    );
    if (result.conflicts.length) {
      setMerge({ fresh, draft, base, original, conflicts: result.conflicts });
    } else {
      await adoptMerge(result.draft, fresh, scope);
    }
    return result.conflicts.length === 0;
  };
  const savedRefresh = useRef<Promise<RequisitionRecord> | undefined>(undefined);
  const settleSavedRefresh = () => savedRefresh.current ?? refreshSaved();
  const sync = async (
    refreshMode: 'wait' | 'background' | 'lifecycle',
    savePolicy: typeof policy,
    policyRecord: RequisitionRecord,
  ) => {
    const scope = getSessionScope();
    await editor.device.flush({ allowFailure: true });
    assertSessionScope(scope);
    requireOnline();
    if (needsReconcile.current && !(await reconcile())) throw new RequisitionRetryConflict();
    if (savedRefresh.current || refreshPending.current) {
      await settleSavedRefresh();
      assertSessionScope(scope);
      requireOnline();
    }
    const current = latest.current.record;
    if (
      current.status !== policyRecord.status ||
      current.supervisoryNode !== policyRecord.supervisoryNode ||
      current.facility.id !== policyRecord.facility.id ||
      current.program.id !== policyRecord.program.id
    )
      throw new RequisitionRetryConflict();
    const draft = draftForPermittedFields(
      latest.current.editor.form.state.values.draft,
      savePolicy,
    );
    const sent = applyRequisitionDraft(current, draft, undefined, lineDefaults);
    const patients = applyPatientChanges(parsePatients(current.patientsData), draft.patients);
    const patientErrors =
      savePolicy.patientsEditable && !patients.unreadable ? validatePatients(patients) : {};
    if (Object.keys(patientErrors).length) {
      setValidation({ allSkipped: false, patient: Object.keys(patientErrors)[0] });
      throw new PatientsPayloadError();
    }
    const needsPatientModels =
      sent.template.patientsTabEnabled ||
      (savePolicy.patientsEditable &&
        sent.template.columnsMap.numberOfPatientsOnTreatmentNextMonth?.source === 'CALCULATED');
    const models = new Map(
      (needsPatientModels ? buildLines(sent, products, approved) : []).map((model) => [
        model.line.id,
        model,
      ]),
    );
    if (
      savePolicy.patientsEditable &&
      !patients.unreadable &&
      sent.template.columnsMap.numberOfPatientsOnTreatmentNextMonth?.source === 'CALCULATED'
    ) {
      sent.requisitionLineItems = sent.requisitionLineItems.map((line) => ({
        ...line,
        numberOfPatientsOnTreatmentNextMonth: patientsForProduct(
          patients,
          models.get(line.id)?.product?.productCode ?? '',
        ),
      }));
    }
    if (sent.template.patientsTabEnabled) {
      const invalid = sent.requisitionLineItems.find((line) =>
        patientCountError(
          draft.lines[line.id]?.numberOfPatientsOnTreatmentNextMonth ??
            line.numberOfPatientsOnTreatmentNextMonth,
        ),
      );
      if (invalid) {
        const model = models.get(invalid.id);
        setValidation({
          allSkipped: false,
          target: {
            id: invalid.id,
            field: 'numberOfPatientsOnTreatmentNextMonth',
            fullSupply: model?.fullSupply ?? true,
          },
        });
        throw new PatientsPayloadError();
      }
    }
    const sentDraft = JSON.stringify(latest.current.editor.form.state.values.draft);
    attemptedSave.current = sent;
    let response: RequisitionRecord;
    try {
      response = await saveRequisition(
        sent,
        draft.addedLines.map((line) => line.id),
      );
    } catch (error) {
      saveFailed.current = true;
      if (toRequisitionFailure(error).kind === 'conflict') needsReconcile.current = true;
      throw error;
    }
    assertSessionScope(scope);
    acceptedDraft.current = sentDraft;
    refreshPending.current = true;
    void queryClient.invalidateQueries({
      queryKey: [...queryKeys.requisitions.all, 'batch'],
      refetchType: 'none',
    });
    if (refreshMode === 'lifecycle') return response;
    const refresh = refreshSaved();
    if (refreshMode === 'wait') return refresh;
    savedRefresh.current = refresh;
    setRefreshingSaved(true);
    void refresh.catch((error: unknown) => {
      if (scope !== getSessionScope() || isSilentApiError(error)) return;
      reportRequisitionActionError(error);
      setFailure(toRequisitionFailure(error, false));
    });
    void refresh
      .finally(() => {
        if (savedRefresh.current !== refresh) return;
        savedRefresh.current = undefined;
        setRefreshingSaved(false);
      })
      .catch(() => undefined);
    return response;
  };
  const mutation = useSessionMutation({
    retry: false,
    mutationFn: async (kind: EditorAction | 'update' | 'print') => {
      const scope = getSessionScope();
      const reuseSaved =
        refreshPending.current &&
        !needsReconcile.current &&
        ['submit', 'submitAndAuthorize', 'authorize', 'approve', 'reject'].includes(kind) &&
        acceptedDraft.current === JSON.stringify(latest.current.editor.form.state.values.draft);
      if (kind !== 'update' && !reuseSaved && (savedRefresh.current || refreshPending.current)) {
        await settleSavedRefresh();
        assertSessionScope(scope);
        requireOnline();
      }
      if (kind === 'update') {
        await savedRefresh.current?.catch(() => undefined);
        assertSessionScope(scope);
        if (failure?.kind === 'forbidden') {
          await queryClient.invalidateQueries({
            queryKey: permissionsOptions(data.userId).queryKey,
            refetchType: 'none',
          });
          assertSessionScope(scope);
          await queryClient.invalidateQueries({
            queryKey: requisitionOptions(record.id).queryKey,
            refetchType: 'none',
          });
          assertSessionScope(scope);
          try {
            await reload();
          } finally {
            assertSessionScope(scope);
            await router.invalidate();
            assertSessionScope(scope);
          }
        } else await reload(!!uncertain.current && isApprovalKind(uncertain.current.kind));
        assertSessionScope(scope);
        updateUncertain(null);
        return;
      }
      requireOnline();
      const reconcilePending = needsReconcile.current && !uncertain.current;
      if (reconcilePending && !(await reconcile())) throw new RequisitionRetryConflict();
      assertSessionScope(scope);
      let checkedPolicy: ReturnType<typeof requisitionCapabilities> | undefined;
      if (reconcilePending || accessEpoch.current !== uploadAccessEpoch()) {
        const epoch = uploadAccessEpoch();
        const access = await freshRequisitionAccess(queryClient);
        assertSessionScope(scope);
        const checkPolicy = async () => {
          const adopted = latest.current.record;
          const nodes = await currentApprovalNodes(queryClient, access, adopted);
          assertSessionScope(scope);
          return requisitionCapabilities({
            ...capabilityContext(adopted, access, program),
            currentNodeId: nodes[0],
          });
        };
        checkedPolicy = await checkPolicy();
        if (!uncertain.current) {
          if (!checkedPolicy.actions.includes(kind))
            throw new ForbiddenError(RIGHTS.requisitionView);
          const fresh = await fetchRequisition(record.id);
          assertSessionScope(scope);
          const baseline = latest.current.record;
          if (fresh.modifiedDate !== baseline.modifiedDate || fresh.status !== baseline.status) {
            if (kind !== 'sync' && !needsReconcile.current) {
              needsReconcile.current = true;
              throw new RequisitionRetryConflict();
            }
            const clean = await reconcile(fresh);
            assertSessionScope(scope);
            if (!clean) throw new RequisitionRetryConflict();
            checkedPolicy = await checkPolicy();
            if (!checkedPolicy.actions.includes(kind))
              throw new ForbiddenError(RIGHTS.requisitionView);
          }
        }
        requireOnline();
        if (epoch !== uploadAccessEpoch()) throw new RequisitionRetryConflict();
        if (checkedPolicy.actions.includes(kind)) accessEpoch.current = epoch;
      }
      let advanced = false;
      let saved: RequisitionRecord | undefined;
      const retry = uncertain.current;
      if (requireRejectionComment(kind)) throw new MissingRejectionComment();
      if (retry) {
        if (kind !== retry.kind) throw new RequisitionRetryConflict();
        const fresh = await fetchRequisition(record.id);
        assertSessionScope(scope);
        const approval = isApprovalKind(retry.kind);
        advanced = lifecycleLanded(retry.kind, fresh, retry.node);
        if (advanced) {
          setRecord(fresh);
          queryClient.setQueryData(requisitionOptions(record.id).queryKey, fresh);
        } else if (
          fresh.status !== retry.status ||
          (approval && fresh.supervisoryNode !== retry.node) ||
          !retry.modifiedDate ||
          fresh.modifiedDate !== retry.modifiedDate
        ) {
          if (approval) {
            await reconcile(fresh);
            assertSessionScope(scope);
            updateUncertain(null);
            attempt.key = randomId();
          }
          throw new RequisitionRetryConflict();
        } else if (approval && retry.keyUsed) {
          updateUncertain(null);
          attempt.key = randomId();
        }
      } else if (
        kind === 'sync' ||
        kind === 'print' ||
        kind === 'submit' ||
        kind === 'submitAndAuthorize' ||
        kind === 'authorize' ||
        isApprovalKind(kind)
      ) {
        saved = reuseSaved
          ? attemptedSave.current
          : await sync(
              kind === 'sync' ? 'background' : kind === 'print' ? 'wait' : 'lifecycle',
              checkedPolicy ?? policy,
              checkedPolicy ? latest.current.record : record,
            );
        assertSessionScope(scope);
      }
      requireOnline();
      if (!advanced && checkedPolicy && !checkedPolicy.actions.includes(kind))
        throw new ForbiddenError(RIGHTS.requisitionView);
      if (!advanced) {
        if (
          kind === 'submit' ||
          kind === 'submitAndAuthorize' ||
          kind === 'authorize' ||
          isApprovalKind(kind)
        ) {
          let base = saved ?? latest.current.record;
          try {
            if (kind === 'approve') await approveRequisition(record.id, attempt);
            else if (kind === 'reject') {
              if (!retry && !attemptedSave.current?.draftStatusMessage?.trim())
                throw new MissingRejectionComment();
              await rejectRequisition(record.id, attempt, rejectReasons);
            } else if (kind === 'authorize') await authorizeRequisition(record.id, attempt);
            else await submitRequisition(record.id, attempt);
          } catch (error) {
            assertSessionScope(scope);
            if (refreshPending.current) {
              try {
                const fresh = await settleSavedRefresh();
                advanced = lifecycleLanded(kind, fresh, base.supervisoryNode);
                base = fresh;
              } catch {
                assertSessionScope(scope);
                needsReconcile.current = true;
              }
            }
            if (!advanced) {
              const status = isAxiosError(error) ? error.response?.status : undefined;
              const locked =
                isAxiosError(error) &&
                status === 409 &&
                error.response?.data?.messageKey === 'requisition.error.approve.inProgress';
              if (locked && !retry) {
                updateUncertain(null);
                attempt.key = randomId();
                throw new ApprovalInProgress(t('requisitions.edit.approval-in-progress'));
              }
              if (
                isAxiosError(error) &&
                (!error.response ||
                  (isApprovalKind(kind) && (status === 409 || (status ?? 0) >= 500)))
              )
                updateUncertain({
                  kind,
                  status: base.status,
                  modifiedDate: needsReconcile.current ? undefined : base.modifiedDate,
                  node: base.supervisoryNode,
                  keyUsed: toRequisitionFailure(error).kind === 'key-used',
                });
              else updateUncertain(null);
              throw error;
            }
          }
          updateUncertain(null);
        } else if (kind === 'skip') await skipRequisition(record.id, attempt);
        else if (kind === 'delete') await deleteRequisition(record.id);
      }
      assertSessionScope(scope);
      if (kind === 'sync' || kind === 'print') {
        if (kind === 'sync')
          toast.success(t('requisitions.edit.synced-title'), {
            description: t('requisitions.edit.synced-description'),
          });
        return;
      }
      finished.current = true;
      let clearFailed = false;
      let retired = false;
      try {
        await editor.device.clear();
      } catch {
        assertSessionScope(scope);
        clearFailed = true;
      }
      assertSessionScope(scope);
      if (isSecureOrigin) {
        try {
          await retireCopy(await beginCopy(record.id));
          assertSessionScope(scope);
          retired = true;
        } catch (error) {
          assertSessionScope(scope);
          if (!(error instanceof LocalDataUnavailableError))
            toast.error(t('requisitions.offline.failed-title'), {
              description: t('requisitions.offline.failed-description'),
            });
        }
      }
      assertSessionScope(scope);
      if (clearFailed && !retired)
        toast.error(t('requisitions.edit.error-title'), {
          description: t('requisitions.edit.clear-error'),
        });
      queryClient.removeQueries({ queryKey: requisitionOptions(record.id).queryKey });
      queryClient.removeQueries({ queryKey: requisitionStatusMessagesOptions(record.id).queryKey });
      if (isApprovalKind(kind)) removeApprovedFromLists(queryClient, [record.id]);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.requisitions.all,
        refetchType: 'none',
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
      if (isSecureOrigin && retired && kind !== 'delete' && kind !== 'skip') {
        void (async () => {
          const fresh = await fetchRequisition(record.id);
          assertSessionScope(scope);
          const lease = await beginCopy(record.id);
          await captureSingle(queryClient, lease, fresh, 'read', { freshMessages: true });
        })().catch((error: unknown) => {
          if (scope !== getSessionScope() || error instanceof LocalDataUnavailableError) return;
          toast.error(t('requisitions.offline.failed-title'), {
            description: t('requisitions.offline.refresh-failed-description'),
          });
        });
      }
      toast.success(
        t(
          `requisitions.edit.success.${kind === 'submitAndAuthorize' ? 'submit-and-authorize' : kind}`,
        ),
        {
          description: t(
            `requisitions.edit.success.${kind === 'submitAndAuthorize' ? 'submit-and-authorize' : kind}-description`,
          ),
        },
      );
      const direct = !router.state.location.state.requisitionReturn && !search.facility;
      await router.navigate(
        direct
          ? {
              to: isApprovalKind(kind) ? '/requisitions/approve' : '/requisitions/initiate',
              search: {},
            }
          : opening,
      );
      assertSessionScope(scope);
      router.clearCache({
        filter: (match) =>
          'requisitionId' in match.params && match.params.requisitionId === record.id,
      });
      assertSessionScope(scope);
    },
  });
  const run = async (kind: EditorAction | 'update' | 'print') => {
    if (posting.current || finished.current) return false;
    if (requireRejectionComment(kind)) {
      setAction(null);
      setCommentRequired(true);
      return false;
    }
    posting.current = true;
    setBusy(true);
    saveFailed.current = false;
    const reconciledBefore = reconciliationVersion.current;
    try {
      await mutation.mutateAsync(kind);
      if (!mutation.isCurrent()) return false;
      setAction(null);
      return true;
    } catch (error) {
      if (!mutation.isCurrent()) return false;
      setAction(null);
      if (error instanceof MissingRejectionComment) {
        setCommentRequired(true);
        return false;
      }
      if (error instanceof PatientsPayloadError || isSilentApiError(error)) return false;
      reportRequisitionActionError(error);
      const failure =
        uncertain.current && isApprovalKind(uncertain.current.kind)
          ? { kind: 'reconciling' as const }
          : toRequisitionFailure(error);
      if (
        kind === 'sync' &&
        saveFailed.current &&
        reconciliationVersion.current === reconciledBefore &&
        !refreshPending.current &&
        !uncertain.current &&
        (failure.kind === 'conflict' ||
          (isAxiosError(error) && (!error.response || error.response.status >= 500)))
      ) {
        needsReconcile.current = true;
        try {
          const clean = await reconcile();
          if (!mutation.isCurrent()) return false;
          if (clean) {
            setFailure(null);
            await mutation.mutateAsync('sync');
            return mutation.isCurrent();
          }
        } catch (recoveryError) {
          if (!mutation.isCurrent() || isSilentApiError(recoveryError)) return false;
          reportRequisitionActionError(recoveryError);
          setFailure(toRequisitionFailure(recoveryError, false));
          return false;
        }
      }
      if (failure.kind === 'key-used') {
        const fresh = await fetchRequisition(record.id).catch(() => undefined);
        if (!mutation.isCurrent()) return false;
        if (fresh) setServerStatus(fresh.status);
      }
      if (
        isAxiosError(error) &&
        error.response?.data?.messageKey === 'requisition.error.reject.requisitionWasSplit'
      ) {
        setFailure({ kind: 'server', message: t('requisitions.edit.split-rejection') });
      } else setFailure(failure);
      return false;
    } finally {
      posting.current = false;
      if (mutation.isCurrent()) setBusy(false);
    }
  };
  const print = usePrintReport({
    userId: data.userId,
    serverAuthorized: true,
    right: RIGHTS.requisitionView,
    facilityId: record.facility.id,
    programId: record.program.id,
    beforeRequest: policy.actions.includes('sync') ? () => run('print') : undefined,
    request: () => fetchRequisitionReport(record.id),
    onReport: () =>
      openReport(`requisition_${record.id}.pdf`, t('requisitions.requisition.print-loading')),
    successTitle: t('requisitions.requisition.printed-title'),
    successDescription: t('requisitions.requisition.printed'),
    errorTitle: t('requisitions.requisition.print-error-title'),
    errorDescription: t('error.description'),
    refusedDescription: t('requisitions.requisition.print-refused'),
  });
  const pending = busy || print.isPending;
  const adoptingLoader = newerServerRecord(data.record, record);
  const editingBlocked = pending || !!uncertainty || loaderOutdated || adoptingLoader;
  const baseline = useMemo(() => buildRequisitionDraft(record), [record]);
  const dirty = useStore(editor.form.store, (state) =>
    hasUnsyncedRequisitionDraft({ draft: state.values.draft, baseHeaders: baseline }),
  );
  const loaderRecord = useRef(data.record);
  useEffect(() => {
    if (loaderRecord.current === data.record) return;
    loaderRecord.current = data.record;
    if (!newerServerRecord(data.record, record)) return;
    if (dirty) {
      setLoaderOutdated(true);
      return;
    }
    const scope = getSessionScope();
    const next = data.record;
    void editor.device.update(next).then(
      () => {
        if (loaderRecord.current !== next || scope !== getSessionScope()) return;
        if (!newerServerRecord(next, latest.current.record)) return;
        setRecord(next);
        accessEpoch.current = data.accessEpoch;
        setLoaderOutdated(false);
      },
      () => {
        if (loaderRecord.current !== next || scope !== getSessionScope()) return;
        setLoaderOutdated(true);
      },
    );
  }, [data.record, data.accessEpoch, record, dirty, editor]);
  const guard = useDiscardGuard(dirty, {
    pending: pending || (refreshingSaved && !editor.device.deviceAvailable),
    allowLeave: () => finished.current,
    flushBeforeLeave: editor.device.deviceAvailable
      ? async () => {
          try {
            await editor.device.flush();
            return true;
          } catch {
            return false;
          }
        }
      : undefined,
  });
  const begin = (kind: EditorAction) => {
    if (posting.current || pending || finished.current) return;
    if (uncertain.current && isApprovalKind(uncertain.current.kind)) {
      void run(uncertain.current.kind);
      return;
    }
    if (requireRejectionComment(kind)) {
      setCommentRequired(true);
      return;
    }
    if (kind === 'sync') {
      void run(kind);
      return;
    }
    if (
      kind === 'submit' ||
      kind === 'submitAndAuthorize' ||
      kind === 'authorize' ||
      kind === 'approve'
    ) {
      editor.form.setFieldValue('showAllErrors', true);
      if (kind !== 'approve' && record.template.patientsTabEnabled) {
        const patients = applyPatientChanges(
          parsePatients(record.patientsData),
          editor.draft.patients,
        );
        const errors = validatePatients(patients, true);
        if (Object.keys(errors).length) {
          setValidation({ allSkipped: false, patient: Object.keys(errors)[0] });
          return;
        }
      }
      const draft = draftForPermittedFields(editor.draft, policy);
      const models = currentLines(draft);
      const result = validateRequisition(
        record,
        models,
        {
          monthsInPeriod: period.durationInMonths ?? 1,
          columns: policy.approver ? policy.editableColumns : undefined,
        },
        draft.lines,
      );
      const first = models.find((model) => result.lines[model.line.id]);
      if (first || result.errors.length) {
        setValidation({
          allSkipped: result.errors.includes('requisitions.edit.validation.all-skipped'),
          target: first
            ? {
                id: first.line.id,
                field: Object.keys(result.lines[first.line.id])[0],
                fullSupply: first.fullSupply,
              }
            : undefined,
        });
        return;
      }
      if (
        kind !== 'approve' &&
        !record.emergency &&
        program.enableDatePhysicalStockCountCompleted
      ) {
        setDateAction(kind);
        return;
      }
    }
    if (kind === 'reject' && record.template.rejectionReasonWindowVisible) {
      void openDialog({ dialog: 'reject-reasons' });
      return;
    }
    setRejectReasons(undefined);
    setAction(kind);
  };

  const { updateSearch, openDialog, closeDialog } = useSearchNavigation<typeof search>(
    CLOSED_DIALOGS,
    { keepState: true },
  );
  const onAdjustments = useCallback(
    (adjustments: string) => {
      void openDialog({ adjustments });
    },
    [openDialog],
  );
  const fullSupply = (search.tab ?? defaultRequisitionTab(record.template)) === 'fullSupply';
  const rejectionReasonsRequested =
    search.dialog === 'reject-reasons' &&
    record.template.rejectionReasonWindowVisible &&
    policy.actions.includes('reject') &&
    !editingBlocked;
  const showCommentRequired =
    commentRequired || (rejectionReasonsRequested && !hasRejectionComment);
  const commentTarget = () =>
    commentArea.current?.querySelector<HTMLElement>('[data-comment-return]');
  const canAdd = fullSupply ? policy.addFullSupplyProduct : policy.addNonFullSupplyProduct;
  const selectOffered = (available: readonly Orderable[]) => {
    if (!canAdd || editor.device.outdated) return [];
    const models = currentLines();
    const hiddenSkipped = hidesSkipped(
      record.template,
      fullSupply ? 'fullSupply' : 'nonFullSupply',
    );
    const existing = new Map(
      models.flatMap((model) => (model.product ? [[model.product.id, model] as const] : [])),
    );
    const candidates = new Map(available.map((product) => [product.id, product]));
    for (const model of models) {
      if (model.product && model.line.skipped && model.fullSupply === fullSupply && hiddenSkipped)
        candidates.set(model.product.id, { ...model.product, description: null });
    }
    return [...candidates.values()].filter((product) => {
      const entry = product.programs?.findLast((entry) => entry.programId === record.program.id);
      if (!entry || !!entry.fullSupply !== fullSupply) return false;
      const line = existing.get(product.id);
      if (line) return !!line.line.skipped && hiddenSkipped;
      return !fullSupply || record.emergency;
    });
  };
  return (
    <RequisitionCopyContext
      value={{
        representation: 'single',
        local: isDeviceAccess(record),
        id: record.id,
        result: copyResult,
        failure: copyFailure,
      }}
    >
      <RequisitionWorkspace
        heading={<RequisitionHeading record={record} />}
        actions={
          <RequisitionPrint
            print={print}
            disabled={editingBlocked || !!serverStatus || editor.locked}
          />
        }
      >
        <RequisitionCopyNotice
          representation="single"
          local={isDeviceAccess(record)}
          id={record.id}
          result={copyResult}
          failure={copyFailure}
        />
        {serverStatus && (
          <Alert variant="info">
            <AlertTitle>{t('requisitions.edit.key-used-title')}</AlertTitle>
            <AlertDescription>
              {t('requisitions.edit.error.key-used')} {t(REQUISITION_STATUS[serverStatus].labelKey)}
            </AlertDescription>
            <AlertAction>
              <RequisitionUpdate
                tone="info"
                pending={pending}
                onUpdate={() => {
                  setFailure(null);
                  setAction('update');
                }}
              />
            </AlertAction>
          </Alert>
        )}
        {(editor.device.outdated || loaderOutdated) && (
          <RequisitionOutdatedAlert>
            <div className="flex flex-wrap gap-2">
              <ActionTooltip reason={online ? undefined : t('offline.action-description')}>
                <Button
                  variant="warning"
                  disabled={pending || !online}
                  focusableWhenDisabled={!online}
                  onClick={() => {
                    needsReconcile.current = true;
                    void run('sync');
                  }}
                >
                  {t('requisitions.merge.recover')}
                </Button>
              </ActionTooltip>
              <RequisitionUpdate
                tone="warning"
                pending={pending}
                onUpdate={() => {
                  setFailure(null);
                  setAction('update');
                }}
              />
            </div>
          </RequisitionOutdatedAlert>
        )}

        <div ref={commentArea} className="flex flex-col gap-4">
          <QueryBoundary
            resetKey={record.id}
            errorComponent={SectionError}
            pendingFallback={<RequisitionHeaderSkeleton record={record} />}
          >
            <RequisitionHeader record={record} />
          </QueryBoundary>
          <QueryBoundary
            resetKey={record.id}
            errorComponent={SectionError}
            pendingFallback={
              <RequisitionCommentsSkeleton record={record} canComment={policy.comments} />
            }
          >
            <RequisitionComments
              pending={editingBlocked || editor.locked}
              editor={policy.comments ? editor : undefined}
              record={record}
              history={search.history}
              rejection={search.rejection}
              comment={search.comment}
              onHistory={() => void openDialog({ history: true })}
              onRejection={() => void openDialog({ rejection: true })}
              onComment={() => void openDialog({ comment: true })}
              onClose={closeDialog}
            />
          </QueryBoundary>
          <QueryBoundary
            resetKey={record.id}
            errorComponent={SectionError}
            pendingFallback={
              <RequisitionTabsPending
                record={record}
                tab={search.tab}
                search={{ product: search.product, skipped: search.skipped }}
                showNonFullSupply={!!program.showNonFullSupplyTab}
                editing={{ ...policy, deviceAvailable: editor.device.deviceAvailable }}
                supplyingStock={
                  policy.approver &&
                  !!record.template.columnsMap.supplyingFacilityStockOnHand?.isDisplayed
                }
                unit={unit}
                canSwitch={canSwitch}
              />
            }
          >
            <RequisitionPolicyTabs
              data={{ ...data, record: gridRecord }}
              policy={policy}
              pending={editingBlocked}
              editor={editor}
              onAddProduct={() => void openDialog({ addProduct: true })}
              onSetAllApprovedZero={
                policy.setAllApprovedZero
                  ? () => {
                      if (editingBlocked || editor.locked || finished.current) return 0;
                      const ids = record.requisitionLineItems.map((line) => line.id);
                      editor.setLines(ids, { approvedQuantity: 0 });
                      return ids.length;
                    }
                  : undefined
              }
              unit={unit}
              setUnit={setUnit}
              canSwitch={canSwitch}
              tab={search.tab}
              onTabChange={(tab) =>
                updateSearch({
                  tab: tab === defaultRequisitionTab(record.template) ? undefined : tab,
                  detailPage: undefined,
                })
              }
              search={search}
              onSearchChange={updateSearch}
              onAdjustments={onAdjustments}
              onCloseAdjustments={closeDialog}
            />
          </QueryBoundary>
        </div>
      </RequisitionWorkspace>
      <RequisitionFooter
        policy={policy}
        pending={pending}
        disabled={!!serverStatus || editor.locked || loaderOutdated || adoptingLoader}
        onAction={begin}
        reconciling={uncertainty && isApprovalKind(uncertainty.kind) ? uncertainty.kind : undefined}
      />
      <DiscardChangesDialog
        {...guard.dialog}
        description={t(
          editor.device.deviceAvailable
            ? 'requisitions.edit.discard-description'
            : 'orders.edit.discard-description',
        )}
      />
      {action && (
        <RequisitionActionDialog
          action={action}
          warningKey={
            (action === 'submit' || action === 'submitAndAuthorize') &&
            isNonOrderingPeriod(program.code, period.name, getRequisitionWarning())
              ? 'requisitions.edit.actions.tb-non-ordering-confirm'
              : undefined
          }
          pending={pending}
          onClose={() => setAction(null)}
          onConfirm={() => void run(action)}
        />
      )}
      <InvalidSubmitDialog
        open={showCommentRequired}
        title={t('requisitions.edit.reject.comment-required-title')}
        description={t('requisitions.edit.reject.comment-required')}
        closeLabel={t('dialog.close')}
        finalFocus={false}
        onOpenChange={(open) => {
          if (open) return;
          setCommentRequired(false);
          if (search.dialog === 'reject-reasons') void closeDialog();
        }}
        onOpenChangeComplete={(open) => {
          if (open) return;
          const control = commentTarget();
          if (control) revealField(control, !!control.closest('li'));
        }}
      />
      {rejectionReasonsRequested && hasRejectionComment && (
        <RejectReasonsDialog
          onClose={closeDialog}
          onConfirm={(reasons) => {
            if (requireRejectionComment('reject')) {
              setCommentRequired(true);
              void closeDialog();
              return;
            }
            setRejectReasons(reasons);
            closeDialog();
            setAction('reject');
          }}
        />
      )}
      {dateAction && (
        <StockCountDateDialog
          today={today}
          action={dateAction === 'authorize' ? 'authorize' : 'submit'}
          value={editor.draft.datePhysicalStockCountCompleted ?? ''}
          onClose={() => setDateAction(null)}
          onConfirm={(date) => {
            editor.form.setFieldValue('draft.datePhysicalStockCountCompleted', date);
            setAction(dateAction);
            setDateAction(null);
          }}
        />
      )}
      {merge && (
        <RequisitionMergeDialog
          conflicts={merge.conflicts}
          record={merge.original}
          lineLabels={Object.fromEntries(
            buildLines(
              {
                ...merge.original,
                requisitionLineItems: [
                  ...merge.original.requisitionLineItems,
                  ...merge.draft.addedLines,
                ],
              },
              products,
              approved,
            ).map((model) => [
              model.line.id,
              [model.product?.productCode, model.product?.fullProductName]
                .filter(Boolean)
                .join(' - '),
            ]),
          )}
          onClose={() => setMerge(null)}
          onResolve={async (choices) => {
            const scope = getSessionScope();
            const result = mergeRequisitionDraft(
              merge.fresh,
              merge.draft,
              merge.base,
              merge.original,
              choices,
              attemptedSave.current,
              lineDefaults,
            );
            await adoptMerge(result.draft, merge.fresh, scope);
            setMerge(null);
            setFailure(null);
            await run('sync');
          }}
        />
      )}
      {failure && !merge && (
        <RequisitionErrorDialog
          error={failure}
          pending={pending}
          onUpdate={() => {
            setFailure(null);
            setAction('update');
          }}
          onClose={() => setFailure(null)}
        />
      )}
      {validation && (
        <RequisitionValidationDialog
          allSkipped={validation.allSkipped}
          finalFocus={validation.target || validation.patient ? () => false : undefined}
          onClose={() => {
            const target = validation.target;
            const patient = validation.patient;
            setValidation(null);
            if (patient) {
              void router
                .navigate({
                  to: '.',
                  state: true,
                  search: { ...search, tab: 'patients' },
                } as never)
                .then(() => {
                  requestAnimationFrame(() => {
                    const node = document.querySelector<HTMLElement>(`[name="texts.${patient}"]`);
                    if (node) revealField(node, !!node.closest('li'));
                  });
                });
              return;
            }
            if (!target) return;
            const tab = target.fullSupply ? 'fullSupply' : 'nonFullSupply';
            document.dispatchEvent(
              new CustomEvent('requisition-lines-refresh', {
                detail: { requisitionId: record.id },
              }),
            );
            const tabLines = currentLines().filter(
              (model) => model.fullSupply === target.fullSupply,
            );
            const lines = filterLines(tabLines, {
              hidden: hidesSkipped(record.template, tab) ? skippedLineIds(tabLines) : undefined,
            });
            const page =
              Math.floor(
                lines.findIndex((model) => model.line.id === target.id) / (search.detailSize ?? 10),
              ) + 1;
            void router
              .navigate({
                to: '.',
                state: true,
                search: {
                  ...search,
                  tab,
                  product: undefined,
                  skipped: undefined,
                  detailPage: page === 1 ? undefined : page,
                },
              } as never)
              .then(() => {
                document.dispatchEvent(
                  new CustomEvent('requisition-line-focus', {
                    detail: { requisitionId: record.id, lineId: target.id },
                  }),
                );
                const focus = () => {
                  const node = document.querySelector<HTMLElement>(
                    `[name^="quantities.${target.id}:${target.field}."], [name="texts.${target.id}:${target.field}"], [name^="quantities.${target.id}:"], [name^="texts.${target.id}:"]`,
                  );
                  if (node) revealField(node, !!node.closest('li'));
                };
                requestAnimationFrame(() => requestAnimationFrame(focus));
              });
          }}
        />
      )}
      {search.adjustments &&
        policy.editable &&
        policy.editableColumns.includes('totalLossesAndAdjustments') &&
        !editingBlocked &&
        !editor.locked &&
        (() => {
          const model = currentLines().find((model) => model.line.id === search.adjustments);
          return model ? (
            <AdjustmentsEditorDialog
              model={model}
              reasons={record.stockAdjustmentReasons ?? []}
              unit={unit}
              onClose={closeDialog}
              onSave={(stockAdjustments) => {
                editor.setLine(model.line.id, { stockAdjustments });
                void closeDialog();
              }}
            />
          ) : null;
        })()}
      {search.addProduct && canAdd && !editingBlocked && !editor.locked && (
        <AddProductsDialog
          load={{
            requisitionId: record.id,
            identities: record.availableProducts ?? [],
            select: selectOffered,
          }}
          onClose={closeDialog}
          onSave={(picked) => {
            const nextLines = [
              ...gridRecord.requisitionLineItems,
              ...picked.map((product) => ({
                orderable: { id: product.id, versionNumber: product.meta?.versionNumber ?? 1 },
              })),
            ];
            const options = orderablesByIdentitiesOptions(nextLines.map((line) => line.orderable));
            const combined = new Map(
              [...products, ...picked].map((product) => [product.id, product]),
            );
            queryClient.setQueryData(options.queryKey, [...combined.values()]);
            const models = currentLines();
            editor.form.setFieldValue('draft', (draft) => {
              const lines = { ...draft.lines };
              const addedLines = [...draft.addedLines];
              for (const product of picked) {
                const hidden = models.find(
                  (model) => model.product?.id === product.id && model.line.skipped,
                );
                if (hidden) lines[hidden.line.id] = { ...lines[hidden.line.id], skipped: false };
                else {
                  const entry = product.programs?.findLast(
                    (entry) => entry.programId === record.program.id,
                  );
                  addedLines.push({
                    id: randomId(),
                    orderable: {
                      id: product.id,
                      versionNumber: product.meta?.versionNumber ?? 1,
                    },
                    pricePerPack: entry?.pricePerPack,
                  });
                }
              }
              return { ...draft, lines, addedLines };
            });
            void closeDialog();
          }}
        />
      )}
    </RequisitionCopyContext>
  );
}

function RequisitionUpdate({
  tone,
  pending,
  onUpdate,
}: {
  tone: 'warning' | 'info';
  pending: boolean;
  onUpdate: () => void;
}) {
  const { t } = useTranslation();
  const online = useOnline();
  const reason = online ? undefined : t('offline.action-description');
  return (
    <ActionTooltip reason={reason}>
      <Button
        variant={tone}
        disabled={pending || !online}
        focusableWhenDisabled={!online}
        aria-description={reason}
        onClick={onUpdate}
      >
        {t('requisitions.edit.update')}
      </Button>
    </ActionTooltip>
  );
}

function RequisitionPolicyTabs({
  data,
  policy,
  pending,
  ...props
}: {
  data: RequisitionData;
  policy: ReturnType<typeof useRequisitionPolicy>;
  pending: boolean;
} & Omit<ComponentProps<typeof RequisitionTabs>, 'record' | 'supplyingStock' | 'editing'>) {
  const { approver } = policy;
  const columnsKey = policy.editableColumns.join('|');
  const editableColumns = useMemo(() => (columnsKey ? columnsKey.split('|') : []), [columnsKey]);
  const editor = props.editor;
  const editable = !!editor && policy.editable;
  const blocked = pending || !!editor?.locked;
  const editing = useMemo(
    () =>
      editor
        ? {
            editor,
            editable,
            pending: blocked,
            editableColumns,
            approver: policy.approver,
            patientsEditable: policy.patientsEditable,
            skipLines: policy.skipLines,
            skippedFilter: policy.skippedFilter,
            productFilter: policy.productFilter,
            addFullSupplyProduct: policy.addFullSupplyProduct,
            addNonFullSupplyProduct: policy.addNonFullSupplyProduct,
          }
        : undefined,
    [
      editor,
      editable,
      blocked,
      editableColumns,
      policy.approver,
      policy.patientsEditable,
      policy.skipLines,
      policy.skippedFilter,
      policy.productFilter,
      policy.addFullSupplyProduct,
      policy.addNonFullSupplyProduct,
    ],
  );
  return (
    <RequisitionTabs
      {...props}
      record={data.record}
      editing={editing}
      supplyingStock={
        approver && !!data.record.template.columnsMap.supplyingFacilityStockOnHand?.isDisplayed
      }
    />
  );
}

function RequisitionHeading({ record }: { record: RequisitionRecord }) {
  const { t } = useTranslation();
  const [{ data: program }, { data: facility }, { data: period }] = useSuspenseQueries({
    queries: [
      programLookupOptions(record.program.id),
      facilityOptions(record.facility.id),
      processingPeriodOptions(record.processingPeriod.id),
    ],
  });
  return (
    <WorkspaceHeading>
      <WorkspaceIcon>
        <ClipboardListIcon />
      </WorkspaceIcon>
      <WorkspaceTitle>
        {t('requisitions.requisition.title', {
          program: program.name,
          facilityType: facility.type.name,
        })}
      </WorkspaceTitle>
      <WorkspaceDescription>
        {t('requisitions.requisition.description', {
          facility: facility.name,
          period: period.name,
        })}{' '}
      </WorkspaceDescription>
    </WorkspaceHeading>
  );
}
function RequisitionHeadingSkeleton() {
  return (
    <WorkspaceHeading>
      <WorkspaceIcon>
        <ClipboardListIcon />
      </WorkspaceIcon>
      <WorkspaceTitle>
        <TitleSkeleton />
      </WorkspaceTitle>
      <WorkspaceDescription>
        <DescriptionSkeleton />
      </WorkspaceDescription>
    </WorkspaceHeading>
  );
}

function useRequisitionPolicy(data: RequisitionData) {
  const { record, access } = data;
  const { data: program } = useSuspenseQuery(programLookupOptions(record.program.id));
  const approvalNodes = approvalNodesFor(access, record.program.id);
  const { data: nodes } = useSuspenseQuery(
    requisitionNodesOptions(
      !record.supervisoryNode && ['AUTHORIZED', 'IN_APPROVAL'].includes(record.status)
        ? approvalNodes
        : [],
    ),
  );
  const groups = useSuspenseQueries({
    queries: nodes.flatMap((node) =>
      node.requisitionGroup ? [requisitionGroupOptions(node.requisitionGroup.id)] : [],
    ),
  });
  const currentNodes = record.supervisoryNode
    ? [record.supervisoryNode]
    : nodes
        .filter((node) =>
          groups.some(
            ({ data: group }) =>
              group.id === node.requisitionGroup?.id &&
              group.memberFacilities.some(({ id }) => id === record.facility.id),
          ),
        )
        .map(({ id }) => id);
  const unskip = unskipSetting(useQuery(unskipSettingOptions()));
  const context = capabilityContext(record, access, program, unskip);
  const policies = (currentNodes.length ? currentNodes : [undefined]).map((currentNodeId) =>
    requisitionCapabilities({ ...context, currentNodeId }),
  );
  return {
    ...(policies.find((policy) => policy.editable) ?? policies[0]),
    approver: policies.some((policy) => policy.approver),
  };
}

function RequisitionPrint({
  print,
  disabled = false,
}: {
  print: ReturnType<typeof usePrintReport>;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <ActionTooltip reason={print.disabledReason}>
      <Button
        size="lg"
        disabled={disabled || print.offline || print.isPending}
        onClick={print.print}
        focusableWhenDisabled={print.offline}
        aria-description={print.disabledReason}
      >
        {print.isPending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <PrinterIcon data-icon="inline-start" />
        )}
        {t('requisitions.requisition.print')}
      </Button>
    </ActionTooltip>
  );
}
function TitleSkeleton() {
  return (
    <span className="block h-5 w-64 max-w-full">
      <Skeleton fill />
    </span>
  );
}
function DescriptionSkeleton() {
  return (
    <span className="flex h-5 items-center">
      <span className="block h-4 w-48 max-w-full">
        <Skeleton fill inline />
      </span>
    </span>
  );
}
function PrintPending() {
  const { t } = useTranslation();
  return (
    <Button size="lg" disabled>
      <PrinterIcon data-icon="inline-start" />
      {t('requisitions.requisition.print')}
    </Button>
  );
}
function RequisitionPending() {
  const detailKey = requisitionDetailKey(Route.useParams().requisitionId);
  useReloadForUser(
    useLoginData((state) => state.referenceDataUserId),
    detailKey,
  );
  const queryClient = useQueryClient();
  const quantity = useQuantityUnit();
  const search = Route.useSearch();
  const userId = useLoginData((state) => state.referenceDataUserId);
  const record = queryClient.getQueryData<RequisitionRecord>(detailKey);
  const permissions = userId
    ? queryClient.getQueryData(permissionsOptions(userId).queryKey)
    : undefined;
  const program = useCachedProgram(record?.program.id);
  const unskip = useCachedUnskipSetting();
  const pending = record && permissions && pendingPolicy(record, { permissions }, program, unskip);
  return (
    <>
      <RequisitionWorkspace heading={<RequisitionHeadingSkeleton />} actions={<PrintPending />}>
        <div aria-busy className="flex flex-col gap-4">
          <RequisitionHeaderSkeleton record={record} />
          <RequisitionCommentsSkeleton record={record} canComment={pending?.policy.comments} />
          <RequisitionTabsPending
            record={record}
            tab={search.tab}
            search={{ product: search.product, skipped: search.skipped }}
            showNonFullSupply={pending?.showNonFullSupply}
            editing={pending?.editing}
            supplyingStock={pending?.supplyingStock}
            unit={quantity.unit}
            canSwitch={quantity.canSwitch}
          />
        </div>
      </RequisitionWorkspace>
      {pending && <RequisitionPendingFooter policy={pending.policy} />}
    </>
  );
}
type PendingAccess = Pick<RequisitionData['access'], 'permissions'> &
  Partial<Pick<RequisitionData['access'], 'user' | 'roles'>>;
function approvalNodesFor(access: PendingAccess, programId: string) {
  if (!access.user || !access.roles) return [];
  return supervisoryNodesWithRight(access.user, access.roles, RIGHTS.requisitionApprove, programId);
}
function capabilityContext(
  record: RequisitionRecord,
  access: PendingAccess,
  program: Program | undefined,
  unskip: UnskipSetting = {},
) {
  const grants = access.permissions.grants
    .filter(
      (grant) => grant.facilityId === record.facility.id && grant.programId === record.program.id,
    )
    .map(({ right }) => right);
  return {
    ...record,
    program: program
      ? {
          ...program,
          name: program.name ?? undefined,
          showNonFullSupplyTab: program.showNonFullSupplyTab ?? undefined,
        }
      : record.program,
    grants,
    ...unskip,
    approvalNodes: approvalNodesFor(access, record.program.id),
    isSplit: !!record.extraData?.originalRequisition,
  };
}
function pendingPolicy(
  record: RequisitionRecord,
  access: PendingAccess,
  program: Program | undefined,
  unskip: UnskipSetting = {},
) {
  const policy = requisitionCapabilities({
    ...capabilityContext(record, access, program, unskip),
    currentNodeId: record.supervisoryNode,
  });
  const editing: PendingEditing = { ...policy, deviceAvailable: isSecureOrigin };
  return {
    policy,
    editing,
    showNonFullSupply: program ? !!program.showNonFullSupplyTab : true,
    supplyingStock:
      policy.approver && !!record.template.columnsMap.supplyingFacilityStockOnHand?.isDisplayed,
  };
}
function useCachedProgram(id: string | undefined) {
  return useQuery({ ...programLookupOptions(id ?? ''), enabled: false }).data;
}
function RequisitionPendingFooter({
  policy,
}: {
  policy: ReturnType<typeof requisitionCapabilities>;
}) {
  if (!policy.editable) return null;
  return <RequisitionFooter policy={policy} pending disabled onAction={() => {}} />;
}
const BACK_LABELS = {
  '/requisitions/initiate': 'requisitions.requisition.back-initiate',
  '/requisitions/approve': 'requisitions.requisition.back-approve',
  '/requisitions/view': 'requisitions.requisition.back',
} as const;

function DetailError(props: ErrorComponentProps) {
  useReloadForUser(
    useLoginData((state) => state.referenceDataUserId),
    requisitionDetailKey(Route.useParams().requisitionId),
  );
  const { t } = useTranslation();
  const router = useRouter();
  const target = requisitionReturnTarget(router.state.location.state, Route.useSearch());
  return (
    <RecordError
      {...props}
      width="wide"
      backLink={<Link {...target} />}
      labels={{
        back: t(BACK_LABELS[target.to]),
        title: t('requisitions.requisition.error-title'),
        description: t('requisitions.requisition.error-description'),
        notFoundTitle: t('requisitions.requisition.not-found-title'),
        notFoundDescription: t('requisitions.requisition.not-found-description'),
      }}
    />
  );
}
function SectionError(props: ErrorComponentProps) {
  const { t } = useTranslation();
  return (
    <ListError
      {...props}
      title={t('requisitions.requisition.section-error-title')}
      description={t('requisitions.requisition.section-error-description')}
    />
  );
}

type UnskipSetting = { unskipWhenApproving?: boolean; unskipSettingFailed?: boolean };
function unskipSetting({
  data,
  isError,
}: {
  data?: { unskipRequisition: boolean };
  isError: boolean;
}): UnskipSetting {
  return { unskipWhenApproving: data?.unskipRequisition, unskipSettingFailed: isError };
}
function useCachedUnskipSetting() {
  return unskipSetting(useQuery({ ...unskipSettingOptions(), enabled: false }));
}
