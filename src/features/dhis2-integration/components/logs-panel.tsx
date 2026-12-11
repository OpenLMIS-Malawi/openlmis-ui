import { useIsFetching, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import type { ParseKeys, TFunction } from 'i18next';
import {
  CheckCircleIcon,
  CircleAlertIcon,
  ClockIcon,
  DownloadIcon,
  FileJsonIcon,
  ListIcon,
  Loader2Icon,
  RefreshCwIcon,
} from 'lucide-react';
import { useDeferredValue, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { ListError } from '@/components/app-shell/list-error';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import {
  DataTableColumnHeader,
  DataTableEmpty,
  type DataTableFeatures,
  DataTableHeaderLabel,
} from '@/components/data-table/data-table';
import { SecondaryRowActions } from '@/components/display/card-actions';
import { DialogLoadError, DialogNotFound, SkeletonLine } from '@/components/display/dialog-parts';
import { CellText } from '@/components/display/table-cards';
import { formatTimestamp } from '@/components/form/date-value';
import {
  FormDialog,
  FormDialogBody,
  FormDialogCancel,
  FormDialogFooter,
  FormDialogHeader,
  FormDialogTitle,
} from '@/components/form-dialog/form-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { WorkspaceActionsPortal } from '@/components/workspace/workspace-tabs';
import { fetchRequest } from '@/features/dhis2-integration/api/api';
import {
  displayedActorsOptions,
  displayedPeriodsOptions,
  executionOptions,
  historyKey,
  historyOptions,
  queueKey,
  queueOptions,
  refreshLogs,
} from '@/features/dhis2-integration/api/queries';
import type { DialogProps } from '@/features/dhis2-integration/components/editor-dialog';
import { PagedTable, type PanelProps } from '@/features/dhis2-integration/components/paged-table';
import { dhis2ListParams } from '@/features/dhis2-integration/lib/search';
import type { Execution, QueueEntry } from '@/features/dhis2-integration/lib/types';
import { useCardLayout } from '@/hooks/use-card-view';
import { useDeploymentTimeZone } from '@/hooks/use-deployment-time-zone';
import { apiErrorText } from '@/lib/api-error';
import { downloadFile } from '@/lib/download-file';
import { isNotFound } from '@/lib/http';
import { requireOnline } from '@/lib/local-data';
import { useOnline } from '@/lib/online';
import { reportApiError } from '@/lib/report-error';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';
import { fullName } from '@/lib/text';
import type { Page } from '@/lib/types';

const executionColumn = createColumnHelper<DataTableFeatures, Execution>();

const QUEUE_COLUMNS = [
  'dhis2.logs.execution-time',
  'dhis2.period',
  'dhis2.logs.requested-by',
  'dhis2.record-description',
] as const;

const STATUS = {
  SUCCESS: { variant: 'success', icon: CheckCircleIcon, key: 'dhis2.logs.success' },
  ERROR: { variant: 'destructive', icon: CircleAlertIcon, key: 'dhis2.logs.error' },
  PENDING: { variant: 'warning', icon: ClockIcon, key: 'dhis2.logs.pending' },
  STARTED: { variant: 'warning', icon: Loader2Icon, key: 'dhis2.logs.started' },
} as const;

type HttpStatusKey = Extract<ParseKeys, `dhis2.logs.http-status.${number}`>;

type LogsProps = PanelProps & { canReadActors: boolean };
type ReferenceRow = { processingPeriodId?: string | null; userId?: string | null };
const uuid = z.uuid();

function displayIds(ids: (string | null | undefined)[]) {
  return [...new Set(ids.filter((id): id is string => uuid.safeParse(id).success))].sort();
}

function useLogReferences(rows: ReferenceRow[], canReadActors: boolean) {
  const { data: periods } = useQuery(
    displayedPeriodsOptions(displayIds(rows.map((row) => row.processingPeriodId))),
  );
  const { data: actors } = useQuery(
    displayedActorsOptions(canReadActors ? displayIds(rows.map((row) => row.userId)) : []),
  );
  const namesByPeriod = new Map(periods?.map((row) => [row.id, row.name]));
  const namesByActor = new Map(actors?.map((row) => [row.id, fullName(row)]));
  return {
    period: (id?: string | null) => (id ? (namesByPeriod.get(id) ?? id) : null),
    user: (id?: string | null) => (id ? namesByActor.get(id) : undefined),
  };
}

function historyActorId(row: Execution) {
  return row.manualExecution && row.userId !== row.id ? row.userId : null;
}

function actorLabel(t: TFunction, automatic: boolean, name?: string) {
  return automatic ? t('dhis2.logs.system') : name || t('dhis2.logs.manual-actor');
}

export function LogsPanel(props: LogsProps) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const online = useOnline();
  const fetchingQueue = useIsFetching({ queryKey: queueKey });
  const fetchingHistory = useIsFetching({ queryKey: historyKey });
  const { cards, measure } = useCardLayout<HTMLDivElement>();
  const [refresh, setRefresh] = useState(0);
  const queueHeading = useId();
  const historyHeading = useId();
  const refreshing = fetchingQueue + fetchingHistory > 0;
  const errorComponent: Parameters<typeof QueryBoundary>[0]['errorComponent'] = ({
    error,
    reset,
  }) => (
    <ListError
      error={error}
      reset={reset}
      title={t('dhis2.load-error')}
      description={t('error.check-connection')}
    />
  );

  return (
    <div className="flex flex-col gap-6" ref={measure}>
      <WorkspaceActionsPortal>
        <Button
          size="lg"
          variant="outline"
          disabled={!online || refreshing}
          onClick={() => {
            void refreshLogs(client);
            setRefresh((previous) => previous + 1);
          }}
        >
          <RefreshCwIcon data-icon="inline-start" />
          {t('dhis2.logs.refresh')}
        </Button>
      </WorkspaceActionsPortal>
      <section className="flex flex-col gap-2" aria-labelledby={queueHeading}>
        <h2 className="font-semibold" id={queueHeading}>
          {t('dhis2.logs.queue')}
        </h2>
        <QueryBoundary
          resetKey={refresh}
          errorComponent={errorComponent}
          pendingFallback={<QueueTable />}
        >
          <Queue canReadActors={props.canReadActors} />
        </QueryBoundary>
      </section>
      <section className="flex flex-col gap-2" aria-labelledby={historyHeading}>
        <h2 className="font-semibold" id={historyHeading}>
          {t('dhis2.logs.history')}
        </h2>
        <QueryBoundary
          resetKey={JSON.stringify([refresh, dhis2ListParams(props.search)])}
          errorComponent={errorComponent}
          pendingFallback={<HistoryTable {...props} cards={cards} />}
        >
          <History {...props} cards={cards} />
        </QueryBoundary>
      </section>
      {props.search.response && (
        <ResponseDialog
          key={props.search.response}
          target={props.search.response}
          finalFocus={props.finalFocus}
          onClose={props.onClose}
          canReadActors={props.canReadActors}
        />
      )}
    </div>
  );
}

function Queue({ canReadActors }: { canReadActors: boolean }) {
  const { data } = useSuspenseQuery(queueOptions());
  return <QueueTable rows={data} canReadActors={canReadActors} />;
}

const EMPTY_QUEUE: QueueEntry[] = [];

function QueueTable({
  rows,
  canReadActors = false,
}: {
  rows?: QueueEntry[];
  canReadActors?: boolean;
}) {
  const { t } = useTranslation();
  const references = useLogReferences(rows ?? EMPTY_QUEUE, canReadActors);
  if (rows?.length === 0)
    return <DataTableEmpty title={t('dhis2.logs.queue-empty')} icon={<ClockIcon />} />;
  return rows ? <QueueRows rows={rows} references={references} /> : <QueueFrame />;
}

function QueueFrame({ children }: { children?: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <Card>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              {QUEUE_COLUMNS.map((key) => (
                <TableHead key={key}>
                  <DataTableHeaderLabel>{t(key)}</DataTableHeaderLabel>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {children ?? (
              <TableRow>
                {QUEUE_COLUMNS.map((key) => (
                  <TableCell key={key}>
                    <div className="h-4 w-20">
                      <Skeleton fill />
                    </div>
                  </TableCell>
                ))}
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function QueueRows({
  rows,
  references,
}: {
  rows: QueueEntry[];
  references: ReturnType<typeof useLogReferences>;
}) {
  const { t, i18n } = useTranslation();
  const timeZone = useDeploymentTimeZone();
  const repeats = new Map<string, number>();
  return (
    <QueueFrame>
      {rows.map((entry) => {
        const key = JSON.stringify([
          entry.executionTime,
          entry.processingPeriodId,
          entry.userId,
          entry.description,
        ]);
        const occurrence = (repeats.get(key) ?? 0) + 1;
        repeats.set(key, occurrence);
        return (
          <TableRow key={`${key}:${occurrence}`}>
            <TableCell>
              {formatTimestamp(entry.executionTime, i18n.language, { time: true, timeZone })}
            </TableCell>
            <TableCell>
              <CellText overflow="wrap">{references.period(entry.processingPeriodId)}</CellText>
            </TableCell>
            <TableCell>{actorLabel(t, !entry.userId, references.user(entry.userId))}</TableCell>
            <TableCell>
              <CellText overflow="wrap">{entry.description}</CellText>
            </TableCell>
          </TableRow>
        );
      })}
    </QueueFrame>
  );
}

function History({ search, ...props }: LogsProps & { cards: boolean }) {
  const deferred = useDeferredValue(search);
  const { data } = useSuspenseQuery(historyOptions(dhis2ListParams(deferred)));
  const timeZone = useDeploymentTimeZone();
  return (
    <HistoryTable
      {...props}
      search={deferred}
      data={data}
      timeZone={timeZone}
      stale={search !== deferred}
    />
  );
}

const EMPTY_HISTORY: Execution[] = [];

function HistoryTable({
  cards,
  search,
  data,
  stale,
  timeZone = 'UTC',
  onOpen,
  onSearchChange,
  canReadActors,
}: LogsProps & {
  cards: boolean;
  data?: Page<Execution>;
  stale?: boolean;
  timeZone?: string;
}) {
  const { t, i18n } = useTranslation();
  const references = useLogReferences(
    (data?.content ?? EMPTY_HISTORY).map((row) => ({
      processingPeriodId: row.processingPeriodId,
      userId: historyActorId(row),
    })),
    canReadActors,
  );
  const date = (value?: string | null) =>
    formatTimestamp(value, i18n.language, { time: true, timeZone });
  const start = t('dhis2.logs.start');
  const end = t('dhis2.logs.end');
  const period = t('dhis2.period');
  const actor = t('dhis2.logs.executed-by');
  const description = t('dhis2.record-description');
  const result = t('dhis2.logs.result');
  const actions = t('data-table.actions');
  const columns = executionColumn.columns([
    executionColumn.accessor('startDate', {
      header: ({ column }) => <DataTableColumnHeader column={column} title={start} />,
      meta: { label: start },
      cell: ({ getValue }) => date(getValue()),
    }),
    executionColumn.accessor('endDate', {
      header: ({ column }) => <DataTableColumnHeader column={column} title={end} />,
      meta: { label: end },
      cell: ({ getValue }) => date(getValue()),
    }),
    executionColumn.accessor('processingPeriodId', {
      header: () => <DataTableHeaderLabel>{period}</DataTableHeaderLabel>,
      meta: { label: period },
      enableSorting: false,
      cell: ({ getValue }) => <CellText overflow="wrap">{references.period(getValue())}</CellText>,
    }),
    executionColumn.accessor('userId', {
      header: () => <DataTableHeaderLabel>{actor}</DataTableHeaderLabel>,
      meta: { label: actor },
      enableSorting: false,
      cell: ({ row }) =>
        actorLabel(t, !row.original.manualExecution, references.user(historyActorId(row.original))),
    }),
    executionColumn.accessor('description', {
      header: () => <DataTableHeaderLabel>{description}</DataTableHeaderLabel>,
      meta: { label: description },
      enableSorting: false,
      cell: ({ getValue }) => <CellText overflow="wrap">{getValue()}</CellText>,
    }),
    executionColumn.accessor('status', {
      header: () => <DataTableHeaderLabel>{result}</DataTableHeaderLabel>,
      meta: { label: result },
      enableSorting: false,
      cell: ({ getValue }) => {
        const status = getValue();
        const badge = STATUS[status];
        if (!badge) return status;
        const Icon = badge.icon;
        return (
          <Badge variant={badge.variant}>
            <Icon data-icon="inline-start" />
            {t(badge.key)}
          </Badge>
        );
      },
    }),
    executionColumn.display({
      id: 'actions',
      header: () => <DataTableHeaderLabel>{actions}</DataTableHeaderLabel>,
      meta: { label: actions, className: 'w-24' },
      cell: ({ row }) => <LogActions row={row.original} onOpen={onOpen} unavailable={stale} />,
    }),
  ]);
  return (
    <PagedTable
      tab="logs"
      title="status"
      actionCount={2}
      busy={!!search.response}
      cards={cards}
      columns={columns}
      search={search}
      data={data}
      stale={stale}
      onSearchChange={onSearchChange}
      empty={t('dhis2.logs.history-empty')}
      icon={<ListIcon />}
    />
  );
}

function LogActions({
  row,
  onOpen,
  unavailable,
}: {
  row: Execution;
  onOpen: PanelProps['onOpen'];
  unavailable?: boolean;
}) {
  const { t } = useTranslation();
  const [downloading, setDownloading] = useState(false);
  const active = useRef(false);
  const online = useOnline();
  async function download() {
    if (active.current) return;
    active.current = true;
    setDownloading(true);
    const scope = getSessionScope();
    try {
      requireOnline();
      const blob = await fetchRequest(row.id);
      assertSessionScope(scope);
      const base = (row.description ?? '')
        .replace(/[^\p{L}\p{N}._ -]+/gu, '_')
        .trim()
        .replace(/^[. _-]+|[. _-]+$/g, '')
        .slice(0, 100);
      downloadFile(blob, `${base || row.id}.json`);
    } catch (error) {
      reportApiError(error);
      const description = apiErrorText(error, 'dhis2.logs.download-error', t);
      if (description !== null) toast.error(t('dhis2.logs.download-error'), { description });
    } finally {
      active.current = false;
      setDownloading(false);
    }
  }

  return (
    <div className="flex justify-end gap-1">
      <SecondaryRowActions
        label={t('data-table.actions')}
        slots={1}
        actions={
          row.status === 'STARTED'
            ? []
            : [
                {
                  id: 'download',
                  label: t('dhis2.logs.download-request'),
                  icon: <DownloadIcon />,
                  disabled: downloading || !online || unavailable,
                  opensDialog: false,
                  onSelect: () => void download(),
                },
              ]
        }
      />
      <SecondaryRowActions
        label={t('data-table.actions')}
        slots={1}
        actions={
          row.response
            ? [
                {
                  id: 'response',
                  label: t('dhis2.logs.show-response'),
                  icon: <FileJsonIcon />,
                  disabled: unavailable,
                  onSelect: (button) => onOpen({ response: row.id }, button),
                },
              ]
            : []
        }
      />
    </div>
  );
}

function prettyResponse(body: string) {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

function ResponseDialog({
  target,
  onClose,
  finalFocus,
  canReadActors,
}: DialogProps & { canReadActors: boolean }) {
  const { t } = useTranslation();
  const result = useQuery(executionOptions(target));
  const title = t('dhis2.logs.response-title');

  return (
    <FormDialog open size="2xl" onOpenChange={(open) => !open && onClose()} finalFocus={finalFocus}>
      {isNotFound(result.error) ? (
        <DialogNotFound title={title} description={t('dhis2.not-found')} />
      ) : result.isError ? (
        <DialogLoadError
          title={title}
          errorTitle={t('dhis2.load-error')}
          error={result.error}
          onRetry={() => void result.refetch()}
        />
      ) : (
        <>
          <FormDialogHeader>
            <FormDialogTitle>{title}</FormDialogTitle>
          </FormDialogHeader>
          <FormDialogBody>
            {result.data ? (
              <ResponseBody row={result.data} canReadActors={canReadActors} />
            ) : (
              <SkeletonLine width="medium" />
            )}
          </FormDialogBody>
          <FormDialogFooter>
            <FormDialogCancel>{t('dialog.close')}</FormDialogCancel>
          </FormDialogFooter>
        </>
      )}
    </FormDialog>
  );
}

function ResponseBody({ row, canReadActors }: { row: Execution; canReadActors: boolean }) {
  const { t, i18n } = useTranslation();
  const zone = useDeploymentTimeZone();
  const actorId = historyActorId(row);
  const references = useLogReferences([{ userId: actorId }], canReadActors);
  const actor = actorLabel(t, !row.manualExecution, references.user(actorId));
  const start = formatTimestamp(row.startDate, i18n.language, { time: true, timeZone: zone });
  const response = row.response;
  const phraseKey = `dhis2.logs.http-status.${response?.statusCode}` as HttpStatusKey;
  const phrase = response && i18n.exists(phraseKey) ? t(phraseKey) : undefined;
  const status =
    response && phrase
      ? t('dhis2.logs.status-with-phrase', { code: response.statusCode, phrase })
      : response?.statusCode;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <dl className="grid gap-1 text-sm">
        {start && (
          <div className="flex flex-wrap gap-2">
            <dt className="text-muted-foreground">{t('dhis2.logs.start')}</dt>
            <dd>{start}</dd>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <dt className="text-muted-foreground">{t('dhis2.logs.executed-by')}</dt>
          <dd>{actor}</dd>
        </div>
        {response && (
          <div className="flex flex-wrap gap-2">
            <dt className="text-muted-foreground">{t('dhis2.logs.http-status')}</dt>
            <dd>{status}</dd>
          </div>
        )}
      </dl>
      {response?.body ? (
        <ScrollArea>
          <pre
            className="max-h-96 whitespace-pre-wrap wrap-anywhere rounded-lg bg-muted p-3 text-sm"
            dir="ltr"
          >
            {prettyResponse(response.body)}
          </pre>
        </ScrollArea>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t(response ? 'dhis2.logs.empty-body' : 'dhis2.logs.no-response')}
        </p>
      )}
    </div>
  );
}
