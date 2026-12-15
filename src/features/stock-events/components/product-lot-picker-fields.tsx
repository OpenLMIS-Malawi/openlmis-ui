import type { ParseKeys } from 'i18next';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import type { EventLineCandidate } from '@/features/stock-events/lib/event-form';
import { type ConfiguredEventKind, EVENT_KINDS } from '@/features/stock-events/lib/event-kinds';
import type { HomeStockScope } from '@/features/stock-events/lib/home-stock-bundle';
import type { EventStockCardsFilter } from '@/features/stock-events/lib/types';

export type BaseProps = EventStockCardsFilter & {
  kind: ConfiguredEventKind;
  children?: ReactNode;
  disabled: boolean;
  bundleScope?: HomeStockScope;
  onAdd: (candidate: EventLineCandidate, productHasLots: boolean) => void;
};

export function LotPicker({
  items,
  value,
  disabled,
  onValueChange,
  id,
  required,
  placeholder,
}: {
  items: { value: string; label: string }[];
  value: string | null;
  disabled: boolean;
  onValueChange: (value: string | null) => void;
  id: string;
  required?: boolean;
  placeholder: string;
}) {
  const { t } = useTranslation();
  const selectedItem = items.find((item) => item.value === value);
  if (items.length >= 10) {
    return (
      <Combobox
        items={items}
        itemToStringLabel={(item) => item.label}
        value={selectedItem ?? null}
        onValueChange={(item) => onValueChange(item?.value ?? null)}
        disabled={disabled}
      >
        <ComboboxInput
          id={id}
          aria-label={t('stock-events.lot-code')}
          aria-required={required}
          size="lg"
          width="full"
          placeholder={placeholder}
          clearLabel={t('stock-events.clear')}
        />
        <ComboboxContent>
          <ComboboxEmpty>{t('stock-events.no-matches-title')}</ComboboxEmpty>
          <ComboboxList>
            {(item) => (
              <ComboboxItem key={item.value} value={item}>
                <bdi>{item.label}</bdi>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    );
  }
  return (
    <Select items={items} value={value} disabled={disabled} onValueChange={onValueChange}>
      <SelectTrigger
        size="lg"
        id={id}
        aria-label={t('stock-events.lot-code')}
        aria-required={required}
        width="full"
      >
        <SelectValue placeholder={placeholder}>
          {selectedItem ? <bdi>{selectedItem.label}</bdi> : undefined}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              <bdi>{item.label}</bdi>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

export const FIELD_SLOT = 'min-w-0 flex-1 @3xl/main:max-w-96';

export const MAIN_SLOT = 'min-w-0 flex-1 @3xl/main:flex-3 @3xl/main:max-w-96';

export const NEW_LOT_SLOT = 'min-w-0 flex-1 @3xl/main:flex-2 @3xl/main:max-w-72';

export const NEW_LOT_SPACE = 'hidden min-w-0 @3xl/main:block @3xl/main:flex-2 @3xl/main:max-w-72';

export const reservesNewLots = (kind: ConfiguredEventKind, canManageLots: boolean) =>
  canManageLots && EVENT_KINDS[kind].newLots !== 'none';

export const lotPlaceholder = (picked: boolean, hasLots: boolean): ParseKeys =>
  picked && !hasLots ? 'stock-events.no-batch-for-product' : 'stock-events.lot-code';

export function PickerAddSlot({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span aria-hidden="true" className="invisible hidden text-sm leading-snug @3xl/main:block">
        &nbsp;
      </span>
      {children}
    </div>
  );
}

export function PickerPanel({
  children,
  status,
  alert,
}: {
  children: ReactNode;
  status?: ReactNode;
  alert?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 @3xl/main:flex-row @3xl/main:items-start">
        {children}
        {status && (
          <div className="@3xl/main:max-w-56 @3xl/main:self-end @3xl/main:pb-1.5">{status}</div>
        )}
      </div>
      {alert}
      <Separator />
    </div>
  );
}
