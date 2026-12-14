import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { type ColumnDef, createColumnHelper } from '@tanstack/react-table';
import type { TFunction } from 'i18next';
import {
  CalendarClockIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  SettingsIcon,
  Trash2Icon,
} from 'lucide-react';
import { type ReactNode, useDeferredValue } from 'react';
import { useTranslation } from 'react-i18next';
import { ListError } from '@/components/app-shell/list-error';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import {
  DataTableColumnHeader,
  type DataTableFeatures,
  DataTableHeaderLabel,
  DataTableToolbar,
} from '@/components/data-table/data-table';
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options';
import { RowActions } from '@/components/display/card-actions';
import { CellText } from '@/components/display/table-cards';
import { Button } from '@/components/ui/button';
import { configurationsOptions, schedulesOptions } from '@/features/dhis2-integration/api/queries';
import { ConfigurationDialog } from '@/features/dhis2-integration/components/configuration-dialog';
import { DeleteIntegrationDialog } from '@/features/dhis2-integration/components/delete-dialog';
import { PagedTable, type PanelProps } from '@/features/dhis2-integration/components/paged-table';
import { RunDialog } from '@/features/dhis2-integration/components/run-dialog';
import { ScheduleDialog } from '@/features/dhis2-integration/components/schedule-dialog';
import {
  DHIS2_SORT,
  dhis2ListParams,
  type ManagementTab,
} from '@/features/dhis2-integration/lib/search';
import type { Configuration, Schedule } from '@/features/dhis2-integration/lib/types';
import { programsOptions } from '@/features/reference-data/api/queries';
import { programName } from '@/features/reference-data/lib/programs';
import { useCardLayout } from '@/hooks/use-card-view';
import { parseSchedule } from '@/lib/cron-schedule';
import { useOnline } from '@/lib/online';
import { searchSort } from '@/lib/table-search';

const configurationColumn = createColumnHelper<DataTableFeatures, Configuration>();
const scheduleColumn = createColumnHelper<DataTableFeatures, Schedule>();

export function authLabel(t: TFunction, auth: Configuration['authenticationDetails']) {
  switch (auth?.type) {
    case 'BASIC':
      return t('dhis2.configuration.auth-basic');
    case 'BEARER':
      return t('dhis2.configuration.auth-bearer');
    default:
      return t('dhis2.configuration.auth-none');
  }
}

function scheduleLabel(cron: string, t: TFunction, language: string) {
  const schedule = parseSchedule(cron);
  const [hours, minutes] = schedule.time.split(':').map(Number);
  switch (schedule.frequency) {
    case 'custom':
      return cron;
    case 'daily':
    case 'weekly':
    case 'monthly': {
      const time = new Intl.DateTimeFormat(language, {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(2024, 0, 7, hours, minutes)));
      const weekday = new Intl.DateTimeFormat(language, {
        weekday: 'long',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(2024, 0, 7 + Number(schedule.weekday))));
      switch (schedule.frequency) {
        case 'daily':
          return t('dhis2.schedule.daily', { time });
        case 'weekly':
          return t('dhis2.schedule.weekly', { time, weekday });
        case 'monthly':
          return t('dhis2.schedule.monthly', { time, day: Number(schedule.dayOfMonth) });
      }
    }
  }
}

const header = (label: string) => ({
  header: () => <DataTableHeaderLabel>{label}</DataTableHeaderLabel>,
  meta: { label },
  enableSorting: false,
});

type Props = PanelProps & { tab: ManagementTab; dialogKey: string; onLogs: () => void };
type RecordsProps = PanelProps & { cards: boolean; busy: boolean };
type ColumnProps<Row extends { id: string }> = {
  actions: (row: Row) => ReactNode;
};

export function ManagementPanel({ tab, dialogKey, onLogs, ...props }: Props) {
  const { t } = useTranslation();
  const online = useOnline();
  const { cards, measure } = useCardLayout<HTMLDivElement>();
  const { search, onOpen, onSearchChange } = props;
  const { edit, delete: removing, run } = search;
  const isConfiguration = tab === 'configuration';
  const columns = isConfiguration
    ? [
        { id: 'name', label: t('dhis2.name') },
        { id: 'targetUrl', label: t('dhis2.configuration.target-url') },
      ]
    : [
        { id: 'cronExpression', label: t('dhis2.schedule.column') },
        { id: 'description', label: t('dhis2.record-description') },
      ];
  const add = t(isConfiguration ? 'dhis2.configuration.add' : 'dhis2.schedule.add');
  const dialog = { onClose: props.onClose, finalFocus: props.finalFocus };
  const makeActions = (row: { id: string }) => {
    const action = (id: 'edit' | 'run' | 'delete') => (button: HTMLButtonElement) =>
      onOpen({ [id]: row.id }, button);
    const edit = {
      id: 'edit',
      label: t('dhis2.edit'),
      icon: <PencilIcon />,
      onSelect: action('edit'),
    };
    const remove = {
      id: 'delete',
      label: t('dhis2.delete'),
      icon: <Trash2Icon />,
      destructive: true,
      onSelect: action('delete'),
    };
    const run = {
      id: 'run',
      label: t('dhis2.run.title'),
      icon: <PlayIcon />,
      onSelect: action('run'),
    };
    return (
      <RowActions
        label={t('data-table.actions')}
        actions={isConfiguration ? [edit, remove] : [edit, run, remove]}
        variant={isConfiguration ? 'icons' : 'menu'}
        disabled={!online}
      />
    );
  };
  const busy = !!(edit || removing || run);
  const common = { ...props, cards, busy };
  return (
    <>
      <div className="flex flex-col gap-4" ref={measure}>
        <DataTableToolbar align="end">
          {cards && (
            <div>
              <DataTableViewOptions
                size="lg"
                layout="cards"
                sort={{ ...searchSort(search, DHIS2_SORT[tab], onSearchChange), columns }}
              />
            </div>
          )}
          <div>
            <Button
              size="lg"
              disabled={!online}
              onClick={(event) => onOpen({ edit: 'new' }, event.currentTarget)}
            >
              <PlusIcon data-icon="inline-start" />
              {add}
            </Button>
          </div>
        </DataTableToolbar>
        <QueryBoundary
          resetKey={JSON.stringify(dhis2ListParams(search))}
          pendingFallback={
            isConfiguration ? (
              <ConfigurationTable {...common} actions={makeActions} />
            ) : (
              <ScheduleTable {...common} actions={makeActions} />
            )
          }
          errorComponent={({ error, reset }) => (
            <ListError
              error={error}
              reset={reset}
              title={t('dhis2.load-error')}
              description={t('error.check-connection')}
            />
          )}
        >
          {isConfiguration ? (
            <Configurations {...common} actions={makeActions} />
          ) : (
            <Schedules {...common} actions={makeActions} />
          )}
        </QueryBoundary>
      </div>
      {edit &&
        (isConfiguration ? (
          <ConfigurationDialog key={dialogKey} target={edit} {...dialog} />
        ) : (
          <ScheduleDialog key={dialogKey} target={edit} {...dialog} />
        ))}
      {removing && (
        <DeleteIntegrationDialog key={dialogKey} target={removing} tab={tab} {...dialog} />
      )}
      {run && <RunDialog key={dialogKey} target={run} onLogs={onLogs} {...dialog} />}
    </>
  );
}

function getConfigurationColumns(t: TFunction, actions: ColumnProps<Configuration>['actions']) {
  const name = t('dhis2.name');
  const url = t('dhis2.configuration.target-url');
  return configurationColumn.columns([
    configurationColumn.accessor('name', {
      header: ({ column }) => <DataTableColumnHeader column={column} title={name} />,
      meta: { label: name, className: 'w-1/4' },
    }),
    configurationColumn.accessor('targetUrl', {
      header: ({ column }) => <DataTableColumnHeader column={column} title={url} />,
      meta: { label: url },
      cell: ({ getValue }) => (
        <CellText overflow="wrap" dir="ltr">
          {getValue()}
        </CellText>
      ),
    }),
    configurationColumn.accessor('authenticationDetails', {
      ...header(t('dhis2.configuration.auth')),
      cell: ({ getValue }) => authLabel(t, getValue()),
    }),
    configurationColumn.display({
      id: 'actions',
      ...header(t('data-table.actions')),
      meta: { label: t('data-table.actions'), className: 'w-24' },
      cell: ({ row }) => actions(row.original),
    }),
  ]);
}

function getScheduleColumns(
  t: TFunction,
  language: string,
  actions: ColumnProps<Schedule>['actions'],
  programs: Map<string, string>,
): ColumnDef<DataTableFeatures, Schedule>[] {
  const schedule = t('dhis2.schedule.column');
  const description = t('dhis2.record-description');
  return scheduleColumn.columns([
    scheduleColumn.accessor('programId', {
      ...header(t('programs.name')),
      cell: ({ getValue }) => {
        const id = getValue();
        return id ? (programs.get(id) ?? id) : null;
      },
    }),
    scheduleColumn.accessor('cronExpression', {
      header: ({ column }) => <DataTableColumnHeader column={column} title={schedule} />,
      meta: { label: schedule, className: 'w-1/4' },
      cell: ({ getValue }) => (
        <CellText overflow="wrap">{scheduleLabel(getValue(), t, language)}</CellText>
      ),
    }),
    scheduleColumn.accessor('configuration', {
      ...header(t('dhis2.tab.configuration')),
      cell: ({ getValue }) => getValue().name,
    }),
    scheduleColumn.accessor('description', {
      header: ({ column }) => <DataTableColumnHeader column={column} title={description} />,
      meta: { label: description },
      cell: ({ getValue }) => <CellText overflow="wrap">{getValue()}</CellText>,
    }),
    scheduleColumn.display({
      id: 'actions',
      ...header(t('data-table.actions')),
      meta: { label: t('data-table.actions'), className: 'w-24' },
      cell: ({ row }) => actions(row.original),
    }),
  ]);
}

type RowsProps<T extends { id: string }> = RecordsProps & ColumnProps<T> & { stale?: boolean };

function ConfigurationTable({
  actions,
  busy,
  ...props
}: RowsProps<Configuration> & { data?: import('@/lib/types').Page<Configuration> }) {
  const { t } = useTranslation();
  return (
    <PagedTable
      {...props}
      busy={busy}
      tab="configuration"
      title="name"
      actionCount={2}
      columns={getConfigurationColumns(t, actions)}
      empty={t('dhis2.configuration.empty')}
      icon={<SettingsIcon />}
    />
  );
}

function ScheduleTable({
  actions,
  programs = new Map(),
  ...props
}: RowsProps<Schedule> & {
  data?: import('@/lib/types').Page<Schedule>;
  programs?: Map<string, string>;
}) {
  const { t, i18n } = useTranslation();
  return (
    <PagedTable
      {...props}
      tab="schedule"
      title="cronExpression"
      actionCount={3}
      columns={getScheduleColumns(t, i18n.language, actions, programs)}
      empty={t('dhis2.schedule.empty')}
      icon={<CalendarClockIcon />}
    />
  );
}

function Configurations({ search, ...props }: RowsProps<Configuration>) {
  const deferred = useDeferredValue(search);
  const { data } = useSuspenseQuery(configurationsOptions(dhis2ListParams(deferred)));
  return (
    <ConfigurationTable {...props} search={deferred} data={data} stale={deferred !== search} />
  );
}

function Schedules({ search, ...props }: RowsProps<Schedule>) {
  const deferred = useDeferredValue(search);
  const { data: programs } = useQuery(programsOptions());
  const { data } = useSuspenseQuery(schedulesOptions(dhis2ListParams(deferred)));
  return (
    <ScheduleTable
      {...props}
      search={deferred}
      data={data}
      stale={deferred !== search}
      programs={new Map(programs?.map((program) => [program.id, programName(program)]))}
    />
  );
}
