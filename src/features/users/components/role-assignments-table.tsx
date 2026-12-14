import {
  createColumnHelper,
  type OnChangeFn,
  type RowSelectionState,
  useTable,
} from '@tanstack/react-table';
import type { TFunction } from 'i18next';
import {
  InfoIcon,
  PlusIcon,
  SearchXIcon,
  ShieldIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataTable,
  DataTableColumnHeader,
  DataTableEmpty,
  type DataTableFeatures,
  DataTableHeaderLabel,
  DataTableSkeleton,
  dataTableFeatures,
} from '@/components/data-table/data-table';
import { DataTablePagination } from '@/components/data-table/data-table-pagination';
import {
  DataTableSelectionBar,
  SelectionBarLabel,
  selectionColumn,
} from '@/components/data-table/data-table-selection';
import { CardActions, useInCards } from '@/components/display/card-actions';
import { TableCards, TableCardsSkeleton } from '@/components/display/table-cards';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useFilterScoped } from '@/components/valid-assignments/selection';
import { RoleRightsPopover } from '@/features/users/components/role-rights-popover';
import {
  compareRows,
  filterRows,
  type RoleRow,
  type RoleSortField,
  type RoleTab,
} from '@/features/users/lib/role-assignments';
import {
  DEFAULT_ROLES_SORT,
  type RolesTableSearch,
  supportsRoleBulkRemoval,
  TAB_RESET,
} from '@/features/users/lib/roles-search';
import type { LookupStatus } from '@/features/users/lib/use-role-lookups';
import { usePagedTableSearch } from '@/hooks/use-page-start';
import { type SearchChange, toPaginationState, toSortingState } from '@/lib/table-search';
import { cn } from '@/lib/utils';

const columnHelper = createColumnHelper<DataTableFeatures, RoleRow>();

type RowActions = {
  /** Left out where the roles are only shown, e.g. on the user's own profile. */
  onRemove?: (row: RoleRow) => void;
  onRemoveSelected?: (keys: ReadonlySet<string>) => void;
};

type ColumnOptions = Pick<RowActions, 'onRemove'> & {
  bulk: boolean;
  t: TFunction;
  tab: RoleTab;
  status: LookupStatus;
};

function Pending() {
  return (
    <span aria-busy className="block h-4 w-2/3">
      <Skeleton fill />
    </span>
  );
}

type NameStatus = LookupStatus['nodes'];

function Name({ value, status = 'ready' }: { value: string | undefined; status?: NameStatus }) {
  const { t } = useTranslation();
  const cards = useInCards();
  if (value !== undefined) return <span className={cards ? undefined : 'truncate'}>{value}</span>;
  if (status === 'pending') return <Pending />;
  return <span className="text-muted-foreground">{t('users.roles.unknown')}</span>;
}

/** The node with its facility beneath, or Home Facility with the user's home facility. */
function NodeCell({ row, status }: { row: RoleRow; status: LookupStatus }) {
  const { t } = useTranslation();
  const cards = useInCards();
  const facilityPending =
    status.facilities === 'pending' || (!row.isHomeFacility && status.nodes === 'pending');
  return (
    <span className="flex min-w-0 flex-col">
      {row.isHomeFacility ? (
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate">{t('users.roles.home-facility')}</span>
          {row.isIgnored && (
            <Badge variant="warning">
              <TriangleAlertIcon data-icon="inline-start" />
              {t('users.roles.ignored')}
            </Badge>
          )}
        </span>
      ) : (
        <Name status={status.nodes} value={row.node} />
      )}
      {row.isIgnored ? null : row.nodeFacility !== undefined ? (
        <span className={cn('text-muted-foreground text-xs', !cards && 'truncate')}>
          {row.nodeFacility}
        </span>
      ) : (
        facilityPending && <Pending />
      )}
    </span>
  );
}

function RoleCell({ row }: { row: RoleRow }) {
  const { t } = useTranslation();
  const cards = useInCards();

  return (
    <span className={cn('flex min-w-0 items-center gap-2', cards && 'flex-wrap')}>
      {row.role === undefined ? (
        <Name value={undefined} />
      ) : (
        <RoleRightsPopover name={row.role} roleId={row.assignment.roleId} />
      )}
      {row.isUnsaved && (
        <Badge variant="info">
          <InfoIcon data-icon="inline-start" />
          {t('users.roles.unsaved')}
        </Badge>
      )}
    </span>
  );
}

function createColumns(options: ColumnOptions) {
  const { t, tab, status, onRemove, bulk } = options;
  const role = columnHelper.accessor('role', {
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={t('users.roles.column.role')} />
    ),
    cell: ({ row }) => <RoleCell row={row.original} />,
  });
  const actions = columnHelper.display({
    id: 'actions',
    header: () => <DataTableHeaderLabel>{t('users.roles.actions')}</DataTableHeaderLabel>,
    meta: { className: 'w-24' },
    cell: ({ row }) => (
      <RoleActions
        onRemove={() => onRemove?.(row.original)}
        role={roleRowLabel(row.original, t('users.roles.unknown'))}
      />
    ),
  });
  const withActions = onRemove && !supportsRoleBulkRemoval(tab) ? [actions] : [];
  const selection = bulk
    ? [selectionColumn<RoleRow>((row) => roleRowLabel(row, t('users.roles.unknown')))]
    : [];

  if (tab.type === 'SUPERVISION') {
    return columnHelper.columns([
      ...selection,
      columnHelper.accessor('program', {
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('users.roles.column.program')} />
        ),
        meta: { className: 'w-1/5', label: t('users.roles.column.program') },
        cell: ({ getValue }) => <Name value={getValue()} />,
      }),
      columnHelper.accessor('node', {
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('users.roles.column.node')} />
        ),
        meta: { className: 'w-2/5', label: t('users.roles.column.node') },
        cell: ({ row }) => <NodeCell row={row.original} status={status} />,
      }),
      role,
      ...withActions,
    ]);
  }
  if (tab.type === 'ORDER_FULFILLMENT') {
    return columnHelper.columns([
      ...selection,
      columnHelper.accessor('facility', {
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('users.roles.column.facility')} />
        ),
        meta: { className: 'w-1/2', label: t('users.roles.column.facility') },
        cell: ({ getValue }) => <Name status={status.facilities} value={getValue()} />,
      }),
      role,
      ...withActions,
    ]);
  }
  return columnHelper.columns([role, ...withActions]);
}

function roleRowLabel(row: RoleRow, unknown: string) {
  return [row.program, row.node, row.facility, row.role ?? unknown].filter(Boolean).join(' - ');
}

function removeAndRefocus(trigger: HTMLButtonElement, onRemove: () => void) {
  const scope = trigger.closest('[role="tabpanel"]') ?? trigger.ownerDocument;
  const buttons = [...scope.querySelectorAll<HTMLElement>('[data-remove-role]')];
  const index = buttons.indexOf(trigger);
  onRemove();
  requestAnimationFrame(() => {
    const left = scope.querySelectorAll<HTMLElement>('[data-remove-role]');
    (
      left[Math.min(index, left.length - 1)] ?? scope.querySelector<HTMLElement>('[data-add-role]')
    )?.focus();
  });
}

function RoleActions({ role, onRemove }: { role: string; onRemove: () => void }) {
  const { t } = useTranslation();
  const name = t('users.roles.remove-role', { role });

  if (useInCards()) {
    return (
      <CardActions
        label={t('users.roles.actions-for', { role })}
        actions={[
          {
            id: 'remove',
            icon: <Trash2Icon />,
            label: t('users.roles.remove'),
            name,
            destructive: true,
            data: { 'data-remove-role': true },
            onSelect: (trigger) => removeAndRefocus(trigger, onRemove),
          },
        ]}
      />
    );
  }

  return (
    <div className="flex justify-end">
      <Button
        aria-label={name}
        data-remove-role
        onClick={(event) => removeAndRefocus(event.currentTarget, onRemove)}
        size="icon-sm"
        variant="destructive"
      >
        <Trash2Icon />
      </Button>
    </div>
  );
}

type RoleAssignmentsTableProps = RowActions & {
  tab: RoleTab;
  /** Every row of the tab, unfiltered; the table filters, sorts and pages them. */
  rows: RoleRow[];
  status: LookupStatus;
  cards: boolean;
  search: RolesTableSearch;
  onSearchChange: SearchChange<RolesTableSearch>;
  onAdd?: () => void;
};

const noop = () => {};

const SKELETON_STATUS: LookupStatus = { nodes: 'pending', facilities: 'pending' };

function useRoleTable({
  rows,
  tab,
  cards,
  status,
  search,
  onSearchChange,
  onRemove,
  bulk,
  rowSelection,
  onRowSelectionChange,
}: Omit<RoleAssignmentsTableProps, 'onAdd' | 'onRemoveSelected'> & {
  bulk: boolean;
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: OnChangeFn<RowSelectionState>;
}) {
  const { t } = useTranslation();
  const columns = useMemo(
    () => createColumns({ t, tab, status, onRemove, bulk }),
    [t, tab, status, onRemove, bulk],
  );
  const { pageIndex, pageSize } = toPaginationState(search);
  const { pageStart, searchState } = usePagedTableSearch({
    search,
    defaultSort: DEFAULT_ROLES_SORT,
    onSearchChange,
    cards,
  });

  const [{ id, desc }] = toSortingState(search, DEFAULT_ROLES_SORT) as [
    { id: RoleSortField; desc: boolean },
  ];
  const roleId = bulk ? search.roleId : undefined;
  const programId = bulk && tab.type === 'SUPERVISION' ? search.programId : undefined;
  const matching = useMemo(
    () =>
      filterRows(rows, search.q)
        .filter(
          ({ assignment }) =>
            (!roleId || assignment.roleId === roleId) &&
            (!programId || assignment.programId === programId),
        )
        .sort(compareRows(id, desc)),
    [rows, search.q, roleId, programId, id, desc],
  );
  const data = useMemo(
    () => matching.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize),
    [matching, pageIndex, pageSize],
  );

  const table = useTable({
    features: dataTableFeatures,
    columns,
    data,
    getRowId: (row) => row.id,
    rowCount: matching.length,
    manualPagination: true,
    manualSorting: true,
    enableSortingRemoval: false,
    enableRowSelection: bulk,
    onRowSelectionChange,
    ...searchState,
    state: { ...searchState.state, rowSelection },
  });

  return { table, matching: matching.length, pageStart };
}

export function RoleAssignmentsTableSkeleton({
  tab,
  cards,
  search,
  onRemove,
  onRemoveSelected,
}: Pick<RoleAssignmentsTableProps, 'tab' | 'cards' | 'search' | 'onRemove' | 'onRemoveSelected'>) {
  const { table } = useRoleTable({
    rows: [],
    tab,
    cards: false,
    status: SKELETON_STATUS,
    search,
    onSearchChange: noop,
    onRemove,
    bulk: !!onRemoveSelected && supportsRoleBulkRemoval(tab),
  });
  if (cards)
    return (
      <TableCardsSkeleton
        rowCount={5}
        table={table}
        title="role"
        actions={onRemove && !supportsRoleBulkRemoval(tab) ? 1 : 0}
      />
    );
  return <DataTableSkeleton rowCount={5} table={table} />;
}

const NO_SELECTION: RowSelectionState = {};

export function RoleAssignmentsTable({
  onAdd,
  onRemoveSelected,
  ...props
}: RoleAssignmentsTableProps) {
  const { t } = useTranslation();
  const { rows, tab, cards, search, onSearchChange } = props;
  const bulk = !!onRemoveSelected && supportsRoleBulkRemoval(tab);
  const scope = JSON.stringify([tab.id, search.q, search.roleId, search.programId]);
  const [picked, setPicked] = useFilterScoped(scope, NO_SELECTION);
  const [confirmation, setConfirmation] = useFilterScoped<ReadonlySet<string> | null>(scope, null);
  const { table, matching, pageStart } = useRoleTable({
    ...props,
    bulk,
    rowSelection: picked,
    onRowSelectionChange: (update) =>
      setPicked(typeof update === 'function' ? update(picked) : update, scope),
  });
  const pageCount = table.getPageCount();
  const isPastLastPage = table.getRowModel().rows.length === 0 && matching > 0;

  // A removal or a stale link can leave the page past the end; move to the last page that exists.
  useEffect(() => {
    if (isPastLastPage) onSearchChange({ page: pageCount > 1 ? pageCount : undefined }, true);
  }, [isPastLastPage, pageCount, onSearchChange]);

  const empty =
    rows.length === 0 ? (
      <DataTableEmpty
        action={
          onAdd && (
            <Button onClick={onAdd} variant="outline">
              <PlusIcon data-icon="inline-start" />
              {t('users.roles.add')}
            </Button>
          )
        }
        description={t(onAdd ? `users.roles.empty.${tab.id}` : 'users.roles.empty-read-only')}
        icon={<ShieldIcon />}
        title={t('users.roles.empty-title')}
      />
    ) : (
      <DataTableEmpty
        action={
          <Button onClick={() => onSearchChange(TAB_RESET)} variant="destructive">
            {t('users.roles.clear-filters')}
          </Button>
        }
        description={t('users.roles.no-results-description')}
        icon={<SearchXIcon />}
        title={t('users.roles.no-results-title')}
      />
    );

  const footer = matching > 0 && <DataTablePagination table={table} />;
  const list = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const count = Object.keys(picked).length;
  return (
    <>
      <section className="outline-none" ref={list} aria-label={t(tab.labelKey)} tabIndex={-1}>
        {cards ? (
          <TableCards
            empty={!isPastLastPage && empty}
            footer={footer}
            listRef={pageStart.ref}
            table={table}
            title="role"
          />
        ) : (
          <DataTable empty={!isPastLastPage && empty} footer={footer} table={table} />
        )}
      </section>
      {bulk && (
        <>
          <DataTableSelectionBar count={count} onClear={() => setPicked(NO_SELECTION, scope)}>
            <Button
              ref={trigger}
              aria-label={t('users.roles.delete-selected')}
              size="sm"
              variant="destructive"
              onClick={() => setConfirmation(new Set(Object.keys(picked)), scope)}
            >
              <Trash2Icon data-icon="inline-start" />
              <SelectionBarLabel
                full={t('users.roles.delete-selected')}
                short={t('users.roles.delete-selected-short')}
              />
            </Button>
          </DataTableSelectionBar>
          <AlertDialog
            open={confirmation !== null}
            onOpenChange={(open) => {
              if (!open) setConfirmation(null, scope);
            }}
          >
            <AlertDialogContent
              finalFocus={() => {
                if (trigger.current) return trigger.current;
                list.current?.focus();
                return false;
              }}
            >
              <AlertDialogHeader>
                <AlertDialogMedia variant="destructive">
                  <Trash2Icon />
                </AlertDialogMedia>
                <AlertDialogTitle>{t('users.roles.delete-selected')}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t('users.roles.delete-selected-description', { count: confirmation?.size ?? 0 })}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('dialog.cancel')}</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() => {
                    if (!confirmation) return;
                    onRemoveSelected(confirmation);
                    setPicked(NO_SELECTION, scope);
                    setConfirmation(null, scope);
                  }}
                >
                  {t('users.roles.delete-selected')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </>
  );
}
