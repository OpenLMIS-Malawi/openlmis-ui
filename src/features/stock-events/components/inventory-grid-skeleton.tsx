import type { ColumnVisibilityState } from '@tanstack/react-table';
import { PlusIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataTableCard } from '@/components/data-table/data-table';
import { DataTablePaginationSkeleton } from '@/components/data-table/data-table-pagination';
import {
  CardBand,
  CardControlRow,
  CardList,
  CardListItem,
  CardRows,
  SkeletonBar,
} from '@/components/display/card-list';
import { SettingsRowFrame } from '@/components/form/settings-list';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import {
  CARD_COLUMNS,
  CARD_CONTROLS,
  InventoryColumnContent,
  InventoryHead,
  visibleColumns,
} from '@/features/stock-events/components/inventory-grid-columns';
import type { QuantityUnit } from '@/lib/quantity';

export function PhysicalInventoryGridSkeleton({
  visibility,
  showVvm = false,
  showActions = false,
  unit = 'DOSES',
  cards = false,
}: {
  visibility: ColumnVisibilityState;
  showVvm?: boolean;
  showActions?: boolean;
  unit?: QuantityUnit;
  cards?: boolean;
}) {
  const { t } = useTranslation();
  const columns = visibleColumns(visibility, showVvm, showActions);
  if (cards)
    return (
      <div aria-busy>
        <CardList footer={<DataTablePaginationSkeleton />}>
          <li>
            <div className="flex h-6 items-center px-1 pt-2 box-content">
              <SkeletonBar width="w-24" />
            </div>
          </li>
          {Array.from({ length: 5 }, (_, index) => `card-${index}`).map((key) => (
            <CardListItem key={key}>
              <CardBand>
                <SkeletonBar width="w-40" />
              </CardBand>
              <CardBand>
                <SkeletonBar width="w-24" />
                {showActions && (
                  <div className="size-7">
                    <Skeleton fill />
                  </div>
                )}
              </CardBand>
              <CardRows>
                {columns
                  .filter(([id]) => CARD_COLUMNS.has(id))
                  .map(([id, key]) =>
                    CARD_CONTROLS.has(id) ? (
                      <CardControlRow key={id} label={t(key)}>
                        <div className="h-7 w-full">
                          <Skeleton fill />
                        </div>
                      </CardControlRow>
                    ) : (
                      <SettingsRowFrame
                        key={id}
                        label={<span className="text-sm">{t(key)}</span>}
                        align="center"
                      >
                        <SkeletonBar width="w-20" />
                      </SettingsRowFrame>
                    ),
                  )}
              </CardRows>
            </CardListItem>
          ))}
        </CardList>
      </div>
    );
  return (
    <div aria-busy>
      <DataTableCard>
        <Table density="compact" layout="auto">
          <InventoryHead columns={columns} unit={unit} />
          <TableBody>
            {Array.from({ length: 10 }, (_, row) => `row-${row}`).map((row) => (
              <TableRow key={row}>
                {columns.map(([id]) => (
                  <TableCell key={id}>
                    <InventoryColumnContent id={id} unit={unit}>
                      <div className="flex h-9 items-center">
                        {id === 'count' ? (
                          <div className="h-7 w-full">
                            <Skeleton fill />
                          </div>
                        ) : id === 'reasons' ? (
                          <Button variant="secondary" size="sm" disabled>
                            <PlusIcon data-icon="inline-start" />
                            {t('physical-inventory.add-reasons')}
                          </Button>
                        ) : (
                          <div className="h-4 w-full">
                            <Skeleton fill />
                          </div>
                        )}
                      </div>
                    </InventoryColumnContent>
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </DataTableCard>
    </div>
  );
}
