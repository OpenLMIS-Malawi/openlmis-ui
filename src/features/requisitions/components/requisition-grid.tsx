import { createColumnHelper, functionalUpdate, useTable } from '@tanstack/react-table';
import { defaultRangeExtractor, useWindowVirtualizer } from '@tanstack/react-virtual';
import type { ParseKeys, TFunction } from 'i18next';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import {
  type ComponentProps,
  type CSSProperties,
  Fragment,
  memo,
  type Ref,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataTableCard,
  DataTableEmpty,
  type DataTableFeatures,
  DataTableFooter,
  dataTableFeatures,
} from '@/components/data-table/data-table';
import { DataTablePagination } from '@/components/data-table/data-table-pagination';
import { QuantityHeaderSizer } from '@/components/display/quantity-header-sizer';
import { TableCards } from '@/components/display/table-cards';
import { ActionTooltip } from '@/components/shared/action-tooltip';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { CurrencySettings } from '@/features/reference-data/lib/types';
import { AdjustmentsDialog } from '@/features/requisitions/components/adjustments-dialog';
import { RequisitionCopyBadge } from '@/features/requisitions/components/requisition-copy-notice';
import { RequisitionDraftStatus } from '@/features/requisitions/components/requisition-draft-status';
import { RequisitionEditCards } from '@/features/requisitions/components/requisition-edit-cards';
import { RequisitionGridHeader } from '@/features/requisitions/components/requisition-grid-header';
import { RequisitionGridToolbar } from '@/features/requisitions/components/requisition-grid-toolbar';
import {
  RequisitionLineCell,
  renderValue,
} from '@/features/requisitions/components/requisition-line-cell';
import { SetAllApprovedZeroButton } from '@/features/requisitions/components/set-all-approved-zero-button';
import { SkipControls } from '@/features/requisitions/components/skip-controls';
import { SupplyingStockNote } from '@/features/requisitions/components/supplying-stock-note';
import { useGridWidths } from '@/features/requisitions/hooks/use-grid-widths';
import { useHiddenSkipped } from '@/features/requisitions/hooks/use-hidden-skipped';
import { useLiveGridLine } from '@/features/requisitions/hooks/use-live-grid-line';
import type { calculateTotals } from '@/features/requisitions/lib/calculations';
import { formatCurrency } from '@/features/requisitions/lib/currency';
import { canRemoveLine } from '@/features/requisitions/lib/draft';
import { gridRowTone } from '@/features/requisitions/lib/grid-row-tone';
import { filterLines, type RequisitionLine } from '@/features/requisitions/lib/lines';
import { requisitionProductName } from '@/features/requisitions/lib/malawi-product-name';
import type { RequisitionLineItem } from '@/features/requisitions/lib/requisition';
import type {
  GridCellContext,
  GridEditing,
  GridModel,
  GridRow,
  GridSearch,
} from '@/features/requisitions/lib/requisition-grid-types';
import {
  columnViewKey,
  type GridColumn,
  gridColumns,
  hidesSkipped,
  type RequisitionTab,
} from '@/features/requisitions/lib/template';
import type { RequisitionRecord } from '@/features/requisitions/lib/types';
import { useCardView } from '@/hooks/use-card-view';
import { usePageStart } from '@/hooks/use-page-start';
import type { QuantityUnit } from '@/lib/quantity';
import {
  changeDetailPaging,
  detailTableSearch,
  fromPaginationState,
  type SearchChange,
  toPaginationState,
} from '@/lib/table-search';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

const PENDING_COLUMNS = [
  'product',
  'quantity',
  'stock',
  'requested',
  'approved',
  'remarks',
] as const;

export function useRequisitionGridColumns(
  record: RequisitionRecord | undefined,
  tab: RequisitionTab,
  supplyingStock: boolean,
  t: TFunction,
): GridColumn[] {
  const { template, status, emergency, supplyingFacilityAccessDenied } = record ?? {};
  const showSupplyingStock = supplyingStock && !supplyingFacilityAccessDenied;
  return useMemo(
    () =>
      template && status
        ? gridColumns(template, { tab, status, emergency, supplyingStock: showSupplyingStock }, t)
        : PENDING_COLUMNS.map((name) => ({
            name,
            label: t(`requisitions.requisition.${name}`),
            sticky: false,
            definition: '',
            kind: 'text',
            convertsToPacks: false,
          })),
    [template, tab, status, emergency, showSupplyingStock, t],
  );
}

type Props = {
  record: RequisitionRecord;
  editing?: GridEditing;
  errors?: Record<string, Record<string, ParseKeys>>;
  onAddProduct?: () => void;
  onSetAllApprovedZero?: () => number;
  tab: 'fullSupply' | 'nonFullSupply';
  search: GridSearch;
  onSearchChange: SearchChange<GridSearch>;
  onAdjustments: (id: string) => void;
  onCloseAdjustments: () => void;
  supplyingStock: boolean;
  unit: QuantityUnit;
  setUnit: (unit: QuantityUnit) => void;
  canSwitch: boolean;
};
const helper = createColumnHelper<DataTableFeatures, GridRow>();
export function RequisitionGridView({
  record,
  editing,
  errors = {},
  onAddProduct,
  onSetAllApprovedZero,
  tab,
  search,
  onSearchChange,
  onAdjustments,
  onCloseAdjustments,
  supplyingStock,
  models,
  totals,
  currency,
  unit,
  setUnit,
  canSwitch,
}: Props & {
  models: GridModel[];
  totals: ReturnType<typeof calculateTotals>;
  currency: CurrencySettings;
}) {
  const { t, i18n } = useTranslation();
  const formatter = useMemo(() => new Intl.NumberFormat(i18n.language), [i18n.language]);
  const tableElement = useRef<HTMLTableElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const [focusAfterRemoval, setFocusAfterRemoval] = useState<string | null>(null);
  const [pinnedWidths, setPinnedWidths] = useState<Record<string, number>>({});
  const columns = useRequisitionGridColumns(record, tab, supplyingStock, t);
  const hideable = useMemo(
    () => columns.filter((column) => !column.sticky).map((column) => ({ id: column.name })),
    [columns],
  );
  const view = useCardView(hideable, columnViewKey(record.template));
  const measure = useCallback(
    (element: HTMLDivElement | null) => {
      region.current = element;
      view.measure(element);
    },
    [view.measure],
  );
  const selected = useMemo(
    () => models.filter((model) => model.fullSupply === (tab === 'fullSupply')),
    [models, tab],
  );
  const skipFilter = !!editing?.skippedFilter && tab === 'fullSupply';
  const productFilter = !!editing?.productFilter && tab === 'fullSupply';
  const product = productFilter ? search.product : undefined;
  const hideTemplate = hidesSkipped(record.template, tab);
  const store = editing?.editor.form.store;
  const isSkipped = useCallback(
    (model: RequisitionLine) =>
      store?.state.values.draft.lines[model.line.id]?.skipped ?? !!model.line.skipped,
    [store],
  );
  const pageAt = `${search.detailPage ?? 1}:${search.detailSize ?? ''}`;
  const [paging, setPaging] = useState({ pending: false, at: pageAt, turn: 0 });
  const paged = paging.pending && paging.at !== pageAt;
  if (paged) setPaging({ pending: false, at: pageAt, turn: paging.turn + 1 });
  const { hidden, refresh: refreshHidden } = useHiddenSkipped(
    selected,
    hideTemplate,
    [
      record,
      tab,
      hideTemplate,
      search.addProduct,
      paged ? paging.turn + 1 : paging.turn,
      selected.map((model) => model.line.id).join('|'),
    ],
    isSkipped,
  );
  const skippedOff = skipFilter && search.skipped === false;
  const filtered = useMemo(
    () =>
      filterLines(selected, {
        hidden,
        product,
        showSkipped: skipFilter ? search.skipped : undefined,
      }),
    [selected, hidden, product, search.skipped, skipFilter],
  );
  const pagination = toPaginationState(detailTableSearch(search));
  const pageIndex = Math.min(
    pagination.pageIndex,
    Math.max(0, Math.ceil(filtered.length / pagination.pageSize) - 1),
  );
  useEffect(() => {
    if (pageIndex !== pagination.pageIndex)
      onSearchChange({ detailPage: pageIndex ? pageIndex + 1 : undefined }, true);
  }, [pageIndex, pagination.pageIndex, onSearchChange]);
  const pageStart = usePageStart<HTMLUListElement>(
    `${record.id}:${tab}:${pageIndex}:${pagination.pageSize}`,
    view.cards,
  );
  const data = useMemo(() => {
    const rows: GridRow[] = [];
    let previous: string | undefined;
    for (const model of filtered.slice(
      pageIndex * pagination.pageSize,
      (pageIndex + 1) * pagination.pageSize,
    )) {
      if (model.categoryName !== previous) {
        rows.push({ id: `category:${model.categoryName}`, category: model.categoryName });
        previous = model.categoryName;
      }
      rows.push({ id: model.line.id, model });
    }
    return rows;
  }, [filtered, pageIndex, pagination.pageSize]);
  const supplyingHasStock =
    supplyingStock &&
    !record.supplyingFacilityAccessDenied &&
    !!record.supplyingFacilities?.length &&
    models.some((model) => model.line.supplyingFacilityStockOnHand != null);
  const cellContext = useMemo(
    () => ({
      currency,
      unit,
      formatter,
      shortfallLabel: t('requisitions.requisition.stock-shortfall'),
      cards: view.cards,
      stockBased: !!record.template.populateStockOnHandFromStockCards,
      yes: t('requisitions.yes'),
      no: t('requisitions.no'),
      unavailable: t('requisitions.requisition.not-available'),
      onAdjustments,
    }),
    [
      currency,
      unit,
      formatter,
      view.cards,
      record.template.populateStockOnHandFromStockCards,
      t,
      onAdjustments,
    ],
  );
  const removable = canRemoveLine(tab === 'fullSupply', !!editing?.editable, record.status);
  const removal = useRef({ data, editing });
  removal.current = { data, editing };
  const removeLine = useCallback((id: string) => {
    const { data, editing } = removal.current;
    if (!editing || editing.pending) return;
    const ids = data.flatMap((row) => (row.model ? [row.id] : []));
    const index = ids.indexOf(id);
    setFocusAfterRemoval(ids[index + 1] ?? ids[index - 1] ?? '__grid');
    editing.editor.removeLine(id);
  }, []);
  useLayoutEffect(() => {
    if (!focusAfterRemoval) return;
    const target =
      region.current?.querySelector<HTMLElement>(
        `[data-requisition-remove="${CSS.escape(focusAfterRemoval)}"]`,
      ) ??
      region.current?.querySelector<HTMLElement>(view.cards ? 'ul' : 'table') ??
      region.current;
    target?.focus();
    setFocusAfterRemoval(null);
  }, [focusAfterRemoval, view.cards]);
  const defs = useMemo(() => {
    const defs = columns.map((column) =>
      helper.display({
        id: column.name,
        header: column.label,
        meta: { label: column.label },
        cell: view.cards
          ? ({ row }) =>
              row.original.model
                ? renderValue(
                    column,
                    row.original.model,
                    cellContext,
                    supplyingHasStock && gridRowTone(row.original, true) === 'shortfall',
                  )
                : null
          : () => null,
      }),
    );
    if (removable)
      defs.push(
        helper.display({
          id: 'actions',
          meta: { label: t('requisitions.edit.line-actions') },
          cell: () => null,
        }),
      );
    return defs;
  }, [columns, view.cards, cellContext, supplyingHasStock, removable, t]);
  const table = useTable({
    features: dataTableFeatures,
    columns: defs,
    data,
    getRowId: (row) => row.id,
    rowCount: filtered.length,
    manualPagination: true,
    manualSorting: true,
    state: {
      pagination: { ...pagination, pageIndex },
      columnVisibility: { ...view.columnView.visibility, 'orderable.productCode': !view.cards },
    },
    onPaginationChange: pageStart.onPaginationChange((updater) => {
      setPaging((previous) => ({ ...previous, pending: true, at: pageAt }));
      onSearchChange(
        (previous) => {
          return changeDetailPaging(previous, (current) => {
            const pagination = toPaginationState(current);
            return fromPaginationState(pagination, functionalUpdate(updater, pagination));
          });
        },
        false,
        pageStart.navigation,
      );
    }),
  });
  const [focusedRow, setFocusedRow] = useState<number | null>(null);
  const virtual = !view.cards && data.length > 30;
  const virtualizer = useWindowVirtualizer({
    count: data.length,
    enabled: virtual,
    estimateSize: () => 48,
    overscan: 4,
    scrollMargin: tableElement.current
      ? tableElement.current.getBoundingClientRect().top + window.scrollY
      : 0,
    getItemKey: (index) => data[index].id,
    rangeExtractor: (range) => {
      const indices = new Set(defaultRangeExtractor(range));
      if (focusedRow !== null)
        for (const index of [focusedRow - 1, focusedRow, focusedRow + 1]) {
          if (index >= 0 && index < data.length) indices.add(index);
        }
      return [...indices].sort((a, b) => a - b);
    },
  });
  useEffect(() => {
    const reveal = (event: Event) => {
      const detail = (event as CustomEvent<{ requisitionId: string; lineId: string }>).detail;
      if (!virtual || detail.requisitionId !== record.id) return;
      const index = data.findIndex((row) => row.id === detail.lineId);
      if (index < 0) return;
      setFocusedRow(index);
      virtualizer.scrollToIndex(index, { align: 'center' });
    };
    document.addEventListener('requisition-line-focus', reveal);
    return () => document.removeEventListener('requisition-line-focus', reveal);
  }, [virtual, record.id, data, virtualizer]);
  useEffect(() => {
    const refresh = (event: Event) => {
      if ((event as CustomEvent<{ requisitionId: string }>).detail.requisitionId === record.id)
        refreshHidden();
    };
    document.addEventListener('requisition-lines-refresh', refresh);
    return () => document.removeEventListener('requisition-lines-refresh', refresh);
  }, [record.id, refreshHidden]);
  const tableRows = table.getRowModel().rows;
  const renderedRows = virtual
    ? virtualizer.getVirtualItems()
    : tableRows.map((_, index) => ({ index, start: 0, end: 0 }));
  let previousEnd = virtualizer.options.scrollMargin ?? 0;
  const empty = (
    <DataTableEmpty
      action={
        product || skippedOff ? (
          <Button
            variant="destructive"
            onClick={() =>
              onSearchChange(
                { product: undefined, skipped: undefined, detailPage: undefined },
                true,
              )
            }
          >
            {t('data-table.clear-filters')}
          </Button>
        ) : undefined
      }
      description={
        !product && !skippedOff
          ? t(
              tab === 'fullSupply'
                ? 'requisitions.requisition.empty-full-supply-description'
                : 'requisitions.requisition.empty-non-full-supply-description',
            )
          : undefined
      }
      title={t(
        product || skippedOff
          ? 'requisitions.requisition.no-matching-products'
          : tab === 'fullSupply'
            ? 'requisitions.requisition.empty-full-supply'
            : 'requisitions.requisition.empty-non-full-supply',
      )}
    />
  );
  const footer = (
    <DataTablePagination
      table={table}
      isPageInvalid={(index) =>
        filtered
          .slice(index * pagination.pageSize, (index + 1) * pagination.pageSize)
          .some((model) => !!errors[model.line.id])
      }
    />
  );
  const visible = table.getVisibleLeafColumns();
  const columnsById = useMemo(
    () => new Map(columns.map((column) => [column.name, column])),
    [columns],
  );
  const pinnedIds = visible
    .filter((column) => columnsById.get(column.id)?.sticky)
    .map((column) => column.id);
  const pinnedKey = pinnedIds.join('|');
  useLayoutEffect(() => {
    if (view.cards || !pinnedKey) return;
    const headers = tableElement.current?.querySelectorAll<HTMLTableCellElement>('th[data-pinned]');
    if (!headers?.length) return;
    const update = () => {
      const widths = Object.fromEntries(
        Array.from(headers, (h) => [h.dataset.pinned as string, h.getBoundingClientRect().width]),
      );
      setPinnedWidths((previous) =>
        JSON.stringify(previous) === JSON.stringify(widths) ? previous : widths,
      );
    };
    update();
    const observer = new ResizeObserver(update);
    for (const header of headers) observer.observe(header);
    return () => observer.disconnect();
  }, [pinnedKey, view.cards]);
  const pinnedColumns = useMemo(() => {
    const ids = pinnedKey ? pinnedKey.split('|') : [];
    const pinned = new Map<string, { sticky: true; stickyOffset: number }>();
    let offset = 0;
    for (const id of ids) {
      pinned.set(id, { sticky: true, stickyOffset: offset });
      offset += pinnedWidths[id] ?? 0;
    }
    return pinned;
  }, [pinnedKey, pinnedWidths]);
  const visibleKey = visible.map((column) => column.id).join('|');
  const rowColumns = useMemo(
    () => columns.filter((column) => visibleKey.split('|').includes(column.name)),
    [columns, visibleKey],
  );
  const widthModels = useRef({ record, models });
  if (widthModels.current.record !== record) widthModels.current = { record, models };
  const baselineModels = widthModels.current.models;
  const sizing = useMemo(
    () =>
      rowColumns.map((column) => ({
        label: column.label,
        min: column.kind === 'skip' ? 56 : column.name === 'orderable.fullProductName' ? 240 : 112,
        max:
          column.kind === 'skip'
            ? 80
            : column.name === 'orderable.fullProductName'
              ? 384
              : Number.POSITIVE_INFINITY,
        values: baselineModels.map((model) =>
          String(
            column.name === 'orderable.fullProductName'
              ? (requisitionProductName(model.product) ?? '')
              : column.name === 'orderable.productCode'
                ? (model.product?.productCode ?? '')
                : column.kind === 'unit'
                  ? (model.product?.dispensable?.displayUnit ?? '')
                  : column.kind === 'currency'
                    ? (formatCurrency(
                        model.line[column.name as keyof RequisitionLineItem] as number,
                        currency,
                      ) ?? '')
                    : column.kind === 'quantity' || column.kind === 'count'
                      ? '0000000000'
                      : (model.line[column.name as keyof RequisitionLineItem] ?? ''),
          ),
        ),
      })),
    [rowColumns, baselineModels, currency],
  );
  const widths = useGridWidths(region, sizing, !view.cards);
  const leadingPinned = visible.findIndex((column) => !pinnedColumns.has(column.id));
  const totalSpan = Math.max(1, leadingPinned === -1 ? visible.length : leadingPinned);
  const adjustment = models.find((model) => model.line.id === search.adjustments);
  const status = editing?.editable && editing.editor.device.deviceAvailable && (
    <RequisitionDraftStatus editor={editing.editor} />
  );
  return (
    <div
      ref={measure}
      tabIndex={-1}
      className="flex min-w-0 flex-col gap-4 outline-none"
      data-tour={TOUR_ANCHORS.requisitionGrid}
    >
      {supplyingStock && <SupplyingStockNote record={record} />}
      <RequisitionGridToolbar
        disabled={editing?.pending}
        action={
          editing?.editable &&
          (tab === 'nonFullSupply'
            ? editing.addNonFullSupplyProduct
            : editing.addFullSupplyProduct) && (
            <Button size="lg" disabled={editing.pending} onClick={onAddProduct}>
              <PlusIcon />
              {t('requisitions.edit.add-product')}
            </Button>
          )
        }
        extra={
          <>
            {editing?.editable &&
              editing.skipLines &&
              tab === 'fullSupply' &&
              !record.emergency && (
                <SkipControls
                  editing={editing}
                  all={selected}
                  page={data.flatMap((row) => (row.model ? [row.model] : []))}
                />
              )}
            {onSetAllApprovedZero && (
              <SetAllApprovedZeroButton
                disabled={!!editing?.pending}
                apply={onSetAllApprovedZero}
              />
            )}
          </>
        }
        status={
          !view.cards && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {status || <RequisitionCopyBadge />}
            </div>
          )
        }
        columns={columns}
        view={view}
        search={search}
        onSearchChange={onSearchChange}
        showSearch={productFilter}
        showSkipFilter={skipFilter}
        unit={unit}
        setUnit={setUnit}
        canSwitch={canSwitch}
      />
      {view.cards && editing?.editable ? (
        <RequisitionEditCards
          requisitionId={record.id}
          supplyingStock={supplyingHasStock}
          rows={data}
          columns={rowColumns}
          context={cellContext}
          editing={editing}
          errors={errors}
          footer={footer}
          empty={empty}
          listRef={pageStart.ref}
          remove={removable ? removeLine : undefined}
          pending={editing.pending}
          unit={unit}
        />
      ) : view.cards ? (
        <TableCards
          table={table}
          footer={footer}
          empty={empty}
          listRef={pageStart.ref}
          title="orderable.fullProductName"
          heading={(row) => row.category}
          tone={(row) => gridRowTone(row, supplyingHasStock)}
        />
      ) : (
        <DataTableCard>
          <Table
            ref={tableElement}
            density="compact"
            layout="fixed"
            width="columns"
            style={
              {
                '--table-width': `${widths.reduce((a, b) => a + b, removable ? 48 : 0)}px`,
              } as CSSProperties
            }
            tabIndex={-1}
            aria-label={t('requisitions.requisition.products')}
            aria-rowcount={
              data.length + 1 + Number(rowColumns.some((column) => column.name === 'totalCost'))
            }
            onFocusCapture={(event) => {
              const row = (event.target as HTMLElement).closest<HTMLElement>('tr[data-index]');
              if (row) setFocusedRow(Number(row.dataset.index));
            }}
          >
            <colgroup>
              {widths.map((width, index) => (
                <col
                  key={rowColumns[index].name}
                  className="w-(--column-width)"
                  style={{ '--column-width': `${width}px` } as CSSProperties}
                />
              ))}
              {removable && <col className="w-12" />}
            </colgroup>
            <RequisitionTableHeader
              columns={rowColumns}
              pinned={pinnedColumns}
              editing={editing}
              unit={unit}
              removable={removable}
            />
            <TableBody>
              {table.getRowModel().rows.length ? (
                renderedRows.map((item) => {
                  const row = tableRows[item.index];
                  const gap = virtual ? item.start - previousEnd : 0;
                  previousEnd = item.end;
                  return (
                    <Fragment key={row.id}>
                      {gap > 0 && (
                        <tr aria-hidden className="invisible">
                          <td
                            colSpan={visible.length}
                            className="requisition-spacer"
                            style={{ '--requisition-spacer-height': `${gap}px` } as CSSProperties}
                          />
                        </tr>
                      )}
                      {row.original.category !== undefined ? (
                        <TableRow
                          data-index={item.index}
                          aria-rowindex={item.index + 2}
                          ref={virtual ? virtualizer.measureElement : undefined}
                          pinned
                          surface="primary"
                        >
                          <TableCell colSpan={visible.length}>
                            <div className="sticky start-1.5 w-fit ps-6">
                              <bdi>{row.original.category}</bdi>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : (
                        <RequisitionProductRow
                          rowIndex={item.index}
                          measure={virtual ? virtualizer.measureElement : undefined}
                          model={row.original.model}
                          columns={rowColumns}
                          errors={errors[row.id]}
                          context={cellContext}
                          shortfall={supplyingHasStock}
                          editing={editing}
                          pinned={pinnedColumns}
                          remove={removable ? removeLine : undefined}
                        />
                      )}
                    </Fragment>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={visible.length}>{empty}</TableCell>
                </TableRow>
              )}
              {virtual && (
                <tr aria-hidden className="invisible">
                  <td
                    colSpan={visible.length}
                    className="requisition-spacer"
                    style={
                      {
                        '--requisition-spacer-height': `${Math.max(
                          0,
                          virtualizer.getTotalSize() -
                            previousEnd +
                            (virtualizer.options.scrollMargin ?? 0),
                        )}px`,
                      } as CSSProperties
                    }
                  />
                </tr>
              )}
            </TableBody>
            {visible.some((column) => column.id === 'totalCost') && (
              <TableFooter>
                <TableRow pinned surface="muted">
                  <TableCell
                    colSpan={totalSpan}
                    {...(pinnedColumns.size ? { sticky: true, stickyOffset: 0 } : {})}
                  >
                    {t('requisitions.requisition.total')}
                    {visible[0]?.id === 'totalCost' && (
                      <bdi>{formatCurrency(totals[tab], currency)}</bdi>
                    )}
                  </TableCell>
                  {visible.slice(totalSpan).map((column) => (
                    <TableCell key={column.id}>
                      {column.id === 'totalCost' && (
                        <bdi>{formatCurrency(totals[tab], currency)}</bdi>
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              </TableFooter>
            )}
          </Table>
          <DataTableFooter>{footer}</DataTableFooter>
        </DataTableCard>
      )}
      {adjustment &&
        !editing?.editableColumns.includes('totalLossesAndAdjustments') &&
        !record.template.populateStockOnHandFromStockCards && (
          <AdjustmentsDialog
            model={adjustment}
            reasons={record.stockAdjustmentReasons ?? []}
            unit={unit}
            onClose={onCloseAdjustments}
          />
        )}
    </div>
  );
}
const RequisitionTableHeader = memo(function RequisitionTableHeader({
  columns,
  pinned,
  editing,
  unit,
  removable,
}: {
  columns: GridColumn[];
  pinned: Map<string, { sticky: true; stickyOffset: number }>;
  editing?: GridEditing;
  unit: QuantityUnit;
  removable: boolean;
}) {
  const { t } = useTranslation();
  return (
    <TableHeader>
      <TableRow pinned surface="muted">
        {columns.map((column) => (
          <TableHead
            key={column.name}
            data-pinned={pinned.has(column.name) ? column.name : undefined}
            width={column.kind === 'skip' ? 'fit' : undefined}
            {...pinned.get(column.name)}
          >
            <RequisitionGridHeader
              label={column.label}
              definition={column.definition}
              align={column.kind === 'skip' ? 'center' : 'start'}
            />
            {editing?.editable &&
              column.kind === 'quantity' &&
              editing.editableColumns.includes(column.name) && <QuantityHeaderSizer unit={unit} />}
          </TableHead>
        ))}
        {removable && (
          <TableHead>
            <RequisitionGridHeader label={t('requisitions.edit.line-actions')} />
          </TableHead>
        )}
      </TableRow>
    </TableHeader>
  );
});

type ProductRowProps = ComponentProps<typeof RequisitionProductRowView>;
const RequisitionProductRow = memo(function RequisitionProductRow(props: ProductRowProps) {
  return props.model && props.editing?.calculation ? (
    <LiveProductRow {...props} model={props.model} editing={props.editing} />
  ) : (
    <RequisitionProductRowView {...props} />
  );
});
function LiveProductRow(props: ProductRowProps & { model: GridModel; editing: GridEditing }) {
  const live = useLiveGridLine(props.model, props.editing);
  return <RequisitionProductRowView {...props} model={live.model} errors={live.errors} />;
}
const RequisitionProductRowView = memo(function RequisitionProductRowView({
  model,
  rowIndex,
  measure,
  columns,
  errors,
  context,
  shortfall,
  editing,
  pinned,
  remove,
}: {
  model?: GridModel;
  rowIndex?: number;
  measure?: Ref<HTMLTableRowElement>;
  columns: GridColumn[];
  errors?: Record<string, ParseKeys>;
  context: GridCellContext;
  shortfall: boolean;
  editing?: GridEditing;
  pinned: Map<string, { sticky: true; stickyOffset: number }>;
  remove?: (id: string) => void;
}) {
  const { t } = useTranslation();
  if (!model) return null;
  const tone = gridRowTone({ model }, shortfall);
  return (
    <TableRow
      data-index={rowIndex}
      aria-rowindex={rowIndex === undefined ? undefined : rowIndex + 2}
      ref={measure}
      pinned
      data-invalid={!!errors || undefined}
      tone={tone}
    >
      {columns.map((column) => (
        <TableCell key={column.name} {...pinned.get(column.name)}>
          <RequisitionLineCell
            column={column}
            model={model}
            context={context}
            shortfall={tone === 'shortfall'}
            editing={editing}
            error={errors?.[column.name]}
          />
        </TableCell>
      ))}
      {remove && (
        <TableCell>
          <ActionTooltip reason={t('requisitions.edit.remove-product')}>
            <Button
              variant="destructive-ghost"
              size="icon-sm"
              aria-label={t('requisitions.edit.remove-product-label', {
                product: requisitionProductName(model.product) ?? '',
              })}
              data-requisition-remove={model.line.id}
              disabled={editing?.pending}
              onClick={() => remove(model.line.id)}
            >
              <Trash2Icon />
            </Button>
          </ActionTooltip>
        </TableCell>
      )}
    </TableRow>
  );
});
