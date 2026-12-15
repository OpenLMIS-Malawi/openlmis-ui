import { queryOptions, useQuery } from '@tanstack/react-query';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError } from '@/components/app-shell/load-error';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import { DataTableEmpty } from '@/components/data-table/data-table';
import { inventoryStockLinesOptions } from '@/features/stock-events/api/physical-inventory-queries';
import { InventoryDraftRows } from '@/features/stock-events/components/inventory-draft-rows';
import {
  type InventoryLocalCopy,
  readInventoryLocal,
} from '@/features/stock-events/lib/physical-inventory-local';
import type { InventorySearch } from '@/features/stock-events/lib/physical-inventory-search';
import type { PhysicalInventoryDraft } from '@/features/stock-events/lib/physical-inventory-types';
import { useOpening } from '@/hooks/use-opening';
import type { useQuantityUnit } from '@/hooks/use-quantity-unit';
import { isRefused } from '@/lib/http';
import { queryKeys } from '@/lib/key-factory';
import type { SearchChange } from '@/lib/table-search';

type ToolbarSlots = {
  progressSlot: HTMLDivElement | null;
  saveSlot: HTMLDivElement | null;
};

export type InventoryEditorProps = {
  userId: string;
  username: string;
  onDeleted: () => void | Promise<void>;
  onSubmitted: () => void | Promise<void>;
  right: string;
  facilityTypeId: string;
  canManageLots: boolean;
  draft: PhysicalInventoryDraft;
  deviceCopy?: InventoryLocalCopy;
  eligibleUpdatedAfter?: number;
  search: InventorySearch;
  onSearchChange: SearchChange<InventorySearch>;
};

export type RowsProps = InventoryEditorProps &
  ToolbarSlots & {
    toolbar: ReactNode;
    pendingBody: ReactNode;
    visibility: Record<string, boolean>;
    cards: boolean;
    onOptionalColumns: (showVvm: boolean, showActions: boolean) => void;
    quantityUnit: ReturnType<typeof useQuantityUnit>;
    addOpen: boolean;
    onAddClose: () => void;
  };

function InventoryRows(props: RowsProps) {
  const stockQuery = useQuery({
    ...inventoryStockLinesOptions(props.draft, props.eligibleUpdatedAfter),
    enabled: !props.deviceCopy,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (
    !props.deviceCopy &&
    stockQuery.isError &&
    !stockQuery.isFetching &&
    (!stockQuery.data || stockQuery.dataUpdatedAt < (props.eligibleUpdatedAfter ?? 0))
  )
    throw stockQuery.error;
  const stock = props.deviceCopy?.lines ?? stockQuery.data;
  const opening = useOpening();
  const [loaded, setLoaded] = useState<InventoryLocalCopy | null>();
  const [loadKey, setLoadKey] = useState(0);
  const local = useQuery(
    queryOptions({
      queryKey: [...queryKeys.physicalInventories.detail(props.draft.id), 'local', opening],
      queryFn: async () => (await readInventoryLocal(props.draft.id)) ?? null,
      enabled: !props.deviceCopy,
      staleTime: Infinity,
      gcTime: 0,
      refetchOnReconnect: false,
      refetchOnWindowFocus: false,
      retry: false,
    }),
  );
  if (
    !stock ||
    (!props.deviceCopy &&
      (local.isPending || stockQuery.dataUpdatedAt < (props.eligibleUpdatedAfter ?? 0)))
  )
    return props.pendingBody;
  const currentCopy = loaded === undefined ? (props.deviceCopy ?? local.data) : loaded;
  const showLocal = props.deviceCopy || loaded !== undefined || currentCopy?.modified;
  return (
    <InventoryDraftRows
      {...props}
      key={loadKey}
      deviceCopy={props.deviceCopy ? (currentCopy ?? props.deviceCopy) : undefined}
      onAdopt={(copy) => {
        setLoaded(copy ?? null);
        setLoadKey((key) => key + 1);
      }}
      stock={stock}
      adopted={loaded != null}
      localLines={showLocal ? currentCopy?.lines : undefined}
      localFailed={local.isError}
      localRemoved={showLocal ? (currentCopy?.removedKeys ?? []) : []}
      localModified={Boolean(currentCopy?.modified)}
      localRevision={currentCopy?.revision}
      initialCopy={currentCopy ?? undefined}
    />
  );
}

function InventoryLoadError({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation();
  if (isRefused(error))
    return (
      <DataTableEmpty
        title={t('physical-inventory.no-stock-view-title')}
        description={t('physical-inventory.no-stock-view-description', {
          right: t('rights.stock-cards-view'),
        })}
      />
    );
  return (
    <LoadError
      error={error}
      reset={reset}
      title={t('physical-inventory.load-error-title')}
      description={t('physical-inventory.load-error-description')}
    />
  );
}

export function InventoryDraftLoader(props: RowsProps) {
  return (
    <QueryBoundary
      errorComponent={InventoryLoadError}
      pendingFallback={props.pendingBody}
      resetKey={props.draft.id}
    >
      <InventoryRows {...props} />
    </QueryBoundary>
  );
}
