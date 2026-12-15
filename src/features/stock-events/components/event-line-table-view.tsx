import { useStore } from '@tanstack/react-form';
import { type ColumnVisibilityState, useTable } from '@tanstack/react-table';
import { ClipboardPenLineIcon } from 'lucide-react';
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, DataTableEmpty, dataTableFeatures } from '@/components/data-table/data-table';
import { DataTablePagination } from '@/components/data-table/data-table-pagination';
import { CardList } from '@/components/display/card-list';
import { Button } from '@/components/ui/button';
import type { EventSearch } from '@/features/stock-events/components/event-editor';
import { EventLineCard } from '@/features/stock-events/components/event-line-table-cards';
import type { CellProps } from '@/features/stock-events/components/event-line-table-cells';
import {
  type CellId,
  useEventLineColumns,
} from '@/features/stock-events/components/event-line-table-columns';
import type { EventLine } from '@/features/stock-events/lib/event-form';
import { EVENT_KINDS } from '@/features/stock-events/lib/event-kinds';
import { usePageStart } from '@/hooks/use-page-start';
import { type SearchChange, useTableSearchState } from '@/lib/table-search';

const NO_SORT = { id: 'product', desc: false };

type Props = Omit<CellProps, 'id' | 'line' | 'index' | 'compactSelects'> & {
  lines: EventLine[];
  search: EventSearch;
  onSearchChange: SearchChange<EventSearch>;
  columnVisibility: ColumnVisibilityState;
  onClearFilter: () => void;
  fitContent?: unknown;
  containerWidth?: number;
};

export function EventLineTable({
  lines,
  search,
  onSearchChange,
  columnVisibility,
  onClearFilter,
  fitContent,
  containerWidth,
  cards = false,
  ...cellProps
}: Props) {
  const { t, i18n } = useTranslation();
  const { kind, form, unit, disabled } = cellProps;
  const config = EVENT_KINDS[kind];
  const lineIndex = useRef(new Map<string, number>());
  lineIndex.current = new Map(form.state.values.lines.map((line, index) => [line.key, index]));
  const columns = useEventLineColumns(cellProps, t, i18n.language, containerWidth, lineIndex);
  const size = search.size ?? 10;
  const requestedPage = search.page ?? 1;
  const page = Math.min(requestedPage, Math.max(1, Math.ceil(lines.length / size)));
  const rows = useMemo(() => lines.slice((page - 1) * size, page * size), [lines, page, size]);
  const pageStart = usePageStart<HTMLUListElement>(`${page}:${size}`, cards);
  const changeSearch = useCallback<SearchChange<EventSearch>>(
    (update) => onSearchChange(update, undefined, pageStart.navigation),
    [onSearchChange, pageStart.navigation],
  );
  const searchState = useTableSearchState({
    search: { ...search, page },
    defaultSort: NO_SORT,
    onSearchChange: changeSearch,
  });
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: rows,
    getRowId: (line) => line.key,
    rowCount: lines.length,
    manualPagination: true,
    manualSorting: true,
    enableSorting: false,
    ...searchState,
    onPaginationChange: pageStart.onPaginationChange(searchState.onPaginationChange),
    state: { ...searchState.state, columnVisibility },
  });
  useEffect(() => {
    if (page !== requestedPage) onSearchChange({ page: page === 1 ? undefined : page }, true);
  }, [page, requestedPage, onSearchChange]);
  const invalidLines = useStore(form.store, (state) => {
    const errors = state.errorMap.onDynamic;
    return errors && typeof errors === 'object' ? Object.keys(errors).join(' ') : '';
  });
  const invalidIndexes = new Set(
    [...invalidLines.matchAll(/lines\[(\d+)\]/g)].map((match) => Number(match[1])),
  );
  const tableRegion = useRef<HTMLDivElement>(null);
  const columnWidths = useRef<Record<string, number>>({});
  const measuredContent = useRef({ fitContent, containerWidth, unit, language: i18n.language });
  const previous = measuredContent.current;
  if (
    previous.fitContent !== fitContent ||
    previous.containerWidth !== containerWidth ||
    previous.unit !== unit ||
    previous.language !== i18n.language
  ) {
    columnWidths.current = {};
    measuredContent.current = { fitContent, containerWidth, unit, language: i18n.language };
  }
  useLayoutEffect(() => {
    if (!rows.length) return;
    const headers = tableRegion.current?.querySelectorAll('thead th');
    table.getVisibleLeafColumns().forEach((column, index) => {
      const width = headers?.[index]?.getBoundingClientRect().width;
      if (width) columnWidths.current[column.id] = width;
    });
  });
  const hasLines = form.state.values.lines.length > 0;
  const empty = (
    <DataTableEmpty
      icon={<ClipboardPenLineIcon />}
      title={t(hasLines ? 'stock-events.no-matches-title' : config.copy.emptyTitle)}
      description={t(
        hasLines ? 'stock-events.no-matches-description' : config.copy.emptyDescription,
      )}
      action={
        hasLines && (
          <Button onClick={onClearFilter} type="button" variant="outline">
            {t('stock-events.clear-filter')}
          </Button>
        )
      }
    />
  );
  const footer = lines.length > 0 && (
    <DataTablePagination
      table={table}
      disabled={disabled}
      isPageInvalid={(index) =>
        lines
          .slice(index * size, (index + 1) * size)
          .some(
            (line) =>
              !!line.stockProblem || invalidIndexes.has(lineIndex.current.get(line.key) ?? -1),
          )
      }
    />
  );
  return (
    <div ref={tableRegion}>
      {cards ? (
        <CardList listRef={pageStart.ref} empty={!rows.length && empty} footer={footer}>
          {rows.map((line) => (
            <EventLineCard
              key={line.key}
              {...cellProps}
              compactSelects={false}
              cards
              index={lineIndex.current.get(line.key) ?? -1}
              line={line}
              columns={table.getVisibleLeafColumns().map((column) => column.id as CellId)}
            />
          ))}
        </CardList>
      ) : (
        <DataTable
          columnWidths={
            hasLines && !rows.length && Object.keys(columnWidths.current).length
              ? columnWidths.current
              : undefined
          }
          table={table}
          isRowInvalid={(line) => !!line.stockProblem}
          density="compact"
          layout="auto"
          empty={
            <div
              className="sticky start-0 -mx-1.5 w-(--empty-width)"
              style={{ '--empty-width': '100cqi' } as CSSProperties}
            >
              {empty}
            </div>
          }
          footer={footer}
        />
      )}
    </div>
  );
}
