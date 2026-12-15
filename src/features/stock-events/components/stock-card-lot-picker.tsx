import { useSuspenseQuery } from '@tanstack/react-query';
import { PackageIcon, PlusIcon } from 'lucide-react';
import { type ReactNode, type RefObject, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDateValue } from '@/components/form/date-value';
import { FieldLabelText } from '@/components/form/field-frame';
import {
  PickerAdd,
  PickerAddButton,
  PickerAddField,
  PickerAddIcon,
} from '@/components/pickers/picker-add';
import { Button } from '@/components/ui/button';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox';
import { Field, FieldLabel } from '@/components/ui/field';
import { eventStockCardsOptions } from '@/features/stock-events/api/queries';
import {
  type BaseProps,
  FIELD_SLOT,
  LotPicker,
  lotPlaceholder,
  PickerAddSlot,
  PickerPanel,
} from '@/features/stock-events/components/product-lot-picker-fields';
import { EVENT_KINDS } from '@/features/stock-events/lib/event-kinds';
import { rememberPickerLayout } from '@/features/stock-events/lib/picker-layout';
import {
  type EventCardFilter,
  eventLotOptions,
  eventProductOptions,
} from '@/features/stock-events/lib/products';

export function StockCardLotPicker({
  kind,
  facilityId,
  programId,
  onAdd,
  disabled,
  children,
  cardFilter,
  bundleScope,
}: BaseProps & { cardFilter: EventCardFilter }) {
  const { t, i18n } = useTranslation();
  const { copy, stockCardPickerExpiry, keepStockCardBatchField } = EVENT_KINDS[kind];
  const id = useId();
  const {
    data: { cards },
  } = useSuspenseQuery(eventStockCardsOptions({ facilityId, programId }, bundleScope));
  const products = useMemo(() => eventProductOptions(cardFilter(cards)), [cards, cardFilter]);
  const [productId, setProductId] = useState<string | null>(null);
  const [lotId, setLotId] = useState<string | null>(null);
  const selectedProductId = products.length === 1 ? products[0].value : productId;
  const product = products.find((item) => item.value === selectedProductId);
  if (selectedProductId !== productId) {
    setProductId(selectedProductId);
    setLotId(null);
  }
  const lots = eventLotOptions(product?.cards ?? []);
  const lotItems = lots.map((item) => {
    if (item.label === undefined) return { value: item.value, label: t(item.labelKey) };
    const expiry =
      stockCardPickerExpiry && item.lot?.expirationDate
        ? formatDateValue(item.lot.expirationDate, i18n.language)
        : '';
    return { value: item.value, label: expiry ? `${item.label} ${expiry}` : item.label };
  });
  const selectedLotId = lots.length === 1 ? lots[0].value : lotId;
  if (lots.length === 1 && selectedLotId !== lotId) setLotId(selectedLotId);
  const pickedLot = lots.find((item) => item.value === selectedLotId);
  const pickedCard = pickedLot?.card;
  const joined =
    !keepStockCardBatchField &&
    !products.some((item) => item.cards.some((card) => card.lot !== null));
  useEffect(() => {
    rememberPickerLayout(kind, programId, joined ? 'joined' : 'labelled');
  }, [kind, programId, joined]);
  const add = () =>
    pickedCard &&
    product &&
    onAdd(
      pickedCard,
      product.cards.some((card) => !!card.lot),
    );
  const field = useRef<HTMLDivElement>(null);
  const productCombobox = (input: ReactNode, anchor?: RefObject<HTMLDivElement | null>) => (
    <Combobox
      items={products}
      itemToStringLabel={(item) => item.label}
      value={product ?? null}
      onValueChange={(item) => {
        setProductId(item?.value ?? null);
        setLotId(null);
      }}
      disabled={disabled}
    >
      {input}
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>
          {t(products.length === 0 ? copy.noProducts : 'stock-events.no-matches-title')}
        </ComboboxEmpty>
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
  if (joined) {
    return (
      <PickerPanel status={children}>
        <PickerAdd>
          {productCombobox(
            <PickerAddField ref={field}>
              <ComboboxInput
                size="lg"
                id={`${id}-product`}
                aria-required="true"
                aria-label={t(copy.product)}
                dir="auto"
                placeholder={t(copy.productPlaceholder)}
                width="full"
              >
                <PickerAddIcon>
                  <PackageIcon />
                </PickerAddIcon>
              </ComboboxInput>
            </PickerAddField>,
            field,
          )}
          <PickerAddButton data-add-product="" disabled={disabled || !pickedCard} onClick={add}>
            {t('stock-events.add')}
          </PickerAddButton>
        </PickerAdd>
      </PickerPanel>
    );
  }
  const productHasLots = !!product?.cards.some((card) => card.lot !== null);
  const lotRequired = !product || productHasLots;
  return (
    <PickerPanel status={children}>
      <div className={FIELD_SLOT}>
        <Field spacing="tight">
          <FieldLabel htmlFor={`${id}-product`}>
            <FieldLabelText label={t(copy.product)} required />
          </FieldLabel>
          {productCombobox(
            <ComboboxInput
              size="lg"
              id={`${id}-product`}
              aria-required="true"
              aria-label={t(copy.product)}
              dir="auto"
              placeholder={t(copy.product)}
              width="full"
            />,
          )}
        </Field>
      </div>
      <div className={FIELD_SLOT}>
        <Field spacing="tight">
          <FieldLabel htmlFor={`${id}-lot`}>
            <FieldLabelText label={t('stock-events.lot-code')} required={lotRequired} />
          </FieldLabel>
          <LotPicker
            items={lotItems}
            value={productHasLots ? selectedLotId : null}
            disabled={disabled || !productHasLots}
            onValueChange={setLotId}
            id={`${id}-lot`}
            required={lotRequired || undefined}
            placeholder={t(lotPlaceholder(product !== undefined, productHasLots))}
          />
        </Field>
      </div>
      <PickerAddSlot>
        <Button
          size="lg"
          width="full"
          data-add-product=""
          disabled={disabled || !pickedCard}
          onClick={add}
          type="button"
        >
          <PlusIcon data-icon="inline-start" />
          {t('stock-events.add')}
        </Button>
      </PickerAddSlot>
    </PickerPanel>
  );
}
