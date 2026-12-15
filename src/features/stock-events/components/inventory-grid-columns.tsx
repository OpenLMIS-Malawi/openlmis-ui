import type { ColumnVisibilityState } from '@tanstack/react-table';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTableHeaderLabel } from '@/components/data-table/data-table';
import { QuantityHeaderSizer } from '@/components/display/quantity-header-sizer';
import { TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { QuantityUnit } from '@/lib/quantity';
import { cn } from '@/lib/utils';
import { vvmItems } from '@/lib/vvm';

export const COLUMNS = [
  ['productCode', 'stock-events.product-code'],
  ['product', 'stock-events.product'],
  ['packSize', 'stock-events.pack-size'],
  ['lot', 'stock-events.lot-code'],
  ['expiry', 'stock-events.expiry-date'],
  ['stock', 'stock-events.stock-on-hand'],
  ['count', 'physical-inventory.current-stock'],
  ['vvm', 'stock-events.vvm-status'],
  ['reasons', 'physical-inventory.reasons'],
  ['unaccounted', 'physical-inventory.unaccounted'],
  ['actions', 'stock-events.actions'],
] as const;

export const CARD_COLUMNS = new Set([
  'packSize',
  'expiry',
  'stock',
  'count',
  'vvm',
  'reasons',
  'unaccounted',
]);

export const CARD_CONTROLS = new Set(['count', 'vvm', 'reasons']);

export type ColumnId = (typeof COLUMNS)[number][0];

const HIDEABLE_COLUMN_IDS: readonly ColumnId[] = ['productCode', 'packSize', 'expiry', 'stock'];

export const INVENTORY_HIDEABLE_COLUMNS = COLUMNS.filter(([id]) =>
  HIDEABLE_COLUMN_IDS.includes(id),
).map(([id, labelKey]) => ({ id, labelKey }));

export const INVENTORY_COLUMN_MIN_WIDTHS = {
  productCode: { rem: 6.75, width: 'w-27', content: 'min-w-24' },
  product: { rem: 18.25, width: 'w-73', content: 'min-w-70' },
  packSize: { rem: 4.75, width: 'w-19', content: 'min-w-16' },
  lot: { rem: 7.25, width: 'w-29', content: 'min-w-26' },
  expiry: { rem: 7.25, width: 'w-29', content: 'min-w-26' },
  stock: { rem: 7.25, width: 'w-29', content: 'min-w-26' },
  count: { rem: 7.25, width: 'w-29', content: 'min-w-26' },
  vvm: { rem: 6.75, width: 'w-27', content: 'min-w-24' },
  reasons: { rem: 8.75, width: 'w-35', content: 'min-w-32' },
  unaccounted: { rem: 10.75, width: 'w-43', content: 'min-w-40' },
  actions: { rem: 4.75, width: 'w-19', content: 'min-w-16' },
} satisfies Record<ColumnId, { rem: number; width: string; content: string }>;

const CELL_SLACK = 4;

type InventoryColumnLayout = { showVvm: boolean; showActions: boolean; unit?: QuantityUnit };

const columnMinWidth = (id: ColumnId, unit: QuantityUnit = 'DOSES') =>
  id === 'count' && unit === 'PACKS'
    ? { rem: 9.25, width: 'w-37', content: 'min-w-34' }
    : INVENTORY_COLUMN_MIN_WIDTHS[id];

export function inventoryHideableColumns(
  { showVvm, showActions, unit }: InventoryColumnLayout,
  choices: ColumnVisibilityState = {},
) {
  let required =
    2 +
    COLUMNS.reduce((sum, [id]) => {
      if ((id === 'vvm' && !showVvm) || (id === 'actions' && !showActions)) return sum;
      if (choices[id] === false && INVENTORY_HIDEABLE_COLUMNS.some((column) => column.id === id))
        return sum;
      return sum + columnMinWidth(id, unit).rem * 16 + CELL_SLACK;
    }, 0);
  return INVENTORY_HIDEABLE_COLUMNS.map((column) => {
    const hideBelow = required;
    if (choices[column.id] == null)
      required -= columnMinWidth(column.id, unit).rem * 16 + CELL_SLACK;
    return { ...column, hideBelow };
  });
}

export function InventoryColumnContent({
  id,
  unit,
  children,
}: {
  id: ColumnId;
  unit?: QuantityUnit;
  children: ReactNode;
}) {
  return (
    <div className={cn(columnMinWidth(id, unit).content, 'whitespace-nowrap')}>{children}</div>
  );
}

export const visibleColumns = (
  visibility: ColumnVisibilityState,
  showVvm: boolean,
  showActions: boolean,
) =>
  COLUMNS.filter(
    ([id]) =>
      (!INVENTORY_HIDEABLE_COLUMNS.some((column) => column.id === id) ||
        visibility[id] !== false) &&
      (id !== 'vvm' || showVvm) &&
      (id !== 'actions' || showActions),
  );

export function InventoryHead({
  columns,
  unit,
}: {
  columns: readonly (typeof COLUMNS)[number][];
  unit: QuantityUnit;
}) {
  const { t } = useTranslation();
  return (
    <>
      <colgroup>
        {columns.map(([id]) => (
          <col key={id} className={columnMinWidth(id, unit).width} />
        ))}
      </colgroup>
      <TableHeader surface="muted">
        <TableRow>
          {columns.map(([id, key]) => (
            <TableHead key={id} data-inventory-column={id}>
              <InventoryColumnContent id={id} unit={unit}>
                <DataTableHeaderLabel>{t(key)}</DataTableHeaderLabel>
                {id === 'count' && <QuantityHeaderSizer unit={unit} />}
                {id === 'vvm' && (
                  <div
                    aria-hidden
                    className="invisible grid h-0 w-max overflow-hidden font-normal text-sm"
                  >
                    {vvmItems(t).map((item) => (
                      <span key={item.value} className="col-start-1 row-start-1 px-6">
                        {item.label}
                      </span>
                    ))}
                  </div>
                )}
              </InventoryColumnContent>
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
    </>
  );
}
