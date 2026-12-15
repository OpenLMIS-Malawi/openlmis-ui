import type { ParseKeys } from 'i18next';
import { CircleAlertIcon, EyeIcon, SquarePenIcon, TriangleAlertIcon } from 'lucide-react';
import { type ComponentProps, memo, type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FlagBadge } from '@/components/shared/flag-badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { productLabel } from '@/features/reference-data/lib/products';
import {
  RequisitionInput,
  requisitionErrorMessage,
} from '@/features/requisitions/components/requisition-input';
import { formatCurrency } from '@/features/requisitions/lib/currency';
import type { LineDraft } from '@/features/requisitions/lib/draft';
import type { RequisitionLine } from '@/features/requisitions/lib/lines';
import { requisitionProductName } from '@/features/requisitions/lib/malawi-product-name';
import { PATIENT_QUANTITY_COLUMNS } from '@/features/requisitions/lib/patients';
import type { RequisitionLineItem } from '@/features/requisitions/lib/requisition';
import type {
  GridCellContext,
  GridEditing,
  GridModel,
} from '@/features/requisitions/lib/requisition-grid-types';
import type { GridColumn } from '@/features/requisitions/lib/template';
import { balanceDifference } from '@/features/requisitions/lib/validation';
import { EMPTY_VALUE, tableValue } from '@/lib/empty-value';
import { cardQuantity, type QuantityUnit } from '@/lib/quantity';

export const RequisitionLineCell = memo(
  function RequisitionLineCell({
    column,
    model,
    context,
    shortfall,
    editing,
    error,
  }: {
    column: GridColumn;
    model: GridModel;
    context: GridCellContext;
    shortfall: boolean;
    editing?: GridEditing;
    error?: ParseKeys;
  }) {
    return editing ? (
      <RequisitionEditCell
        column={column}
        model={model}
        stockBased={context.stockBased}
        formatter={context.formatter}
        editing={editing}
        unit={context.unit}
        error={error}
        cards={context.cards}
        onAdjustments={context.onAdjustments}
      >
        {column.kind === 'adjustments' &&
        editing.editable &&
        editing.editableColumns.includes(column.name) &&
        !context.stockBased ? (
          cardQuantity(
            model.line.totalLossesAndAdjustments ?? 0,
            model.product?.netContent,
            context.unit,
            undefined,
            context.formatter,
          )
        ) : (
          <RequisitionReadCell
            column={column}
            model={model}
            context={context}
            shortfall={shortfall}
          />
        )}
      </RequisitionEditCell>
    ) : (
      renderValue(column, model, context, shortfall)
    );
  },
  (previous, next) => {
    if (
      previous.column !== next.column ||
      previous.context !== next.context ||
      previous.shortfall !== next.shortfall ||
      previous.editing !== next.editing ||
      previous.error !== next.error
    )
      return false;
    const { column, editing } = next;
    if (
      editing &&
      (editing.editableColumns.includes(column.name) ||
        column.kind === 'skip' ||
        column.kind === 'adjustments')
    )
      return previous.model === next.model;
    const a = previous.model;
    const b = next.model;
    return (
      a.line.id === b.line.id &&
      a.product === b.product &&
      a.line.patientQuantitiesNotAvailable === b.line.patientQuantitiesNotAvailable &&
      a.line[column.name as keyof RequisitionLineItem] ===
        b.line[column.name as keyof RequisitionLineItem]
    );
  },
);

function RequisitionReadCell({
  column,
  model,
  context,
  shortfall,
}: {
  column: GridColumn;
  model: GridModel;
  context: GridCellContext;
  shortfall: boolean;
}) {
  return renderValue(column, model, context, shortfall);
}

export function renderValue(
  column: GridColumn,
  model: RequisitionLine,
  context: GridCellContext,
  shortfall: boolean,
) {
  const { line, product } = model;
  const value = line[column.name as keyof RequisitionLineItem];
  if (
    line.patientQuantitiesNotAvailable &&
    (PATIENT_QUANTITY_COLUMNS as readonly string[]).includes(column.name)
  )
    return context.unavailable;
  switch (column.kind) {
    case 'product':
      return column.name === 'orderable.productCode' ? (
        (product?.productCode ?? null)
      ) : product ? (
        <bdi
          title={requisitionProductName(product) ?? undefined}
          className={context.cards ? undefined : 'line-clamp-3 max-w-96 whitespace-normal'}
        >
          {context.cards
            ? `${requisitionProductName(product) || productLabel(product)} (${product.productCode})`
            : requisitionProductName(product)}
        </bdi>
      ) : null;
    case 'packSize':
      return product?.netContent == null ? null : context.formatter.format(product.netContent);
    case 'unit':
      return tableValue(product?.dispensable?.displayUnit);
    case 'skip':
      return context.cards ? (
        <FlagBadge value={!!line.skipped} trueLabel={context.yes} falseLabel={context.no} />
      ) : (
        <div className="flex justify-center">
          <SkipCheckbox
            disabled
            checked={!!line.skipped}
            aria-label={`${column.label}: ${requisitionProductName(product) ?? product?.productCode ?? ''}`}
          />
        </div>
      );
    case 'currency':
      return formatCurrency(value as number | null | undefined, context.currency);
    case 'text':
      return tableValue(value as string | null | undefined);
    default: {
      const number = value as number | null | undefined;
      const text =
        column.convertsToPacks || column.kind === 'supplyingStock'
          ? cardQuantity(number, product?.netContent, context.unit, undefined, context.formatter)
          : number == null
            ? null
            : context.formatter.format(number);
      const quantity =
        text != null &&
        context.unit === 'PACKS' &&
        (column.convertsToPacks || column.kind === 'supplyingStock') ? (
          <bdi dir="ltr">{text}</bdi>
        ) : (
          text
        );
      return column.kind === 'adjustments' && !context.stockBased && text != null ? (
        <AdjustmentsCell
          mode="view"
          cards={context.cards}
          name={`${column.label}: ${text}, ${requisitionProductName(product) ?? product?.productCode ?? ''}`}
          onOpen={() => context.onAdjustments(line.id)}
        >
          {quantity}
        </AdjustmentsCell>
      ) : column.kind === 'supplyingStock' && shortfall ? (
        <span className="inline-flex items-center gap-1">
          {quantity ?? (context.cards ? EMPTY_VALUE : null)}
          <TriangleAlertIcon aria-hidden className="size-4 text-warning" />
          <span className="sr-only">{context.shortfallLabel}</span>
        </span>
      ) : (
        quantity
      );
    }
  }
}

function RequisitionEditCell({
  column,
  model,
  stockBased,
  formatter,
  editing,
  unit,
  error,
  cards,
  children,
  onAdjustments,
}: {
  column: GridColumn;
  model: GridModel;
  stockBased: boolean;
  formatter: Intl.NumberFormat;
  editing: GridEditing;
  unit: QuantityUnit;
  error?: ParseKeys;
  cards?: boolean;
  children?: ReactNode;
  onAdjustments: (id: string) => void;
}) {
  const { editor } = editing;
  const id = model.line.id;
  const rowLabel = `${requisitionProductName(model.product) ?? ''} (${model.product?.productCode ?? id})`;
  const label = `${column.label}: ${rowLabel}`;
  const difference =
    error === 'requisitions.edit.validation.balance' &&
    (column.name === 'stockOnHand' || column.name === 'totalConsumedQuantity')
      ? balanceDifference(model.line)
      : undefined;
  const field = column.name as keyof LineDraft;
  const draft = editor.draft.lines[id];
  const value = String(
    (draft && Object.hasOwn(draft, field) ? draft[field] : model.line[field]) ?? '',
  );
  const quantity = column.kind === 'quantity';
  const name = `${quantity ? 'quantities' : 'texts'}.${id}:${column.name}` as const;
  const input =
    editing.editable &&
    editing.editableColumns.includes(column.name) &&
    ['quantity', 'count', 'text'].includes(column.kind);
  if (editing.editable && column.kind === 'skip') {
    const checkbox = (
      <SkipCheckbox
        surface={cards ? 'background' : 'default'}
        checked={!!model.line.skipped}
        disabled={editing.pending || !editing.skipLines || (!model.line.skipped && !model.canSkip)}
        aria-label={label}
        onCheckedChange={(skipped) => editor.setLine(id, { skipped })}
      />
    );
    return cards ? checkbox : <div className="flex justify-center">{checkbox}</div>;
  }
  if (input)
    return (
      <div className={cards ? 'w-full min-w-0' : 'w-full min-w-20 whitespace-normal'}>
        <RequisitionInput
          name={name}
          label={label}
          value={value}
          kind={column.kind as 'quantity' | 'count' | 'text'}
          unit={unit}
          netContent={model.product?.netContent}
          cards={cards}
          disabled={editing.pending || !!model.line.skipped}
          error={error}
          difference={difference}
          maxLength={
            column.name === 'requestedQuantityExplanation'
              ? 255
              : column.name === 'remarks'
                ? 250
                : undefined
          }
          onChange={(value) => editor.setLine(id, { [column.name]: value } as LineDraft)}
        />
      </div>
    );
  if (
    editing.editable &&
    editing.editableColumns.includes(column.name) &&
    column.kind === 'adjustments' &&
    !stockBased
  )
    return (
      <AdjustmentsCell
        mode="edit"
        cards={cards}
        disabled={editing.pending || !!model.line.skipped}
        name={`${column.label}: ${cardQuantity(model.line.totalLossesAndAdjustments ?? 0, model.product?.netContent, unit, undefined, formatter)}, ${rowLabel}`}
        onOpen={() => onAdjustments(id)}
      >
        {children ?? '0'}
      </AdjustmentsCell>
    );
  return (
    <CalculatedError error={error} difference={difference}>
      {children ?? (cards ? EMPTY_VALUE : null)}
    </CalculatedError>
  );
}
function AdjustmentsCell({
  mode,
  cards = false,
  disabled = false,
  name,
  onOpen,
  children,
}: {
  mode: 'edit' | 'view';
  cards?: boolean;
  disabled?: boolean;
  name: string;
  onOpen: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const Icon = mode === 'edit' ? SquarePenIcon : EyeIcon;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={name}
            align={cards ? 'default' : 'between'}
            disabled={disabled}
            size="sm"
            variant="ghost"
            width={cards ? 'default' : 'full'}
            onClick={onOpen}
          />
        }
      >
        <Icon />
        <span className={cards ? 'font-medium tabular-nums' : 'tabular-nums'}>{children}</span>
      </TooltipTrigger>
      <TooltipContent>
        {t(mode === 'edit' ? 'requisitions.adjustments.edit' : 'requisitions.adjustments.view')}
      </TooltipContent>
    </Tooltip>
  );
}
function CalculatedError({
  error,
  difference,
  children,
}: {
  error?: ParseKeys;
  difference?: number;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  if (!error) return children;
  const message = requisitionErrorMessage(t, error, difference);
  return (
    <span className="inline-flex items-center gap-1 text-destructive">
      {children}
      <Tooltip>
        <TooltipTrigger render={<Button variant="ghost" size="icon-xs" aria-label={message} />}>
          <CircleAlertIcon className="size-4" aria-hidden />
        </TooltipTrigger>
        <TooltipContent>{message}</TooltipContent>
      </Tooltip>
    </span>
  );
}

function SkipCheckbox({ 'aria-label': label, ...props }: ComponentProps<typeof Checkbox>) {
  const id = useId();
  return (
    <>
      <span id={id} className="sr-only">
        {label}
      </span>
      <Checkbox {...props} aria-labelledby={id} />
    </>
  );
}
