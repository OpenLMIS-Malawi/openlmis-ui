import { type ColumnDef, useTable } from '@tanstack/react-table';
import { type ReactNode, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataTable,
  DataTableEmpty,
  type DataTableFeatures,
  DataTableSkeleton,
  dataTableFeatures,
} from '@/components/data-table/data-table';
import { DataTablePagination } from '@/components/data-table/data-table-pagination';
import { TableCards, TableCardsSkeleton } from '@/components/display/table-cards';
import {
  DHIS2_SORT,
  type Dhis2Search,
  type Dhis2Tab,
} from '@/features/dhis2-integration/lib/search';
import { usePagedTableSearch } from '@/hooks/use-page-start';
import { type SearchChange, toPaginationState } from '@/lib/table-search';
import type { Page } from '@/lib/types';

export type ListProps = {
  search: Dhis2Search;
  onSearchChange: SearchChange<Dhis2Search>;
};

export type PanelProps = ListProps & {
  onOpen: (params: Partial<Dhis2Search>, button: HTMLButtonElement) => void;
  finalFocus: () => HTMLButtonElement | true;
  onClose: () => void;
};

const NO_ROWS: never[] = [];
const noop = () => {};

export function PagedTable<Row extends { id: string }>({
  tab,
  search,
  columns,
  cards,
  title,
  actionCount,
  empty,
  icon,
  data,
  stale = false,
  onSearchChange = noop,
  busy = false,
}: {
  tab: Dhis2Tab;
  search: Dhis2Search;
  columns: ColumnDef<DataTableFeatures, Row>[];
  cards: boolean;
  title: string;
  actionCount: number;
  empty: string;
  icon: ReactNode;
  data?: Page<Row>;
  stale?: boolean;
  busy?: boolean;
  onSearchChange?: ListProps['onSearchChange'];
}) {
  const { t } = useTranslation();
  const { pageStart, searchState } = usePagedTableSearch({
    cards,
    search,
    defaultSort: DHIS2_SORT[tab],
    onSearchChange,
  });
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: data?.content ?? NO_ROWS,
    rowCount: data?.totalElements ?? 0,
    getRowId: ({ id }) => id,
    manualPagination: true,
    manualSorting: true,
    enableSortingRemoval: false,
    ...searchState,
  });
  const last = Math.max(1, data?.totalPages ?? 1);
  const pastEnd = !!data && (search.page ?? 1) > last;
  useEffect(() => {
    if (pastEnd && !stale && !busy) onSearchChange({ page: last > 1 ? last : undefined }, true);
  }, [busy, last, onSearchChange, pastEnd, stale]);
  if (!data || pastEnd) {
    const rowCount = toPaginationState(search).pageSize;
    return cards ? (
      <TableCardsSkeleton rowCount={rowCount} table={table} title={title} actions={actionCount} />
    ) : (
      <DataTableSkeleton rowCount={rowCount} table={table} />
    );
  }

  const footer = data.totalElements > 0 && <DataTablePagination table={table} />;
  const noRows = (
    <DataTableEmpty title={empty} icon={icon} description={t('dhis2.empty-description')} />
  );
  return cards ? (
    <TableCards
      busy={stale}
      empty={noRows}
      footer={footer}
      listRef={pageStart.ref}
      table={table}
      title={title}
    />
  ) : (
    <DataTable empty={noRows} footer={footer} isStale={stale} table={table} />
  );
}
