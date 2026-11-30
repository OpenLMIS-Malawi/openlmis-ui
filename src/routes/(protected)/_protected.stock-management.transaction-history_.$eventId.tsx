import { useQuery } from '@tanstack/react-query';
import { createFileRoute, type ErrorComponentProps, Link } from '@tanstack/react-router';
import { ClipboardListIcon, PrinterIcon, Undo2Icon } from 'lucide-react';
import { useDeferredValue, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ListError } from '@/components/app-shell/list-error';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import { DataTableToolbar } from '@/components/data-table/data-table';
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options';
import { QuantityUnitToggle } from '@/components/display/quantity-unit-toggle';
import { ActionTooltip } from '@/components/shared/action-tooltip';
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
import { rightsOptions } from '@/features/auth/api/queries';
import { ForbiddenError, requireRouteRights } from '@/features/auth/lib/access';
import { RIGHTS } from '@/features/auth/lib/rights';
import { useLoginData } from '@/features/auth/store/login-data';
import { deploymentTimeZoneOptions } from '@/features/reference-data/api/queries';
import { fetchStockEventReport } from '@/features/stock-events/api/api';
import { stockEventLinesOptions, stockEventOptions } from '@/features/stock-events/api/queries';
import { EventHeader, EventHeaderSkeleton } from '@/features/stock-events/components/event-header';
import {
  EventLines,
  EventLinesSkeleton,
  STOCK_EVENT_HIDEABLE_COLUMNS,
} from '@/features/stock-events/components/event-lines';
import { StockEventError } from '@/features/stock-events/components/stock-event-error';
import { canReverseEvent } from '@/features/stock-events/lib/event-access';
import { transactionHistorySearchSchema } from '@/features/stock-events/lib/search';
import type { StockEventSummary } from '@/features/stock-events/lib/types';
import { useCardView } from '@/hooks/use-card-view';
import { usePrintReport } from '@/hooks/use-print-report';
import { useQuantityUnit } from '@/hooks/use-quantity-unit';
import { useReloadForUser } from '@/hooks/use-reload-for-user';
import { useSearchNavigation } from '@/hooks/use-search-navigation';
import { openReport } from '@/lib/open-report';
import { hasProgramGrant } from '@/lib/permissions';
import type { QuantityUnit } from '@/lib/quantity';
import { withShownReversals } from '@/lib/stock-labels';
import type { DetailPagingSearch } from '@/lib/table-search';
import { detailPagingSchema, detailTableSearch, toPaginationState } from '@/lib/table-search';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

const RIGHT = RIGHTS.stockCardsView;
let shownEventId: string | undefined;
const stockEventSearchSchema = transactionHistorySearchSchema.extend(detailPagingSchema.shape);
const NO_DIALOGS = {};

type ShownReversals = { reversing: boolean; reversedBy: boolean };
const NO_REVERSALS: ShownReversals = { reversing: false, reversedBy: false };

function useEventLayout(reversals: ShownReversals = NO_REVERSALS) {
  const columns = useMemo(
    () => withShownReversals(STOCK_EVENT_HIDEABLE_COLUMNS, reversals),
    [reversals],
  );
  return useCardView(columns, 'stock-event.column-visibility');
}

export const Route = createFileRoute(
  '/(protected)/_protected/stock-management/transaction-history_/$eventId',
)({
  validateSearch: stockEventSearchSchema,
  staticData: {
    rights: [RIGHT],
    crumbKey: 'transaction-history.details-crumb',
    crumbParentSearch: (search) => transactionHistorySearchSchema.parse(search),
  },
  preload: false,
  loaderDeps: ({ search }) => ({ detailPage: search.detailPage, detailSize: search.detailSize }),
  loader: async ({ route, context: { queryClient }, params, cause, deps }) => {
    const userId = useLoginData.getState().referenceDataUserId;
    const options = stockEventOptions(params.eventId);
    const state = queryClient.getQueryState(options.queryKey);
    const sameEvent = cause === 'stay' && shownEventId === params.eventId;
    shownEventId = undefined;
    const userChanged = () => !userId || useLoginData.getState().referenceDataUserId !== userId;
    const [permissions, event] =
      (await Promise.all([
        requireRouteRights(queryClient, route),
        sameEvent && !state?.error && !state?.isInvalidated
          ? queryClient.ensureQueryData(options)
          : queryClient.fetchQuery({ ...options, staleTime: 0 }),
        queryClient.ensureQueryData(deploymentTimeZoneOptions()),
      ]).catch((error: unknown) => {
        if (userChanged()) return undefined;
        throw error;
      })) ?? [];
    if (!userId || userChanged() || !permissions || !event) return;
    if (!hasProgramGrant(permissions, RIGHT, event.facilityId, event.programId)) {
      throw new ForbiddenError(RIGHT);
    }
    const { pageIndex, pageSize } = toPaginationState(detailTableSearch(deps));
    queryClient.prefetchQuery(
      stockEventLinesOptions(event.id, { page: pageIndex, size: pageSize }),
    );
    shownEventId = event.id;
    return {
      event,
      userId,
      canReverse: canReverseEvent(permissions, event, RIGHTS.stockEventsCancel),
    };
  },
  component: StockEventPage,
  pendingComponent: StockEventPending,
  errorComponent: EventError,
});

function StockEventPage() {
  const { t } = useTranslation();
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const { updateSearch } = useSearchNavigation<typeof search>(NO_DIALOGS);
  const { unit, setUnit, canSwitch } = useQuantityUnit();
  const { measure, columnView, cards, layout } = useEventLayout(useShownReversals(search));
  const userId = useReloadForUser(
    data?.userId,
    stockEventOptions(Route.useParams().eventId).queryKey,
  );
  if (!data || data.userId !== userId) return null;
  return (
    <Workspace>
      <WorkspaceHeader>
        <WorkspaceHeading>
          <WorkspaceIcon>
            <ClipboardListIcon />
          </WorkspaceIcon>
          <WorkspaceTitle>{t('stock-event.title')}</WorkspaceTitle>
          <WorkspaceDescription>{t('stock-event.description')}</WorkspaceDescription>
        </WorkspaceHeading>
        <WorkspaceActions>
          <StockEventActions
            canReverse={data.canReverse}
            event={data.event}
            userId={data.userId}
            unit={unit}
            search={search}
          />
        </WorkspaceActions>
      </WorkspaceHeader>
      <WorkspaceContent>
        <div className="flex flex-col gap-4" ref={measure}>
          <div data-tour={TOUR_ANCHORS.transactionDetailsSummary}>
            <EventHeader event={data.event} />
          </div>
          <DataTableToolbar align="end">
            {canSwitch && (
              <div
                className="flex-1 @2xl/main:flex-none"
                data-tour={TOUR_ANCHORS.transactionDetailsUnit}
              >
                <QuantityUnitToggle unit={unit} onUnitChange={setUnit} />
              </div>
            )}
            <StockEventColumns layout={layout} columnView={columnView} canSwitch={canSwitch} />
          </DataTableToolbar>
          <div data-tour={TOUR_ANCHORS.transactionDetailsLines}>
            <QueryBoundary
              resetKey={`${data.event.id}:${search.detailPage}:${search.detailSize}`}
              errorComponent={EventLinesError}
              pendingFallback={
                <EventLinesSkeleton
                  cards={cards}
                  search={search}
                  columnVisibility={columnView.visibility}
                />
              }
            >
              <EventLines
                cards={cards}
                eventId={data.event.id}
                search={search}
                onSearchChange={updateSearch}
                unit={unit}
                columnVisibility={columnView.visibility}
              />
            </QueryBoundary>
          </div>
        </div>
      </WorkspaceContent>
    </Workspace>
  );
}

function useShownReversals(search: DetailPagingSearch) {
  const { pageIndex, pageSize } = toPaginationState(detailTableSearch(useDeferredValue(search)));
  const { data } = useQuery({
    ...stockEventLinesOptions(Route.useParams().eventId, { page: pageIndex, size: pageSize }),
    enabled: false,
  });
  const reversing = Boolean(data?.content.some((line) => line.reversedEventId));
  const reversedBy = Boolean(data?.content.some((line) => line.cancellationEventId));
  return useMemo(() => ({ reversing, reversedBy }), [reversing, reversedBy]);
}

function StockEventColumns({
  layout,
  columnView,
  canSwitch,
}: {
  layout: 'cards' | 'table';
  columnView: ReturnType<typeof useCardView>['columnView'];
  canSwitch: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={canSwitch ? 'shrink-0' : 'flex-1 @2xl/main:flex-none'}>
      <DataTableViewOptions
        size="lg"
        layout={layout}
        columns={STOCK_EVENT_HIDEABLE_COLUMNS.map(({ id, labelKey }) => ({
          id,
          label: t(labelKey),
        }))}
        onReset={columnView.onReset}
        onVisibilityChange={columnView.onVisibilityChange}
        visibility={columnView.visibility}
      />
    </div>
  );
}

function StockEventActions({
  canReverse,
  event,
  userId,
  unit,
  search,
}: {
  canReverse: boolean;
  event: StockEventSummary;
  userId: string;
  unit: QuantityUnit;
  search: { detailPage?: number; detailSize?: number };
}) {
  const { t } = useTranslation();
  const { pageIndex, pageSize } = toPaginationState(detailTableSearch(search));
  const lines = useQuery({
    ...stockEventLinesOptions(event.id, { page: pageIndex, size: pageSize }),
    enabled: false,
  });
  const print = usePrintReport({
    userId,
    right: RIGHT,
    facilityId: event.facilityId,
    programId: event.programId,
    request: (lang) => fetchStockEventReport(event.id, { showInDoses: unit === 'DOSES', lang }),
    onReport: () => openReport(`stock_event_${event.id}.pdf`, t('stock-event.print-loading')),
    successTitle: t('stock-event.printed-title'),
    successDescription: t('stock-event.printed'),
    errorTitle: t('stock-event.print-error-title'),
    errorDescription: t('error.description'),
    refusedDescription: t('stock-event.print-refused'),
  });
  const noLines = !lines.data?.totalElements || !!lines.error;
  const printDisabled = print.offline || print.isPending || noLines;
  return (
    <>
      {canReverse && (
        <Button
          data-tour={noLines ? undefined : TOUR_ANCHORS.transactionDetailsReverse}
          size="lg"
          disabled={noLines}
          nativeButton={false}
          render={
            <Link
              to="/stock-management/transaction-history/$eventId/reverse"
              params={{ eventId: event.id }}
              search={search}
            />
          }
        >
          <Undo2Icon data-icon="inline-start" />
          {t('stock-event-reverse.reverse')}
        </Button>
      )}
      <ActionTooltip reason={print.disabledReason}>
        <Button
          data-tour={printDisabled ? undefined : TOUR_ANCHORS.transactionDetailsPrint}
          size="lg"
          disabled={printDisabled}
          onClick={print.print}
          focusableWhenDisabled={print.offline}
          aria-description={print.disabledReason}
        >
          {print.isPending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <PrinterIcon data-icon="inline-start" />
          )}
          {t('stock-event.print')}
        </Button>
      </ActionTooltip>
    </>
  );
}

function StockEventPending() {
  const { t } = useTranslation();
  const userId = useLoginData((state) => state.referenceDataUserId);
  const rights = useQuery({ ...rightsOptions(userId ?? ''), enabled: false }).data;
  const { canSwitch } = useQuantityUnit();
  useReloadForUser(userId, stockEventOptions(Route.useParams().eventId).queryKey);
  const search = Route.useSearch();
  const { measure, columnView, cards } = useEventLayout();
  return (
    <Workspace>
      <WorkspaceHeader>
        <WorkspaceHeading>
          <WorkspaceIcon>
            <ClipboardListIcon />
          </WorkspaceIcon>
          <WorkspaceTitle>{t('stock-event.title')}</WorkspaceTitle>
          <WorkspaceDescription>{t('stock-event.description')}</WorkspaceDescription>
        </WorkspaceHeading>
        <WorkspaceActions>
          {rights?.has(RIGHTS.stockEventsCancel) && (
            <div className="h-9 w-24">
              <Skeleton fill />
            </div>
          )}
          <div className="h-9 w-24">
            <Skeleton fill />
          </div>
        </WorkspaceActions>
      </WorkspaceHeader>
      <WorkspaceContent>
        <div aria-busy className="flex flex-col gap-4" ref={measure}>
          <EventHeaderSkeleton />
          <div className="flex justify-end gap-2">
            {canSwitch && (
              <div className="h-9 flex-1 @2xl/main:w-36 @2xl/main:flex-none">
                <Skeleton fill />
              </div>
            )}
            <div
              className={
                canSwitch ? 'h-9 w-20 shrink-0' : 'h-9 flex-1 @2xl/main:w-20 @2xl/main:flex-none'
              }
            >
              <Skeleton fill />
            </div>
          </div>
          <EventLinesSkeleton
            cards={cards}
            search={search}
            columnVisibility={columnView.visibility}
          />
        </div>
      </WorkspaceContent>
    </Workspace>
  );
}

function EventError(props: ErrorComponentProps) {
  useReloadForUser(
    useLoginData((state) => state.referenceDataUserId),
    stockEventOptions(Route.useParams().eventId).queryKey,
  );
  return <StockEventError {...props} search={Route.useSearch()} />;
}

function EventLinesError(props: ErrorComponentProps) {
  const { t } = useTranslation();
  return (
    <ListError
      {...props}
      title={t('stock-event.lines-error-title')}
      description={t('stock-event.lines-error-description')}
    />
  );
}
