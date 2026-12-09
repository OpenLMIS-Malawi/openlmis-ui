import { useStore } from '@tanstack/react-form';
import type { ColumnVisibilityState } from '@tanstack/react-table';
import { Fragment, memo, type ReactNode, type Ref, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTableCard, DataTableFooter } from '@/components/data-table/data-table';
import {
  CardBand,
  CardControlRow,
  CardList,
  CardListItem,
  CardRows,
} from '@/components/display/card-list';
import { SettingsItem } from '@/components/form/settings-list';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { productLabel } from '@/features/reference-data/lib/products';
import {
  InventoryCell,
  type InventoryGridEditor,
  unaccountedInvalid,
} from '@/features/stock-events/components/inventory-grid-cell';
import {
  CARD_COLUMNS,
  CARD_CONTROLS,
  type COLUMNS,
  InventoryColumnContent,
  InventoryHead,
  visibleColumns,
} from '@/features/stock-events/components/inventory-grid-columns';
import type {
  InventoryCategoryBand,
  InventoryLine,
} from '@/features/stock-events/lib/physical-inventory-types';
import { cn } from '@/lib/utils';

export {
  INVENTORY_COLUMN_MIN_WIDTHS,
  INVENTORY_HIDEABLE_COLUMNS,
  inventoryHideableColumns,
} from '@/features/stock-events/components/inventory-grid-columns';
export { PhysicalInventoryGridSkeleton } from '@/features/stock-events/components/inventory-grid-skeleton';

type Props = {
  editor: InventoryGridEditor;
  bands: readonly InventoryCategoryBand[];
  visibility: ColumnVisibilityState;
  showVvm: boolean;
  showActions: boolean;
  footer?: ReactNode;
  cards?: boolean;
  listRef?: Ref<HTMLUListElement>;
};

export function PhysicalInventoryGrid({
  bands,
  visibility,
  showVvm,
  showActions,
  editor,
  footer,
  cards = false,
  listRef,
}: Props) {
  const { t } = useTranslation();
  const columns = useMemo(
    () => visibleColumns(visibility, showVvm, showActions),
    [visibility, showVvm, showActions],
  );
  if (cards)
    return (
      <CardList listRef={listRef} footer={footer}>
        {bands.map((band) => (
          <Fragment key={band.category}>
            <li>
              <h2 className="px-1 pt-2 font-semibold text-base">
                <bdi>{band.category}</bdi>
              </h2>
            </li>
            {band.groups.map((group) => (
              <CardListItem key={group.orderable.id}>
                <CardBand>
                  <bdi className="min-w-0 wrap-anywhere">
                    {productLabel(group.orderable)} ({group.orderable.productCode})
                  </bdi>
                </CardBand>
                {group.lines.map((line) => (
                  <InventoryRow
                    key={line.key}
                    lineKey={line.key}
                    editor={editor}
                    columns={columns}
                    hideProduct
                    cards
                  />
                ))}
                {group.lines.length > 1 && (
                  <InventorySummaryRow
                    editor={editor}
                    lines={group.lines}
                    columns={columns}
                    cards
                  />
                )}
              </CardListItem>
            ))}
          </Fragment>
        ))}
      </CardList>
    );
  return (
    <DataTableCard>
      <Table
        density="compact"
        layout="auto"
        tabIndex={-1}
        aria-label={t('physical-inventory.editor-crumb')}
      >
        <InventoryHead columns={columns} unit={editor.unit} />
        <TableBody>
          {bands.map((band) => (
            <Fragment key={band.category}>
              <TableRow surface="primary">
                <TableCell colSpan={columns.length}>
                  <div className="ps-6">
                    <bdi>{band.category}</bdi>
                  </div>
                </TableCell>
              </TableRow>
              {band.groups.map((group) => (
                <Fragment key={group.orderable.id}>
                  {group.lines.length > 1 ? (
                    <InventorySummaryRow editor={editor} lines={group.lines} columns={columns} />
                  ) : null}
                  {group.lines.map((line) => (
                    <InventoryRow
                      key={line.key}
                      lineKey={line.key}
                      editor={editor}
                      columns={columns}
                      hideProduct={group.lines.length > 1}
                    />
                  ))}
                </Fragment>
              ))}
            </Fragment>
          ))}
        </TableBody>
      </Table>
      {footer && <DataTableFooter>{footer}</DataTableFooter>}
    </DataTableCard>
  );
}

const InventorySummaryRow = memo(function InventorySummaryRow({
  editor,
  lines,
  columns,
  cards = false,
}: {
  editor: InventoryGridEditor;
  cards?: boolean;
  lines: readonly InventoryLine[];
  columns: readonly (typeof COLUMNS)[number][];
}) {
  const { t } = useTranslation();
  const summary = useStore(
    editor.form.store,
    (state) => lines.map((line) => state.values.lines[line.key]).filter(Boolean),
    (previous, next) =>
      previous.length === next.length && previous.every((line, index) => line === next[index]),
  );
  if (!summary.length) return null;
  if (cards)
    return (
      <>
        <CardBand>{t('physical-inventory.total')}</CardBand>
        <div className="bg-muted/50">
          <CardRows>
            {columns
              .filter(([id]) => id === 'packSize' || id === 'stock' || id === 'count')
              .map(([id, key]) => (
                <SettingsItem key={id} label={t(key)}>
                  <InventoryCell
                    cards
                    id={id}
                    editor={editor}
                    line={summary[0]}
                    summary={summary}
                  />
                </SettingsItem>
              ))}
          </CardRows>
        </div>
      </>
    );
  return (
    <TableRow surface="muted">
      {columns.map(([id]) => (
        <TableCell key={id}>
          <InventoryColumnContent id={id} unit={editor.unit}>
            <InventoryCell id={id} editor={editor} line={summary[0]} summary={summary} />
          </InventoryColumnContent>
        </TableCell>
      ))}
    </TableRow>
  );
});

const InventoryRow = memo(
  function InventoryRow({
    lineKey,
    editor,
    columns,
    hideProduct,
    cards = false,
  }: {
    lineKey: string;
    editor: InventoryGridEditor;
    columns: readonly (typeof COLUMNS)[number][];
    hideProduct: boolean;
    cards?: boolean;
  }) {
    const [countFocused, setCountFocused] = useState(false);
    const line = useStore(editor.form.store, (state) => state.values.lines[lineKey]);
    const { t } = useTranslation();
    if (!line) return null;
    const focusEvents = {
      onFocusCapture: (event: React.FocusEvent<HTMLElement>) =>
        setCountFocused(Boolean(event.target.closest('[data-inventory-key]'))),
      onBlurCapture: (event: React.FocusEvent<HTMLElement>) => {
        if (
          !(event.relatedTarget instanceof Element) ||
          !event.currentTarget.contains(event.relatedTarget) ||
          !event.relatedTarget.closest('[data-inventory-key]')
        )
          setCountFocused(false);
      },
    };
    if (cards)
      return (
        <div {...focusEvents} className="divide-y">
          <CardBand>
            <div className="min-w-0 wrap-anywhere">
              <InventoryCell id="lot" editor={editor} line={line} cards />
            </div>
            {columns.some(([id]) => id === 'actions') && (
              <InventoryCell id="actions" editor={editor} line={line} cards />
            )}
          </CardBand>
          <CardRows>
            {columns
              .filter(([id]) => CARD_COLUMNS.has(id))
              .map(([id, key]) => {
                const cell = (
                  <InventoryCell
                    id={id}
                    editor={editor}
                    line={line}
                    countFocused={countFocused}
                    cards
                  />
                );
                if (
                  CARD_CONTROLS.has(id) &&
                  (id !== 'vvm' || line.orderable.extraData?.useVVM === 'true')
                )
                  return (
                    <CardControlRow key={id} label={t(key)}>
                      {cell}
                    </CardControlRow>
                  );
                return (
                  <SettingsItem key={id} label={t(key)}>
                    <span
                      className={cn(
                        id === 'unaccounted' && 'font-bold',
                        id === 'unaccounted' &&
                          unaccountedInvalid(line, editor) &&
                          'text-destructive',
                      )}
                    >
                      {cell}
                    </span>
                  </SettingsItem>
                );
              })}
          </CardRows>
        </div>
      );
    return (
      <TableRow {...focusEvents}>
        {columns.map(([id]) => (
          <TableCell
            key={id}
            tone={id === 'unaccounted' && unaccountedInvalid(line, editor) ? 'danger' : 'default'}
          >
            <InventoryColumnContent id={id} unit={editor.unit}>
              <InventoryCell
                id={id}
                editor={editor}
                line={line}
                hideProduct={hideProduct}
                countFocused={countFocused}
              />
            </InventoryColumnContent>
          </TableCell>
        ))}
      </TableRow>
    );
  },
  (previous, next) =>
    previous.lineKey === next.lineKey &&
    previous.editor === next.editor &&
    previous.hideProduct === next.hideProduct &&
    previous.cards === next.cards &&
    previous.columns.map(([id]) => id).join() === next.columns.map(([id]) => id).join(),
);
