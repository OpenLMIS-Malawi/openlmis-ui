import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  eligibleInventoryProductsOptions,
  inventoryStockLinesOptions,
} from '@/features/stock-events/api/physical-inventory-queries';
import {
  InventoryDraftLoader,
  type InventoryEditorProps,
} from '@/features/stock-events/components/inventory-draft-loader';
import { inventoryHideableColumns } from '@/features/stock-events/components/physical-inventory-grid';
import {
  InventoryToolbar,
  PhysicalInventoryPendingBody,
} from '@/features/stock-events/components/physical-inventory-pending';
import { buildInventoryLines } from '@/features/stock-events/lib/physical-inventory-lines';
import { inventoryOptionalColumns } from '@/features/stock-events/lib/physical-inventory-products';
import { columnChoicesSchema, useCardLayout } from '@/hooks/use-card-view';
import { useFitColumnVisibility } from '@/hooks/use-fit-column-visibility';
import { useQuantityUnit } from '@/hooks/use-quantity-unit';
import { useStoredState } from '@/hooks/use-stored-state';

export function PhysicalInventoryEditor(props: InventoryEditorProps) {
  const [deviceCopy] = useState(props.deviceCopy);
  const { i18n } = useTranslation();
  const quantityUnit = useQuantityUnit();
  const [addOpen, setAddOpen] = useState(false);
  const [progressSlot, setProgressSlot] = useState<HTMLDivElement | null>(null);
  const [saveSlot, setSaveSlot] = useState<HTMLDivElement | null>(null);
  const region = useRef<HTMLDivElement>(null);
  const { measure, width, cards } = useCardLayout<HTMLDivElement>();
  const measureRegion = useCallback(
    (element: HTMLDivElement | null) => {
      region.current = element;
      measure(element);
    },
    [measure],
  );
  const choices = useStoredState('physical-inventory.columns', columnChoicesSchema, {});
  const queryClient = useQueryClient();
  const [optionalColumns, setOptionalColumns] = useState(() => {
    const stock = queryClient.getQueryData(inventoryStockLinesOptions(props.draft).queryKey) ?? [];
    const eligible =
      queryClient.getQueryData(eligibleInventoryProductsOptions(props.draft).queryKey) ?? [];
    return inventoryOptionalColumns(eligible, buildInventoryLines(stock, props.draft.lineItems));
  });
  const onOptionalColumns = useCallback((showVvm: boolean, showActions: boolean) => {
    setOptionalColumns((previous) =>
      previous.showVvm === showVvm && previous.showActions === showActions
        ? previous
        : { showVvm, showActions },
    );
  }, []);
  const view = useFitColumnVisibility(
    inventoryHideableColumns({ ...optionalColumns, unit: quantityUnit.unit }, choices[0]),
    choices,
    region,
    cards ? undefined : width,
    `${optionalColumns.showVvm}/${optionalColumns.showActions}/${quantityUnit.unit}/${i18n.language}`,
    !cards,
  );
  const pendingBody = (
    <PhysicalInventoryPendingBody
      search={props.search}
      draft={props.draft}
      visibility={view.visibility}
      {...optionalColumns}
      quantityUnit={quantityUnit}
    />
  );
  return (
    <div className="flex min-w-0 flex-col gap-4" ref={measureRegion}>
      <InventoryDraftLoader
        {...props}
        deviceCopy={deviceCopy}
        toolbar={
          <InventoryToolbar
            search={props.search}
            onSearchChange={props.onSearchChange}
            view={view}
            cards={cards}
            quantityUnit={quantityUnit}
            onAdd={() => setAddOpen(true)}
            progress={<div ref={setProgressSlot} />}
            save={<div ref={setSaveSlot} />}
          />
        }
        pendingBody={pendingBody}
        progressSlot={progressSlot}
        saveSlot={saveSlot}
        visibility={view.visibility}
        cards={cards}
        onOptionalColumns={onOptionalColumns}
        quantityUnit={quantityUnit}
        addOpen={addOpen}
        onAddClose={() => setAddOpen(false)}
      />
    </div>
  );
}
