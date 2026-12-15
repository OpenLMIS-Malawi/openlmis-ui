import { PackageIcon, PlusIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FieldLabelText } from '@/components/form/field-frame';
import {
  PickerAdd,
  PickerAddButton,
  PickerAddField,
  PickerAddIcon,
} from '@/components/pickers/picker-add';
import { Button } from '@/components/ui/button';
import { Combobox, ComboboxInput } from '@/components/ui/combobox';
import { Field, FieldLabel } from '@/components/ui/field';
import { Select, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  FIELD_SLOT,
  MAIN_SLOT,
  NEW_LOT_SPACE,
  PickerAddSlot,
  PickerPanel,
  reservesNewLots,
} from '@/features/stock-events/components/product-lot-picker-fields';
import { ScanStatus } from '@/features/stock-events/components/scan-status';
import { type ConfiguredEventKind, EVENT_KINDS } from '@/features/stock-events/lib/event-kinds';
import { rememberedPickerLayout } from '@/features/stock-events/lib/picker-layout';
import { useFlag } from '@/lib/feature-flags';

export function ProductLotPickerSkeleton({
  kind,
  programId,
  canManageLots = false,
}: {
  kind: ConfiguredEventKind;
  programId?: string;
  canManageLots?: boolean;
}) {
  const { t } = useTranslation();
  const copy = EVENT_KINDS[kind].copy;
  const scanning = useFlag('GS1_SCANNING') && EVENT_KINDS[kind].scanning;
  const loading = (
    <p role="status" aria-live="polite" className="sr-only">
      {t('stock-events.products-loading')}
    </p>
  );
  if (rememberedPickerLayout(kind, programId) === 'joined') {
    return (
      <PickerPanel status={scanning ? <ScanStatus status="ready" /> : undefined}>
        {loading}
        <PickerAdd>
          <PickerAddField>
            <Combobox disabled>
              <ComboboxInput
                size="lg"
                disabled
                aria-label={t(copy.product)}
                aria-required="true"
                placeholder={t(copy.productPlaceholder)}
                width="full"
              >
                <PickerAddIcon>
                  <PackageIcon />
                </PickerAddIcon>
              </ComboboxInput>
            </Combobox>
          </PickerAddField>
          <PickerAddButton disabled>{t('stock-events.add')}</PickerAddButton>
        </PickerAdd>
      </PickerPanel>
    );
  }
  const reserve = reservesNewLots(kind, canManageLots);
  return (
    <PickerPanel status={scanning ? <ScanStatus status="ready" /> : undefined}>
      {loading}
      <div className={reserve ? MAIN_SLOT : FIELD_SLOT}>
        <Field spacing="tight">
          <FieldLabel>
            <FieldLabelText label={t(copy.product)} required />
          </FieldLabel>
          <Combobox disabled>
            <ComboboxInput
              size="lg"
              disabled
              aria-label={t(copy.product)}
              aria-required="true"
              placeholder={t(copy.product)}
              width="full"
            />
          </Combobox>
        </Field>
      </div>
      <div className={reserve ? MAIN_SLOT : FIELD_SLOT}>
        <Field spacing="tight">
          <FieldLabel>
            <FieldLabelText label={t('stock-events.lot-code')} required />
          </FieldLabel>
          <Select disabled>
            <SelectTrigger
              size="lg"
              aria-label={t('stock-events.lot-code')}
              aria-required="true"
              width="full"
            >
              <SelectValue placeholder={t('stock-events.lot-code')} />
            </SelectTrigger>
          </Select>
        </Field>
      </div>
      {reserve && (
        <>
          <div aria-hidden="true" className={NEW_LOT_SPACE} />
          <div aria-hidden="true" className={NEW_LOT_SPACE} />
        </>
      )}
      <PickerAddSlot>
        <Button size="lg" width="full" disabled type="button">
          <PlusIcon data-icon="inline-start" />
          {t('stock-events.add')}
        </Button>
      </PickerAddSlot>
    </PickerPanel>
  );
}
