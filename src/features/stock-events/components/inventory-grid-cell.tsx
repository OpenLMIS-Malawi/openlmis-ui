import { ArchiveXIcon, CircleAlertIcon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { Fragment, useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CardActions } from '@/components/display/card-actions';
import { HiddenFromView } from '@/components/form/field-frame';
import { useFieldContext } from '@/components/form/form-context';
import type { QuantityValue } from '@/components/form/quantity-value';
import { updateQuantityValue } from '@/components/form/quantity-value';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { productName } from '@/features/reference-data/lib/product-name';
import { productLabel } from '@/features/reference-data/lib/products';
import type { ColumnId } from '@/features/stock-events/components/inventory-grid-columns';
import { ProductName } from '@/features/stock-events/components/product-name';
import type { PhysicalInventoryForm } from '@/features/stock-events/hooks/use-physical-inventory-form';
import {
  inventoryLineError,
  unaccounted,
} from '@/features/stock-events/lib/physical-inventory-form';
import { inventoryFormats } from '@/features/stock-events/lib/physical-inventory-format';
import {
  inventoryExpiry,
  inventoryLotCode,
} from '@/features/stock-events/lib/physical-inventory-lines';
import { canDeactivateInventoryLine } from '@/features/stock-events/lib/physical-inventory-products';
import type { InventoryLine } from '@/features/stock-events/lib/physical-inventory-types';
import { EMPTY_VALUE, orEmpty, tableValue } from '@/lib/empty-value';
import type { QuantityUnit } from '@/lib/quantity';
import { vvmItems } from '@/lib/vvm';
import { toLatinDigits, toOptionalWholeNumber } from '@/lib/whole-number';

const UNACCOUNTED_ERROR = 'physical-inventory.unaccounted-error';

const errorsShown = (line: InventoryLine, editor: InventoryGridEditor) =>
  editor.validationAttempted ||
  Boolean(line.quantity.doses.trim() && !editor.unchecked.has(line.key));

export const unaccountedInvalid = (line: InventoryLine, editor: InventoryGridEditor) =>
  errorsShown(line, editor) && inventoryLineError(line) === UNACCOUNTED_ERROR;

export type InventoryGridEditor = {
  form: PhysicalInventoryForm;
  unit: QuantityUnit;
  online: boolean;
  validationAttempted: boolean;
  unchecked: ReadonlySet<string>;
  onCounted: (key: string) => void;
  pending: boolean;
  onReasons: (line: InventoryLine) => void;
  onEditLot: (line: InventoryLine) => void;
  onRemove: (line: InventoryLine) => void;
  onDeactivate: (line: InventoryLine) => void;
};

export function InventoryCell({
  id,
  line,
  summary,
  hideProduct,
  countFocused = false,
  cards = false,
  editor,
}: {
  editor: InventoryGridEditor;
  id: ColumnId;
  line: InventoryLine;
  summary?: readonly InventoryLine[];
  hideProduct?: boolean;
  countFocused?: boolean;
  cards?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [unaccountedOpen, setUnaccountedOpen] = useState(false);
  const [unaccountedDismissed, setUnaccountedDismissed] = useState(false);
  useEffect(() => {
    if (!countFocused) setUnaccountedDismissed(false);
  }, [countFocused]);
  const valueOrEmpty = cards ? orEmpty : tableValue;
  const formats = inventoryFormats(i18n.language);
  const format = formats.number;
  const errorId = useId();
  const error =
    id === 'count' && !summary && errorsShown(line, editor) ? inventoryLineError(line) : null;
  const unaccountedErrorId = `inventory-unaccounted-${line.key}`;
  const row = `${productName(line.orderable)} ${inventoryLotCode(line) ?? t('stock-events.no-batch-defined')}`;
  const label = (field: string) => t('stock-events.field-of', { field, row });
  const number = (value: number | null | undefined) => (
    <span className="tabular-nums">
      <bdi>{valueOrEmpty(value == null ? null : format(value))}</bdi>
    </span>
  );
  const total = (get: (item: InventoryLine) => number | null) => {
    const values = (summary ?? [line]).map(get);
    return values.every((value) => value === null)
      ? null
      : values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  };
  switch (id) {
    case 'productCode':
      return hideProduct ? null : <bdi>{line.orderable.productCode}</bdi>;
    case 'product': {
      const name = productLabel(line.orderable);
      return hideProduct ? null : <ProductName label={name} width="inventory" />;
    }
    case 'packSize':
      return number(line.orderable.netContent);
    case 'lot':
      if (!summary && line.newLot && cards)
        return (
          <Button
            variant="link"
            wrap="normal"
            padding="none"
            aria-label={label(t('physical-inventory.edit-lot'))}
            onClick={() => editor.onEditLot(line)}
            type="button"
          >
            <bdi className="wrap-anywhere">{line.newLot.lotCode}</bdi>
          </Button>
        );
      if (!summary && line.newLot)
        return (
          <Button
            variant="link"
            type="button"
            aria-label={label(t('physical-inventory.edit-lot'))}
            onClick={() => editor.onEditLot(line)}
          >
            <bdi className="whitespace-nowrap">{line.newLot.lotCode}</bdi>
          </Button>
        );
      return summary ? null : (
        <span className={cards ? 'min-w-0 wrap-anywhere whitespace-normal' : 'whitespace-nowrap'}>
          <bdi>{inventoryLotCode(line) ?? t('stock-events.no-batch-defined')}</bdi>
        </span>
      );
    case 'expiry':
      return summary ? null : (
        <bdi>
          {valueOrEmpty(inventoryExpiry(line) ? formats.date(inventoryExpiry(line) ?? '') : null)}
        </bdi>
      );
    case 'stock':
      return (
        <bdi dir="ltr">
          {valueOrEmpty(
            formats.quantity(
              total((item) => item.stockOnHand),
              line.orderable.netContent,
              editor.unit,
            ),
          )}
        </bdi>
      );
    case 'count':
      if (!summary)
        return (
          <InventoryCount
            editor={editor}
            line={line}
            label={label(t('physical-inventory.current-stock'))}
            invalid={Boolean(error)}
            error={error === UNACCOUNTED_ERROR ? null : error}
            errorId={errorId}
            describedBy={error === UNACCOUNTED_ERROR ? unaccountedErrorId : undefined}
          />
        );
      return (
        <bdi dir="ltr">
          {valueOrEmpty(
            formats.quantity(
              total((item) => toOptionalWholeNumber(item.quantity.doses)),
              line.orderable.netContent,
              editor.unit,
            ),
          )}
        </bdi>
      );
    case 'unaccounted': {
      if (summary) return null;
      const value = (
        <bdi dir="ltr">
          {valueOrEmpty(
            formats.quantity(unaccounted(line), line.orderable.netContent, editor.unit),
          )}
        </bdi>
      );
      if (!unaccountedInvalid(line, editor)) return <div>{value}</div>;
      return (
        <Tooltip
          open={(countFocused && !unaccountedDismissed) || unaccountedOpen}
          onOpenChange={(open, details) => {
            setUnaccountedOpen(open);
            if (details.reason === 'escape-key') setUnaccountedDismissed(true);
          }}
          triggerId={`${unaccountedErrorId}-trigger`}
        >
          <TooltipTrigger
            id={`${unaccountedErrorId}-trigger`}
            render={<div className="flex items-center justify-between gap-2" />}
          >
            {value}
            <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
          </TooltipTrigger>
          <TooltipContent role="tooltip">
            {t('physical-inventory.unaccounted-error')}
          </TooltipContent>
          <HiddenFromView>
            <p id={unaccountedErrorId}>{t('physical-inventory.unaccounted-error')}</p>
          </HiddenFromView>
        </Tooltip>
      );
    }
    case 'reasons': {
      const discrepancy = !summary && unaccountedInvalid(line, editor);
      if (!summary)
        return (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={`${
              line.stockAdjustments.length === 0
                ? t('physical-inventory.add-reasons')
                : line.stockAdjustments.length === 1
                  ? (line.stockAdjustments[0].reason.name ?? line.stockAdjustments[0].reason.id)
                  : t('physical-inventory.reason-count', { count: line.stockAdjustments.length })
            } ${label(t('physical-inventory.reasons'))}`}
            aria-invalid={discrepancy || undefined}
            aria-describedby={discrepancy ? unaccountedErrorId : undefined}
            disabled={editor.pending || !line.quantity.doses.trim()}
            onClick={() => editor.onReasons(line)}
          >
            {line.stockAdjustments.length === 0 ? (
              <PlusIcon data-icon="inline-start" />
            ) : (
              <PencilIcon data-icon="inline-start" />
            )}
            <span
              className={cards ? 'min-w-0 wrap-anywhere whitespace-normal' : 'whitespace-nowrap'}
            >
              {line.stockAdjustments.length === 0
                ? t('physical-inventory.add-reasons')
                : line.stockAdjustments.length === 1
                  ? (line.stockAdjustments[0].reason.name ?? line.stockAdjustments[0].reason.id)
                  : t('physical-inventory.reason-count', { count: line.stockAdjustments.length })}
            </span>
          </Button>
        );
      return null;
    }
    case 'actions':
      if (summary || (!line.justAdded && !canDeactivateInventoryLine(line, true))) return null;
      if (cards)
        return (
          <CardActions
            label={t('card-actions.actions-for', { name: row })}
            actions={[
              line.justAdded
                ? {
                    id: 'delete',
                    icon: <Trash2Icon />,
                    label: t('physical-inventory.delete-row'),
                    name: label(t('physical-inventory.delete-row')),
                    destructive: true,
                    disabled: editor.pending,
                    onSelect: () => editor.onRemove(line),
                  }
                : {
                    id: 'deactivate',
                    icon: <ArchiveXIcon />,
                    label: t('physical-inventory.deactivate'),
                    name: label(t('physical-inventory.deactivate')),
                    disabled: editor.pending || !editor.online,
                    focusableWhenDisabled: !editor.online,
                    onSelect: () => editor.onDeactivate(line),
                  },
            ]}
          />
        );
      return (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant={line.justAdded ? 'destructive-ghost' : 'ghost'}
                size="icon-sm"
                aria-label={label(
                  t(
                    line.justAdded
                      ? 'physical-inventory.delete-row'
                      : 'physical-inventory.deactivate',
                  ),
                )}
                disabled={editor.pending || (!line.justAdded && !editor.online)}
                focusableWhenDisabled={!line.justAdded && !editor.online}
                onClick={() => (line.justAdded ? editor.onRemove(line) : editor.onDeactivate(line))}
              />
            }
          >
            {line.justAdded ? <Trash2Icon /> : <ArchiveXIcon />}
          </TooltipTrigger>
          <TooltipContent>
            {t(line.justAdded ? 'physical-inventory.delete-row' : 'physical-inventory.deactivate')}
          </TooltipContent>
        </Tooltip>
      );
    case 'vvm':
      if (!summary && line.orderable.extraData?.useVVM === 'true')
        return (
          <div className="w-full">
            <editor.form.AppField name={`lines.${line.key}.vvmStatus`}>
              {(field) => (
                <field.SelectField
                  layout="inline"
                  label={label(t('stock-events.vvm-status'))}
                  disabled={editor.pending}
                  items={vvmItems(t)}
                />
              )}
            </editor.form.AppField>
          </div>
        );
      return cards ? EMPTY_VALUE : null;
  }
}

function InventoryQuantityInputs({
  editor,
  line,
  label,
  invalid,
  error,
  errorId,
  describedBy,
}: {
  editor: InventoryGridEditor;
  line: InventoryLine;
  label: string;
  invalid: boolean;
  error: string | null;
  errorId: string;
  describedBy?: string;
}) {
  const field = useFieldContext<QuantityValue>();
  const { t } = useTranslation();
  const [errorOpen, setErrorOpen] = useState(false);
  const parts = editor.unit === 'DOSES' ? (['doses'] as const) : (['packs', 'remainder'] as const);
  return (
    <div data-inventory-key={line.key} className="w-full">
      <Field data-invalid={invalid} spacing="tight">
        <Tooltip
          disabled={!error}
          triggerId={`${errorId}-trigger`}
          open={Boolean(error) && errorOpen}
          onOpenChange={setErrorOpen}
        >
          <TooltipTrigger
            id={`${errorId}-trigger`}
            render={<div className="flex w-full min-w-0 items-center gap-1" dir="ltr" />}
            tabIndex={-1}
            onFocusCapture={() => setErrorOpen(true)}
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setErrorOpen(false);
            }}
          >
            {parts.map((part, index) => (
              <Fragment key={part}>
                {index === 1 && (
                  <span aria-hidden="true" className="shrink-0 whitespace-nowrap">
                    ( +
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <Input
                    controlSize="sm"
                    sizing="minimum"
                    aria-label={
                      parts.length === 1
                        ? label
                        : `${label} ${t(part === 'packs' ? 'quantity-unit.packs' : 'quantity-unit.doses')}`
                    }
                    inputMode="numeric"
                    dir="ltr"
                    placeholder={t(
                      part === 'packs' ? 'quantity-unit.packs' : 'quantity-unit.doses',
                    )}
                    value={field.state.value[part]}
                    disabled={editor.pending}
                    aria-invalid={invalid}
                    aria-describedby={error ? errorId : describedBy}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      editor.onCounted(line.key);
                      field.handleChange(
                        updateQuantityValue(
                          field.state.value,
                          part,
                          toLatinDigits(event.target.value).replace(/[^0-9]/g, ''),
                          line.orderable.netContent,
                        ),
                      );
                    }}
                  />
                </div>
                {index === 1 && (
                  <span aria-hidden="true" className="shrink-0">
                    )
                  </span>
                )}
              </Fragment>
            ))}
          </TooltipTrigger>
          <TooltipContent id={`${errorId}-tooltip`} role="tooltip">
            {error && t(error as 'stock-events.required')}
          </TooltipContent>
        </Tooltip>
        {error && (
          <HiddenFromView>
            <p id={errorId}>{t(error as 'stock-events.required')}</p>
          </HiddenFromView>
        )}
      </Field>
    </div>
  );
}

function InventoryCount(props: Parameters<typeof InventoryQuantityInputs>[0]) {
  const { editor, line } = props;
  return (
    <editor.form.AppField name={`lines.${line.key}.quantity`}>
      {() => <InventoryQuantityInputs {...props} />}
    </editor.form.AppField>
  );
}
