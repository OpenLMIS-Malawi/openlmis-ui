import {
  type QueryClient,
  useQuery,
  useQueryClient,
  useSuspenseQueries,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { createFileRoute, type ErrorComponentProps, Link, useRouter } from '@tanstack/react-router';
import { isAxiosError } from 'axios';
import type { ParseKeys } from 'i18next';
import { ClipboardListIcon } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ListError } from '@/components/app-shell/list-error';
import { LoadError } from '@/components/app-shell/load-error';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import { DataTableCard, DataTableEmpty } from '@/components/data-table/data-table';
import {
  FacilityProgramSelector,
  FacilityProgramSelectorSkeleton,
  SelectorSkeletonField,
} from '@/components/pickers/facility-program-selector/facility-program-selector';
import {
  getCachedFacilityProgramOptions,
  prefetchFacilityProgramOptions,
  useFacilityProgramOptions,
} from '@/components/pickers/facility-program-selector/use-facility-program-options';
import { Field } from '@/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Workspace,
  WorkspaceContent,
  WorkspaceDescription,
  WorkspaceHeader,
  WorkspaceHeading,
  WorkspaceIcon,
  WorkspaceTitle,
} from '@/components/workspace/workspace';
import { permissionsOptions } from '@/features/auth/api/queries';
import { ForbiddenError, isForbidden, requireRouteRights } from '@/features/auth/lib/access';
import { useLoginData } from '@/features/auth/store/login-data';
import {
  facilityOptions,
  homeFacilityOptions,
  processingPeriodOptions,
  userRecordOptions,
} from '@/features/reference-data/api/queries';
import {
  createRequisitionActionAttempt,
  initiateRequisition,
} from '@/features/requisitions/api/api';
import { periodsForInitiateOptions, requisitionOptions } from '@/features/requisitions/api/queries';
import {
  InitiatePeriodsSkeleton,
  InitiatePeriodsTable,
} from '@/features/requisitions/components/initiate-periods-table';
import { type InitiateRow, initiateRows } from '@/features/requisitions/lib/initiate';
import { initiateFailureMessage } from '@/features/requisitions/lib/initiate-failure';
import {
  type InitiateSearch,
  initiateSearchSchema,
} from '@/features/requisitions/lib/initiate-search';
import { allowsEmergency } from '@/features/requisitions/lib/malawi-initiate';
import { returnState } from '@/features/requisitions/lib/requisition-return';
import type { InitiateQuery } from '@/features/requisitions/lib/types';
import { useCardLayout } from '@/hooks/use-card-view';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { isSilentApiError } from '@/lib/api-error';
import {
  type CompleteSelection,
  type FacilityProgramSelection,
  isCompleteSelection,
  sameSelection,
  validSelection,
} from '@/lib/facility-program-selection';
import { queryKeys } from '@/lib/key-factory';
import { requireOnline } from '@/lib/local-data';
import { hasProgramGrant, type Permissions } from '@/lib/permissions';
import { randomId } from '@/lib/random-id';
import { reportApiError } from '@/lib/report-error';
import { RIGHTS } from '@/lib/rights';
import { assertSessionScope, getSessionScope, getSessionUserId } from '@/lib/session-scope';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

const ENTRY_RIGHTS = [
  RIGHTS.requisitionCreate,
  RIGHTS.requisitionDelete,
  RIGHTS.requisitionAuthorize,
];
const PICKER_RIGHTS = [RIGHTS.requisitionCreate, RIGHTS.requisitionAuthorize];
const pickerGrants = (permissions: Permissions) =>
  permissions.grants.filter((grant) => PICKER_RIGHTS.includes(grant.right));
const canSearch = (permissions: Permissions, selection: CompleteSelection) =>
  PICKER_RIGHTS.some((right) =>
    hasProgramGrant(permissions, right, selection.facilityId, selection.programId),
  );
const toQuery = (selection: CompleteSelection, emergency?: boolean): InitiateQuery => ({
  facilityId: selection.facilityId,
  programId: selection.programId,
  emergency: emergency ?? false,
});

function cachedEmergencyEligibility(queryClient: QueryClient, userId: string) {
  const homeId = queryClient.getQueryData(userRecordOptions(userId).queryKey)?.homeFacilityId;
  if (!homeId) return false;
  const home = queryClient.getQueryState(homeFacilityOptions(homeId).queryKey);
  return home?.status === 'success' && allowsEmergency(home.data?.type?.code);
}

async function prefetchEmergencyHome(queryClient: QueryClient, userId: string, scope: number) {
  const user = userRecordOptions(userId);
  await queryClient.prefetchQuery(user);
  if (scope !== getSessionScope()) return;
  const homeId = queryClient.getQueryData(user.queryKey)?.homeFacilityId;
  if (homeId) await queryClient.prefetchQuery({ ...homeFacilityOptions(homeId), retry: false });
}

export const Route = createFileRoute('/(protected)/_protected/requisitions/initiate')({
  staticData: { rights: ENTRY_RIGHTS },
  validateSearch: initiateSearchSchema,
  loaderDeps: ({ search: { mode, facilityId, programId, emergency } }) => ({
    search: { mode, facilityId, programId, emergency },
  }),
  loader: async ({ route, context: { queryClient }, deps: { search } }) => {
    const userId = useLoginData.getState().referenceDataUserId;
    const scope = getSessionScope();
    const permissions = await requireRouteRights(queryClient, route);
    if (!userId || scope !== getSessionScope()) return;
    prefetchFacilityProgramOptions(queryClient, userId);
    if (!isCompleteSelection(search) || !canSearch(permissions, search)) return;
    const options = getCachedFacilityProgramOptions(queryClient, userId, pickerGrants(permissions));
    const selection = options ? validSelection(search, options) : search;
    if (!selection) return;
    const { emergency } = search;
    const prefetch = () => {
      queryClient.prefetchQuery(periodsForInitiateOptions(toQuery(selection, emergency)));
      queryClient.prefetchQuery(facilityOptions(selection.facilityId));
    };
    if (!emergency || cachedEmergencyEligibility(queryClient, userId)) {
      prefetch();
      return;
    }
    void prefetchEmergencyHome(queryClient, userId, scope).then(() => {
      if (scope === getSessionScope() && cachedEmergencyEligibility(queryClient, userId))
        prefetch();
    });
  },
  pendingComponent: InitiatePending,
  component: InitiatePage,
});
function Header() {
  const { t } = useTranslation();
  return (
    <WorkspaceHeader>
      <WorkspaceHeading>
        <WorkspaceIcon>
          <ClipboardListIcon />
        </WorkspaceIcon>
        <WorkspaceTitle>{t('requisitions.initiate.title')}</WorkspaceTitle>
        <WorkspaceDescription>{t('requisitions.initiate.description')}</WorkspaceDescription>
      </WorkspaceHeading>
    </WorkspaceHeader>
  );
}
function PickerSkeleton() {
  const { t } = useTranslation();
  return (
    <FacilityProgramSelectorSkeleton>
      <SelectorSkeletonField label={t('requisitions.initiate.type')} required={false} />
    </FacilityProgramSelectorSkeleton>
  );
}
function InitiatePending() {
  const search = Route.useSearch();
  const { measure, cards } = useCardLayout<HTMLDivElement>();
  return (
    <Workspace>
      <Header />
      <WorkspaceContent>
        <div className="flex flex-col gap-4 @4xl/main:gap-6" ref={measure}>
          <PickerSkeleton />
          {isCompleteSelection(search) && <InitiatePeriodsSkeleton cards={cards} />}
        </div>
      </WorkspaceContent>
    </Workspace>
  );
}
function InitiatePage() {
  const userId = useLoginData((state) => state.referenceDataUserId);
  const { t } = useTranslation();
  return (
    <Workspace>
      <Header />
      <WorkspaceContent>
        <QueryBoundary
          resetKey={userId ?? ''}
          pendingFallback={<PickerSkeleton />}
          errorComponent={({ error, reset }) => (
            <ListError
              error={error}
              reset={reset}
              title={t('facility-program.load-error-title')}
              description={t('facility-program.load-error-description')}
            />
          )}
        >
          {userId && <InitiateBody key={userId} userId={userId} />}
        </QueryBoundary>
      </WorkspaceContent>
    </Workspace>
  );
}
type PeriodAccess = { kind: 'refused' | 'checking' } | { kind: 'error'; error: unknown };

type UnresolvedInitiations = Map<string, ReturnType<typeof createRequisitionActionAttempt>>;

function InitiateBody({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: permissions } = useSuspenseQuery(permissionsOptions(userId));
  const grants = useMemo(() => pickerGrants(permissions), [permissions]);
  const options = useFacilityProgramOptions(userId, grants);
  const { data: user } = useSuspenseQuery(userRecordOptions(userId));
  const homeId = user.homeFacilityId;
  const home = useQuery({ ...homeFacilityOptions(homeId ?? ''), enabled: !!homeId, retry: false });
  const emergencyEligible = home.isSuccess && allowsEmergency(home.data.type?.code);
  const checkEmergency = useCallback(
    () => getSessionUserId() === userId && cachedEmergencyEligibility(queryClient, userId),
    [queryClient, userId],
  );
  const applied = useMemo(
    () => ({ mode: search.mode, facilityId: search.facilityId, programId: search.programId }),
    [search.mode, search.facilityId, search.programId],
  );
  const valid = validSelection(applied, options);
  const [draft, setDraft] = useState<FacilityProgramSelection | null>(null);
  const [requestedEmergency, setEmergency] = useState(search.emergency ?? false);
  const [over, setOver] = useState(search);
  if (over !== search) {
    setOver(search);
    setEmergency(search.emergency ?? false);
    setDraft(null);
  }
  const emergency = emergencyEligible && requestedEmergency;
  const { measure, cards } = useCardLayout<HTMLDivElement>();
  const changedSelection = draft !== null && valid !== null && !sameSelection(draft, valid);
  const changed = changedSelection || emergency !== (search.emergency ?? false);
  const dirty = valid && (changedSelection || requestedEmergency !== (search.emergency ?? false));
  const appliedSelection = isCompleteSelection(applied) ? applied : null;
  const appliedQuery = appliedSelection ? toQuery(appliedSelection, search.emergency) : null;
  const appliedKey = appliedQuery ? JSON.stringify(appliedQuery) : null;
  const [unresolvedInitiations] = useState<UnresolvedInitiations>(() => new Map());
  const [access, setAccess] = useState<Record<string, PeriodAccess | undefined>>({});
  const currentAccess = appliedKey ? access[appliedKey] : undefined;
  const reloadPeriods = useCallback(
    async (selection: CompleteSelection, query: InitiateQuery) => {
      const key = JSON.stringify(query);
      const scope = getSessionScope();
      setAccess((previous) => ({ ...previous, [key]: { kind: 'checking' } }));
      try {
        requireOnline();
        const refreshed = await queryClient.fetchQuery({
          ...permissionsOptions(userId),
          staleTime: 0,
          retry: false,
        });
        assertSessionScope(scope);
        if (!canSearch(refreshed, selection)) throw new ForbiddenError(PICKER_RIGHTS);
        await queryClient.fetchQuery({ ...periodsForInitiateOptions(query), retry: false });
        assertSessionScope(scope);
        setAccess((previous) => ({ ...previous, [key]: undefined }));
      } catch (error) {
        if (scope === getSessionScope())
          setAccess((previous) => ({ ...previous, [key]: { kind: 'error', error } }));
      }
    },
    [queryClient, userId],
  );
  const refuse = useCallback(() => {
    if (appliedKey) setAccess((previous) => ({ ...previous, [appliedKey]: { kind: 'refused' } }));
  }, [appliedKey]);
  const renderPeriodsError = useCallback(
    ({ error, reset }: ErrorComponentProps) =>
      isForbidden(error) ? (
        <RefusedPeriods onRefused={refuse} />
      ) : (
        <PeriodsError error={error} reset={reset} />
      ),
    [refuse],
  );
  const onSearch = useCallback(
    (selection: CompleteSelection) => {
      const emergency = requestedEmergency && checkEmergency();
      const query = toQuery(selection, emergency);
      const key = JSON.stringify(query);
      if (access[key]?.kind === 'checking') return;
      if (access[key]) {
        void reloadPeriods(selection, query);
        if (key === appliedKey) return;
      } else if (sameSelection(selection, applied) && emergency === (search.emergency ?? false)) {
        void queryClient.invalidateQueries({ queryKey: periodsForInitiateOptions(query).queryKey });
      }
      void navigate({ search: { ...selection, emergency: emergency || undefined } });
    },
    [
      access,
      applied,
      appliedKey,
      checkEmergency,
      navigate,
      queryClient,
      reloadPeriods,
      requestedEmergency,
      search.emergency,
    ],
  );
  const hasChoices = options.myPrograms.length > 0 || options.supervisedPrograms.length > 0;
  const typeField = useMemo(
    () => (
      <Field data-tour={hasChoices ? TOUR_ANCHORS.requisitionType : undefined} spacing="tight">
        <span className="font-medium text-sm leading-snug" id="requisition-type-label">
          {t('requisitions.initiate.type')}
        </span>
        <RadioGroup
          aria-labelledby="requisition-type-label"
          variant="segmented"
          size="lg"
          value={emergency ? 'emergency' : 'regular'}
          onValueChange={(value) => setEmergency(value === 'emergency')}
        >
          <RadioGroupItem variant="segmented" value="regular">
            {t('requisitions.requisition.regular')}
          </RadioGroupItem>
          <RadioGroupItem variant="segmented" value="emergency" disabled={!emergencyEligible}>
            {t('requisitions.requisition.emergency')}
          </RadioGroupItem>
        </RadioGroup>
      </Field>
    ),
    [t, emergency, emergencyEligible, hasChoices],
  );
  let contents: ReactNode;
  if (dirty) {
    contents = <SearchNotice description="requisitions.initiate.search-changed" />;
  } else if (currentAccess?.kind === 'checking') {
    contents = <InitiatePeriodsSkeleton cards={cards} />;
  } else if (currentAccess?.kind === 'refused') {
    contents = <SearchNotice description="requisitions.initiate.reload-periods" />;
  } else if (currentAccess?.kind === 'error' && appliedQuery && appliedSelection) {
    contents = (
      <PeriodsError
        error={currentAccess.error}
        reset={() => void reloadPeriods(appliedSelection, appliedQuery)}
        revalidating
      />
    );
  } else if (valid && appliedQuery && canSearch(permissions, valid) && !changed) {
    contents = (
      <QueryBoundary
        resetKey={JSON.stringify(search)}
        pendingFallback={<InitiatePeriodsSkeleton cards={cards} />}
        errorComponent={renderPeriodsError}
      >
        <Periods
          key={JSON.stringify(search)}
          query={toQuery(valid, search.emergency)}
          search={search}
          cards={cards}
          checkEmergency={checkEmergency}
          onRefused={refuse}
          unresolvedInitiations={unresolvedInitiations}
          canCreate={hasProgramGrant(
            permissions,
            RIGHTS.requisitionCreate,
            valid.facilityId,
            valid.programId,
          )}
        />
      </QueryBoundary>
    );
  } else {
    contents = <SearchNotice description="requisitions.initiate.select-required" />;
  }
  return (
    <div className="flex flex-col gap-4 @4xl/main:gap-6" ref={measure}>
      <div data-tour={hasChoices ? TOUR_ANCHORS.requisitionsPicker : undefined}>
        <FacilityProgramSelector
          applied={applied}
          options={options}
          onDraftChange={setDraft}
          onSearch={onSearch}
        >
          {typeField}
        </FacilityProgramSelector>
      </div>
      {contents}
    </div>
  );
}

function SearchNotice({ description }: { description: ParseKeys }) {
  const { t } = useTranslation();
  return (
    <DataTableCard>
      <DataTableEmpty
        icon={<ClipboardListIcon />}
        title={t('requisitions.initiate.search-title')}
        description={t(description)}
      />
    </DataTableCard>
  );
}

function RefusedPeriods({ onRefused }: { onRefused: () => void }) {
  useEffect(onRefused, [onRefused]);
  return <SearchNotice description="requisitions.initiate.reload-periods" />;
}
function PeriodsError({
  error,
  reset,
  revalidating = false,
}: {
  error: unknown;
  reset: () => void;
  revalidating?: boolean;
}) {
  const { t } = useTranslation();
  const description = initiateFailureMessage(error, t, false);
  if (description === null) return null;
  const ErrorView = revalidating ? LoadError : ListError;
  return (
    <ErrorView
      error={error}
      reset={reset}
      title={t(
        isAxiosError(error) &&
          error.response?.data?.messageKey === 'requisition.error.facilityDoesNotSupportProgram'
          ? 'requisitions.initiate.error.not-supported'
          : 'requisitions.initiate.load-failed',
      )}
      description={description}
    />
  );
}
function Periods({
  query,
  search,
  cards,
  canCreate,
  checkEmergency,
  onRefused,
  unresolvedInitiations,
}: {
  query: InitiateQuery;
  search: InitiateSearch;
  cards: boolean;
  canCreate: boolean;
  checkEmergency: () => boolean;
  onRefused: () => void;
  unresolvedInitiations: UnresolvedInitiations;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [periods, facility] = useSuspenseQueries({
    queries: [periodsForInitiateOptions(query), facilityOptions(query.facilityId)],
  });
  const supportStartDate = facility.data.supportedPrograms?.find(
    (program) => program.id === query.programId,
  )?.supportStartDate;
  const { periods: availablePeriods, serverTime } = periods.data;
  const rows = useMemo(
    () => initiateRows(availablePeriods, query.emergency, canCreate, serverTime, supportStartDate),
    [availablePeriods, query.emergency, canCreate, serverTime, supportStartDate],
  );
  const initiationKey = JSON.stringify(query);
  const [attempt] = useState(
    () => unresolvedInitiations.get(initiationKey) ?? createRequisitionActionAttempt(),
  );
  const posting = useRef(false);
  const openingState = useMemo(
    () => returnState({ to: '/requisitions/initiate', search }),
    [search],
  );
  const refresh = async () => {
    await queryClient.fetchQuery({ ...periodsForInitiateOptions(query), retry: false });
    assertSessionScope(attempt.sessionScope);
    unresolvedInitiations.delete(initiationKey);
    attempt.key = randomId();
  };
  const mutation = useSessionMutation({
    retry: false,
    mutationFn: async (_row: InitiateRow) => {
      requireOnline();
      if (unresolvedInitiations.has(initiationKey)) {
        await refresh();
        return null;
      }
      return initiateRequisition(query, attempt);
    },
    onSuccess: async (record, row) => {
      if (!record) {
        toast.info(t('requisitions.initiate.refreshed'), {
          description: t('requisitions.initiate.refreshed-description'),
        });
        return;
      }
      void queryClient.invalidateQueries({
        queryKey: queryKeys.requisitions.all,
        refetchType: 'none',
      });
      assertSessionScope(attempt.sessionScope);
      await router.navigate({
        to: '/requisitions/view/$requisitionId',
        params: { requisitionId: record.id },
        state: openingState,
      });
      if (!mutation.isCurrent()) return;
      const detailOptions = requisitionOptions(record.id);
      const periodOptions = periodsForInitiateOptions(query);
      let periodId: string;
      try {
        const created =
          queryClient.getQueryData(detailOptions.queryKey) ??
          (await queryClient.ensureQueryData(detailOptions));
        if (!mutation.isCurrent()) return;
        periodId = created.processingPeriod.id;
      } catch {
        if (!mutation.isCurrent()) return;
        void queryClient.invalidateQueries({ queryKey: periodOptions.queryKey });
        return;
      }
      if (periodId === row.id) return;
      void queryClient.prefetchQuery(periodOptions);
      const actual = await queryClient
        .ensureQueryData(processingPeriodOptions(periodId))
        .catch(() => undefined);
      if (!mutation.isCurrent()) return;
      toast.error(t('requisitions.initiate.period-mismatch-title'), {
        description: t('requisitions.initiate.period-mismatch', {
          period: actual?.name ?? periodId,
        }),
      });
    },
    onError: async (error) => {
      if (isSilentApiError(error)) return;
      reportApiError(error);
      if (unresolvedInitiations.has(initiationKey)) {
        toast.error(t('requisitions.initiate.load-failed'), {
          description: t('error.description'),
        });
        return;
      }
      if (isForbidden(error)) {
        onRefused();
        return;
      }
      const status = isAxiosError(error) ? error.response?.status : undefined;
      if (!status || status === 409 || status >= 500) {
        unresolvedInitiations.set(initiationKey, attempt);
        try {
          await refresh();
        } catch {}
      } else {
        attempt.key = randomId();
      }
      assertSessionScope(attempt.sessionScope);
      const description = initiateFailureMessage(error, t);
      if (description !== null)
        toast.error(t('requisitions.initiate.initiate-failed'), { description });
    },
    onSettled: () => {
      posting.current = false;
    },
  });
  const { mutate } = mutation;
  const onStart = useCallback(
    (row: InitiateRow) => {
      if (posting.current || isForbidden(periods.error) || (query.emergency && !checkEmergency()))
        return;
      try {
        requireOnline();
      } catch {
        toast.info(t('offline.title'), {
          description: t('requisitions.initiate.offline-description'),
        });
        return;
      }
      posting.current = true;
      mutate(row);
    },
    [checkEmergency, mutate, periods.error, query.emergency, t],
  );
  const openLink = useCallback(
    (id: string) => (
      <Link
        to="/requisitions/view/$requisitionId"
        params={{ requisitionId: id }}
        state={openingState}
      />
    ),
    [openingState],
  );
  if (isForbidden(periods.error)) return <RefusedPeriods onRefused={onRefused} />;
  return (
    <InitiatePeriodsTable
      rows={rows}
      serverDateUnavailable={
        !query.emergency &&
        serverTime === undefined &&
        availablePeriods.some((period) => !supportStartDate || period.startDate >= supportStartDate)
      }
      cards={cards}
      onStart={onStart}
      openLink={openLink}
      disabled={mutation.isPending}
      pending={mutation.isPending ? mutation.variables?.id : undefined}
    />
  );
}
