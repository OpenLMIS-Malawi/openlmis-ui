import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTableToolbar } from '@/components/data-table/data-table';
import { DataTableComboboxFilter } from '@/components/data-table/data-table-filters';
import { DataTableFilters } from '@/components/data-table/data-table-filters-popover';
import { DataTableSearch } from '@/components/data-table/data-table-search';
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options';
import type { useColumnVisibility } from '@/components/data-table/responsive-columns';
import { DateFilter } from '@/components/pickers/date-filter';
import {
  CLEARED_LOT_FILTERS,
  LOT_HIDEABLE_COLUMNS,
  type LotsSearch,
} from '@/features/lots/lib/search';
import {
  orderablesByIdsOptions,
  orderablesSearchOptions,
} from '@/features/reference-data/api/queries';
import { productName } from '@/features/reference-data/lib/product-name';
import type { Orderable } from '@/features/reference-data/lib/types';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { isOfflineError } from '@/lib/http';
import { productSearchStatus } from '@/lib/product-search-status';

const SEARCH_DELAY = 300;

const toOption = (orderable: Orderable) => ({
  value: orderable.id,
  label: productName(orderable),
  description: orderable.productCode,
});

type LotsToolbarProps = {
  search: LotsSearch;
  onFilterChange: (patch: Partial<LotsSearch>) => void;
  columnView: ReturnType<typeof useColumnVisibility>;
  layout: 'table' | 'cards';
};

export function LotsToolbar({ search, onFilterChange, columnView, layout }: LotsToolbarProps) {
  const { t } = useTranslation();

  return (
    <DataTableToolbar>
      <div className="flex-1 @2xl/main:flex-none">
        <DataTableFilters
          size="lg"
          activeCount={
            [search.lotCode, search.product, search.expiryFrom, search.expiryTo].filter(Boolean)
              .length
          }
          onClear={() => onFilterChange(CLEARED_LOT_FILTERS)}
        >
          <DataTableSearch
            label={t('lots.search-by-batch-number')}
            placeholder={t('lots.search-by-batch-number')}
            onValueChange={(lotCode) =>
              onFilterChange({ lotCode: lotCode || undefined, page: undefined })
            }
            value={search.lotCode ?? ''}
          />
          <ProductFilter
            onValueChange={(product) =>
              onFilterChange({ product: product || undefined, page: undefined })
            }
            value={search.product}
          />
          <DateFilter
            calendarSide="top"
            clearLabel={t('data-table.clear-filter', { label: t('lots.earliest-expiry') })}
            id="lots-earliest-expiry"
            label={t('lots.earliest-expiry')}
            latest={search.expiryTo}
            onValueChange={(expiryFrom) =>
              onFilterChange({ expiryFrom: expiryFrom || undefined, page: undefined })
            }
            value={search.expiryFrom ?? ''}
          />
          <DateFilter
            clearLabel={t('data-table.clear-filter', { label: t('lots.latest-expiry') })}
            earliest={search.expiryFrom}
            id="lots-latest-expiry"
            label={t('lots.latest-expiry')}
            onValueChange={(expiryTo) =>
              onFilterChange({ expiryTo: expiryTo || undefined, page: undefined })
            }
            value={search.expiryTo ?? ''}
          />
        </DataTableFilters>
      </div>
      <div className="@2xl/main:ms-auto">
        <DataTableViewOptions
          size="lg"
          columns={LOT_HIDEABLE_COLUMNS.map(({ id, labelKey }) => ({ id, label: t(labelKey) }))}
          layout={layout}
          onReset={columnView.onReset}
          onVisibilityChange={columnView.onVisibilityChange}
          visibility={columnView.visibility}
        />
      </div>
    </DataTableToolbar>
  );
}

type ProductFilterProps = {
  value: string | undefined;
  onValueChange: (value: string) => void;
};

function ProductFilter({ value, onValueChange }: ProductFilterProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState('');
  const query = useDebouncedValue(typed.trim(), SEARCH_DELAY);
  const [opened, setOpened] = useState(false);

  const results = useQuery({
    ...orderablesSearchOptions({ name: query }),
    placeholderData: keepPreviousData,
    enabled: opened,
  });
  const picked = useQuery({
    ...orderablesByIdsOptions(value ? [value] : []),
    enabled: Boolean(value),
  });
  const searching = typed.trim() !== query || results.isFetching;

  const options = useMemo(() => {
    const found = (results.data?.content ?? []).map(toOption);
    if (!value) return found;
    const others = found.filter((option) => option.value !== value);
    const named = picked.data?.find((orderable) => orderable.id === value);
    if (named) return [toOption(named), ...others];
    return picked.isPending ? others : [{ value, label: t('lots.unknown-product') }, ...others];
  }, [results.data, picked.data, picked.isPending, value, t]);

  const status =
    results.data && !searching
      ? productSearchStatus({
          listed: options.length,
          total: results.data.totalElements,
          typed: query !== '',
        })
      : undefined;

  return (
    <DataTableComboboxFilter
      emptyMessage={
        searching
          ? t('lots.searching')
          : results.isError
            ? t(isOfflineError(results.error) ? 'offline.notice-title' : 'lots.search-error')
            : undefined
      }
      label={t('lots.product')}
      onOpenChange={(open) => {
        if (open) setOpened(true);
      }}
      onSearch={setTyped}
      onValueChange={(id) => {
        const orderable = results.data?.content.find((item) => item.id === id);
        if (orderable) queryClient.setQueryData(orderablesByIdsOptions([id]).queryKey, [orderable]);
        onValueChange(id);
      }}
      options={options}
      status={status && t(status.key, { shown: status.shown, count: status.count })}
      value={value ?? ''}
    />
  );
}
