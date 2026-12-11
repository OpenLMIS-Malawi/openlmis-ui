import { useSuspenseQuery } from '@tanstack/react-query';
import {
  type ColumnVisibilityState,
  createColumnHelper,
  functionalUpdate,
  type OnChangeFn,
  type RowSelectionState,
  useTable,
} from '@tanstack/react-table';
import type { TFunction } from 'i18next';
import { LockIcon, SearchXIcon } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo } from 'react';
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
import { selectionColumn } from '@/components/data-table/data-table-selection';
import { TableCards, TableCardsSkeleton } from '@/components/display/table-cards';
import { formatTimestamp } from '@/components/form/date-value';
import { Button } from '@/components/ui/button';
import {
  applySelection,
  type Picked,
  toRowSelection,
} from '@/components/valid-assignments/selection';
import type { LockedUser } from '@/features/users/api/api';
import { lockoutsOptions } from '@/features/users/api/queries';
import {
  CLEARED_LOCKOUT_FILTERS,
  LOCKOUTS_FILTERS,
  LOCKOUTS_SORT,
  type LockoutsSearch,
  toLockoutsQuery,
} from '@/features/users/lib/lockouts-search';
import { useDeploymentTimeZone } from '@/hooks/use-deployment-time-zone';
import { usePagedTableSearch } from '@/hooks/use-page-start';
import { type SearchChange, toPaginationState } from '@/lib/table-search';
import { fullName } from '@/lib/text';

const column = createColumnHelper<DataTableFeatures, LockedUser>();
const NO_USERS: LockedUser[] = [];
const noop = () => {};

function lockoutColumns(t: TFunction, language: string, timeZone: string) {
  function unsortable(label: string) {
    return {
      header: () => <DataTableHeaderLabel>{label}</DataTableHeaderLabel>,
      meta: { label },
      enableSorting: false,
    };
  }

  return column.columns([
    selectionColumn<LockedUser>((user) => user.username),
    column.accessor('lastName', {
      header: ({ column }) => <DataTableColumnHeader column={column} title={t('users.name')} />,
      cell: ({ row }) => fullName(row.original) || row.original.username,
      meta: { label: t('users.name'), className: 'w-1/4' },
    }),
    column.accessor('username', {
      header: ({ column }) => <DataTableColumnHeader column={column} title={t('users.username')} />,
      meta: { label: t('users.username'), className: 'w-1/5' },
    }),
    column.accessor('email', unsortable(t('users.email'))),
    column.accessor('lastUnsuccessfulAuthenticationAttemptDate', {
      ...unsortable(t('users.lockouts.last-attempt')),
      cell: ({ getValue }) =>
        formatTimestamp(getValue(), language, { time: true, timeZone }) || null,
    }),
  ]);
}

type SearchProps = {
  cards: boolean;
  search: LockoutsSearch;
  columnVisibility?: ColumnVisibilityState;
};

function useLockoutsTable({
  cards,
  search,
  data,
  rowCount,
  columnVisibility,
  onSearchChange,
  timeZone,
  rowSelection = {},
  onRowSelectionChange,
  canSelect = false,
}: SearchProps & {
  data: LockedUser[];
  rowCount: number;
  onSearchChange: SearchChange<LockoutsSearch>;
  timeZone: string;
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: OnChangeFn<RowSelectionState>;
  canSelect?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const columns = useMemo(
    () => lockoutColumns(t, i18n.language, timeZone),
    [t, i18n.language, timeZone],
  );
  const { pageStart, searchState } = usePagedTableSearch({
    cards,
    search,
    defaultSort: LOCKOUTS_SORT,
    onSearchChange,
  });

  const table = useTable({
    features: dataTableFeatures,
    columns,
    data,
    getRowId: ({ id }) => id,
    rowCount,
    manualPagination: true,
    manualSorting: true,
    enableSortingRemoval: false,
    enableRowSelection: canSelect,
    onRowSelectionChange,
    ...searchState,
    state: { ...searchState.state, rowSelection, columnVisibility },
  });
  return { table, pageStart };
}

export function LockoutsTableSkeleton({ cards, columnVisibility, search }: SearchProps) {
  const { table } = useLockoutsTable({
    cards,
    search,
    columnVisibility,
    data: NO_USERS,
    rowCount: 0,
    onSearchChange: noop,
    timeZone: 'UTC',
  });
  const rowCount = toPaginationState(search).pageSize;
  return cards ? (
    <TableCardsSkeleton rowCount={rowCount} table={table} title="lastName" actions={0} />
  ) : (
    <DataTableSkeleton rowCount={rowCount} table={table} />
  );
}

export function LockoutsTable({
  cards,
  columnVisibility,
  search,
  onSearchChange,
  picked,
  onPick,
  selectionDisabled,
}: SearchProps & {
  onSearchChange: SearchChange<LockoutsSearch>;
  picked: Picked;
  onPick: (picked: Picked, rowsSearch: LockoutsSearch) => void;
  selectionDisabled: boolean;
}) {
  const { t } = useTranslation();
  const deferredSearch = useDeferredValue(search);
  const query = toLockoutsQuery(deferredSearch);
  const { data } = useSuspenseQuery(lockoutsOptions(query));
  const timeZone = useDeploymentTimeZone();
  const isStale = search !== deferredSearch;
  const rowSelection = toRowSelection(picked);
  const canSelect = !isStale && !selectionDisabled;
  const { table, pageStart } = useLockoutsTable({
    cards,
    columnVisibility,
    search: deferredSearch,
    data: data.content,
    rowCount: data.totalElements,
    onSearchChange,
    timeZone,
    rowSelection,
    canSelect,
    onRowSelectionChange: (update) => {
      if (!canSelect) return;
      const rows = data.content.map(({ id, username }) => ({ id, rowName: username }));
      onPick(applySelection(picked, functionalUpdate(update, rowSelection), rows), deferredSearch);
    },
  });
  const pastEnd = data.content.length === 0 && data.totalElements > 0;
  useEffect(() => {
    if (pastEnd && !isStale)
      onSearchChange({ page: data.totalPages > 1 ? data.totalPages : undefined }, true);
  }, [pastEnd, isStale, data.totalPages, onSearchChange]);

  const filtered = LOCKOUTS_FILTERS.some((key) => query[key]);
  const empty = !pastEnd && (
    <DataTableEmpty
      title={t(filtered ? 'users.lockouts.no-results-title' : 'users.lockouts.empty-title')}
      icon={filtered ? <SearchXIcon /> : <LockIcon />}
      action={
        filtered && (
          <Button
            onClick={() => onSearchChange(CLEARED_LOCKOUT_FILTERS, true)}
            variant="destructive"
          >
            {t('users.clear-filters')}
          </Button>
        )
      }
    />
  );
  const footer = !pastEnd && data.totalElements > 0 && <DataTablePagination table={table} />;
  return cards ? (
    <TableCards
      busy={isStale}
      empty={empty}
      footer={footer}
      listRef={pageStart.ref}
      table={table}
      title="lastName"
    />
  ) : (
    <DataTable empty={empty} footer={footer} isStale={isStale} table={table} />
  );
}
