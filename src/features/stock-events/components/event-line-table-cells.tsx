import { useStore } from '@tanstack/react-form';
import type { ParseKeys } from 'i18next';
import { CircleAlertIcon, Trash2Icon } from 'lucide-react';
import { memo, useEffect, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { CardActions } from '@/components/display/card-actions';
import { formatDateValue } from '@/components/form/date-value';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { ValidAssignment } from '@/components/valid-assignments/types';
import { productLabel } from '@/features/reference-data/lib/products';
import type { Reason } from '@/features/reference-data/lib/types';
import type { CellId } from '@/features/stock-events/components/event-line-table-columns';
import { ProductName } from '@/features/stock-events/components/product-name';
import type { EventForm } from '@/features/stock-events/hooks/use-event-form';
import {
  allowsEventCounterpartyComments,
  allowsEventReasonComments,
  changeEventCounterparty,
  changeEventReason,
  type EventLine,
  isNewLot,
} from '@/features/stock-events/lib/event-form';
import {
  COUNTERPARTY,
  type ConfiguredEventKind,
  EVENT_KINDS,
} from '@/features/stock-events/lib/event-kinds';
import { orEmpty, tableValue } from '@/lib/empty-value';
import { cardQuantity, type QuantityUnit } from '@/lib/quantity';
import { cn } from '@/lib/utils';
import { vvmItems } from '@/lib/vvm';
import { toLatinDigits, toWholeNumber } from '@/lib/whole-number';

export const NO_ASSIGNMENTS: readonly ValidAssignment[] = [];

export type CellProps = {
  kind: ConfiguredEventKind;
  reasonRequired: boolean;
  compactSelects: boolean;
  cards?: boolean;
  id: CellId;
  index: number;
  line: EventLine;
  form: EventForm;
  reasons: readonly Reason[];
  assignments?: readonly ValidAssignment[];
  unit: QuantityUnit;
  today: string;
  disabled: boolean;
  onRemove: (key: string) => void;
  onEditLot?: (line: EventLine) => void;
};

const revalidating = new WeakSet<EventForm>();

function revalidateMountedFields(form: EventForm) {
  if (!form.state.submissionAttempts || revalidating.has(form)) return;
  revalidating.add(form);
  queueMicrotask(() => {
    revalidating.delete(form);
    void form.validate('change');
  });
}

export const LineCell = memo(function LineCell({
  kind,
  reasonRequired,
  compactSelects,
  cards = false,
  id,
  index,
  line,
  form,
  reasons,
  assignments = NO_ASSIGNMENTS,
  unit,
  today,
  disabled,
  onRemove,
  onEditLot,
}: CellProps) {
  const { t, i18n } = useTranslation();
  useEffect(() => revalidateMountedFields(form), [form]);
  const name = line.orderable.fullProductName || line.orderable.productCode;
  const product = productLabel(line.orderable);
  const lotLabel =
    line.lot?.lotCode ??
    t(line.productHasLots ? 'stock-events.no-batch-defined' : 'stock-events.no-batch-for-product');
  const row = t('stock-events.row-identity', { product: name, lot: lotLabel, position: index + 1 });
  const label = (key: ParseKeys) => t('stock-events.field-of', { field: t(key), row });
  const config = EVENT_KINDS[kind];
  const side = config.counterparty;
  const counterparty = COUNTERPARTY[side === 'none' ? 'destination' : side];
  const reason = reasons.find((item) => item.id === line.reasonId);
  const measured = !cards && EVENT_KINDS[kind].columnFit === 'measured';
  const value = cards ? orEmpty : tableValue;
  switch (id) {
    case 'productCode':
      return <bdi>{line.orderable.productCode}</bdi>;
    case 'product':
      return (
        <StockProblemNote line={line}>
          <ProductName label={product} width={measured ? 'compact' : 'default'} />
        </StockProblemNote>
      );
    case 'packSize':
      return (
        <bdi className="tabular-nums" dir="ltr">
          {value(
            line.netContent == null
              ? null
              : new Intl.NumberFormat(i18n.language).format(line.netContent),
          )}
        </bdi>
      );
    case 'lotCode':
      return isNewLot(line.lot) ? (
        <Button
          aria-label={t('stock-events.edit-lot', { row })}
          disabled={disabled}
          onClick={() => onEditLot?.(line)}
          padding="none"
          size="sm"
          type="button"
          variant="link"
        >
          <bdi>{line.lot.lotCode}</bdi>
        </Button>
      ) : (
        <bdi>{lotLabel}</bdi>
      );
    case 'expiry':
      return (
        <bdi>
          {value(
            line.lot?.expirationDate
              ? formatDateValue(line.lot.expirationDate, i18n.language)
              : null,
          )}
        </bdi>
      );
    case 'stockOnHand':
      return (
        <bdi className="whitespace-nowrap tabular-nums" dir="ltr">
          {value(cardQuantity(line.stockOnHand, line.netContent, unit, i18n.language))}
        </bdi>
      );
    case 'destination':
      return (
        <div
          className={
            compactSelects ? 'w-full whitespace-normal' : 'w-full whitespace-normal break-words'
          }
        >
          <div className="w-full contain-inline-size">
            <form.AppField
              name={`lines[${index}].counterparty`}
              listeners={{
                onChange: ({ value }) => {
                  const next = changeEventCounterparty(line, value ?? '');
                  if (value == null) form.setFieldValue(`lines[${index}].counterparty`, '');
                  if (next !== line)
                    form.setFieldValue(
                      `lines[${index}].counterpartyComments`,
                      next.counterpartyComments,
                    );
                },
              }}
            >
              {(field) => (
                <field.SelectField
                  disabled={disabled}
                  required
                  items={[
                    { value: '', label: t('stock-events.select-option') },
                    ...assignments.map((item) => ({ value: item.id, label: item.name ?? '' })),
                  ]}
                  wrap={cards ? 'wrap' : compactSelects ? 'two-lines' : 'nowrap'}
                  label={label(counterparty.column)}
                  layout="inline"
                  hideErrors
                  size="sm"
                />
              )}
            </form.AppField>
          </div>
        </div>
      );
    case 'destinationComments':
      return allowsEventCounterpartyComments(
        config,
        assignments.find((item) => item.id === line.counterparty),
      ) ? (
        <div
          className={cn(
            'w-full contain-inline-size whitespace-normal break-words',
            cards ? 'min-w-0' : measured ? 'min-w-28' : 'min-w-32',
          )}
        >
          <form.AppField name={`lines[${index}].counterpartyComments`}>
            {(field) => (
              <field.TextareaField
                disabled={disabled}
                dir="auto"
                label={label(counterparty.editorComments)}
                layout="inline"
                hideErrors
                maxLength={255}
              />
            )}
          </form.AppField>
        </div>
      ) : null;
    case 'reason':
      return (
        <div
          className={cn(
            'w-full whitespace-normal',
            cards ? 'min-w-0' : !compactSelects && !measured && 'min-w-28',
            !cards && !compactSelects && 'break-words',
          )}
        >
          <div className="w-full contain-inline-size">
            <form.AppField
              name={`lines[${index}].reasonId`}
              listeners={{
                onChange: ({ value }) => {
                  const next = changeEventReason(line, value);
                  if (next !== line)
                    form.setFieldValue(`lines[${index}].reasonFreeText`, next.reasonFreeText);
                },
              }}
            >
              {(field) => (
                <field.SelectField
                  disabled={disabled || EVENT_KINDS[kind].lockedDefaultReason}
                  items={[
                    ...(!reasonRequired
                      ? [{ value: '', label: t('stock-events.select-option') }]
                      : []),
                    ...reasons.map((item) => ({ value: item.id, label: item.name })),
                  ]}
                  label={label('stock-events.reason')}
                  layout="inline"
                  hideErrors
                  required={reasonRequired}
                  size="sm"
                  wrap={compactSelects ? 'two-lines' : measured ? 'nowrap' : 'wrap'}
                />
              )}
            </form.AppField>
          </div>
        </div>
      );
    case 'comments':
      return allowsEventReasonComments(config, reason) ? (
        <div
          className={cn(
            'w-full contain-inline-size whitespace-normal break-words',
            cards ? 'min-w-0' : measured ? 'min-w-28' : 'min-w-32',
          )}
        >
          <form.AppField name={`lines[${index}].reasonFreeText`}>
            {(field) => (
              <field.TextareaField
                disabled={disabled}
                dir="auto"
                label={label(EVENT_KINDS[kind].copy.reasonComments)}
                layout="inline"
                hideErrors
              />
            )}
          </form.AppField>
        </div>
      ) : null;
    case 'quantity':
      return (
        <div
          className={cn(
            'w-full contain-inline-size whitespace-normal break-words',
            cards ? 'min-w-0' : !measured && (unit === 'PACKS' ? 'min-w-28' : 'min-w-20'),
          )}
        >
          <form.AppField name={`lines[${index}].quantity`}>
            {(field) => (
              <field.QuantityField
                disabled={disabled}
                dosesLabel={t('quantity-unit.doses')}
                packsLabel={t('quantity-unit.packs')}
                label={label('stock-events.quantity')}
                layout="inline"
                hideErrors
                sizing={measured ? 'minimum' : cards && unit === 'PACKS' ? 'fill' : 'full'}
                notation={cards ? 'plus' : 'brackets'}
                netContent={line.netContent}
                unit={unit}
                required
              />
            )}
          </form.AppField>
        </div>
      );
    case 'total':
      return (
        <EventLineTotal form={form} index={index} netContent={line.netContent} cards={cards} />
      );
    case 'vvm':
      return line.useVVM ? (
        <div className="w-full whitespace-normal break-words">
          <div className={cn('w-full contain-inline-size', cards ? 'min-w-0' : 'min-w-24')}>
            <form.AppField name={`lines[${index}].vvmStatus`}>
              {(field) => (
                <field.SelectField
                  disabled={disabled}
                  label={label('stock-events.vvm-status')}
                  size="sm"
                  layout="inline"
                  hideErrors
                  items={vvmItems(t)}
                />
              )}
            </form.AppField>
          </div>
        </div>
      ) : null;
    case 'date':
      return (
        <div className="w-full whitespace-normal break-words">
          <div
            className={cn(
              'w-full contain-inline-size',
              cards ? 'min-w-0' : measured ? 'min-w-28' : 'min-w-32',
            )}
          >
            <form.AppField name={`lines[${index}].occurredDate`}>
              {(field) => (
                <field.DateField
                  disabled={disabled}
                  label={label('stock-events.date')}
                  latest={today}
                  layout="inline"
                  hideErrors
                  required
                />
              )}
            </form.AppField>
          </div>
        </div>
      );
    case 'actions':
      if (cards)
        return (
          <CardActions
            label={t('card-actions.actions-for', { name: row })}
            actions={[
              {
                id: 'remove',
                icon: <Trash2Icon />,
                label: t('stock-events.remove'),
                name: t('stock-events.field-of', { field: t('stock-events.remove'), row }),
                destructive: true,
                disabled,
                data: { 'data-line-actions': line.key },
                onSelect: () => onRemove(line.key),
              },
            ]}
          />
        );
      return (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label={t('stock-events.field-of', { field: t('stock-events.remove'), row })}
                data-line-actions={line.key}
                disabled={disabled}
                onClick={() => onRemove(line.key)}
                size="icon-sm"
                type="button"
                variant="destructive-ghost"
              />
            }
          >
            <Trash2Icon />
          </TooltipTrigger>
          <TooltipContent>{t('stock-events.remove')}</TooltipContent>
        </Tooltip>
      );
  }
});

function EventLineTotal({
  form,
  index,
  netContent,
  cards,
}: {
  form: EventForm;
  index: number;
  netContent: EventLine['netContent'];
  cards: boolean;
}) {
  const { i18n } = useTranslation();
  const doses = useStore(form.store, (state) => state.values.lines[index]?.quantity.doses ?? '');
  const value = cards ? orEmpty : tableValue;
  return (
    <bdi className="tabular-nums" dir="ltr">
      {value(
        cardQuantity(
          /^[0-9]+$/.test(toLatinDigits(doses.trim())) ? toWholeNumber(doses) : null,
          netContent,
          'DOSES',
          i18n.language,
        ),
      )}
    </bdi>
  );
}

export function StockProblemNote({
  line,
  children,
}: {
  line: EventLine;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const descriptionId = useId();
  if (!line.stockProblem) return children;
  return (
    <div
      className="min-w-0"
      role="note"
      aria-label={productLabel(line.orderable)}
      aria-describedby={descriptionId}
    >
      {children}
      <p
        id={descriptionId}
        className="flex items-start gap-1 text-destructive text-xs whitespace-normal"
      >
        <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
        {t('stock-events.draft-stock-unavailable')}
      </p>
    </div>
  );
}
