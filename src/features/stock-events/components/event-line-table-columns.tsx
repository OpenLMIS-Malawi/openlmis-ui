import { createColumnHelper } from '@tanstack/react-table';
import type { ParseKeys, TFunction } from 'i18next';
import type { RefObject } from 'react';
import { useMemo } from 'react';
import { type DataTableFeatures, DataTableHeaderLabel } from '@/components/data-table/data-table';
import { QuantityHeaderSizer } from '@/components/display/quantity-header-sizer';
import {
  type CellProps,
  LineCell,
  NO_ASSIGNMENTS,
} from '@/features/stock-events/components/event-line-table-cells';
import {
  DateSizer,
  ExpirySizer,
  LabelSizer,
} from '@/features/stock-events/components/event-line-table-sizing';
import type { EventLine } from '@/features/stock-events/lib/event-form';
import {
  COUNTERPARTY,
  type ConfiguredEventKind,
  EVENT_KINDS,
  type EventKindConfig,
} from '@/features/stock-events/lib/event-kinds';

export const COLUMNS = [
  ['productCode', 'stock-events.product-code'],
  ['product', 'stock-events.product'],
  ['packSize', 'stock-events.pack-size'],
  ['lotCode', 'stock-events.lot-code'],
  ['expiry', 'stock-events.expiry-date'],
  ['stockOnHand', 'stock-events.stock-on-hand'],
  ['destination', 'stock-events.issue-to'],
  ['destinationComments', 'stock-events.destination-comments'],
  ['reason', 'stock-events.reason'],
  ['comments', 'stock-events.reason-comments'],
  ['quantity', 'stock-events.quantity'],
  ['total', 'stock-events.total-quantity'],
  ['vvm', 'stock-events.vvm-status'],
  ['date', 'stock-events.date'],
  ['actions', 'stock-events.actions'],
] as const;

export type CellId = (typeof COLUMNS)[number][0];

export const EVENT_HIDEABLE_COLUMNS = [
  { id: 'productCode', labelKey: 'stock-events.product-code', hideBelow: 1500 },
  { id: 'packSize', labelKey: 'stock-events.pack-size', hideBelow: 1400 },
  { id: 'expiry', labelKey: 'stock-events.expiry-date', hideBelow: 1250 },
  { id: 'total', labelKey: 'stock-events.total-quantity', hideBelow: 1150 },
] as const;

const MEASURED_HIDEABLE_COLUMNS = [
  { id: 'productCode', labelKey: 'stock-events.product-code' },
  { id: 'packSize', labelKey: 'stock-events.pack-size' },
  { id: 'total', labelKey: 'stock-events.total-quantity' },
  { id: 'expiry', labelKey: 'stock-events.expiry-date' },
] as const;

export function eventHideableColumns(kind: ConfiguredEventKind) {
  return EVENT_KINDS[kind].columnFit === 'measured'
    ? MEASURED_HIDEABLE_COLUMNS
    : EVENT_HIDEABLE_COLUMNS;
}

export function eventFitColumns(kind: ConfiguredEventKind) {
  const keep: EventKindConfig['measuredFitKeep'] = EVENT_KINDS[kind].measuredFitKeep;
  return eventHideableColumns(kind).filter(({ id }) => !keep.includes(id));
}

export function usesCompactEventColumns(kind: ConfiguredEventKind, width?: number) {
  const minimum = EVENT_KINDS[kind].twoLineSelectMinWidth;
  return minimum !== null && width !== undefined && width >= minimum;
}

export function columnLabel(id: CellId, key: ParseKeys, config: EventKindConfig): ParseKeys {
  const side = config.counterparty;
  if (id === 'comments') return config.copy.reasonComments;
  if (side === 'none') return key;
  if (id === 'destination') return COUNTERPARTY[side].column;
  if (id === 'destinationComments') return COUNTERPARTY[side].editorComments;
  return key;
}

const helper = createColumnHelper<DataTableFeatures, EventLine>();

type ColumnProps = Omit<CellProps, 'id' | 'index' | 'line' | 'cards' | 'compactSelects'>;

export function useEventLineColumns(
  cellProps: ColumnProps,
  t: TFunction,
  language: string,
  containerWidth: number | undefined,
  lineIndex: RefObject<Map<string, number>>,
) {
  const {
    kind,
    reasonRequired,
    form,
    reasons,
    assignments = NO_ASSIGNMENTS,
    unit,
    today,
    disabled,
    onRemove,
    onEditLot,
  } = cellProps;
  const config = EVENT_KINDS[kind];
  const measured = config.columnFit === 'measured';
  const compactSelects = usesCompactEventColumns(kind, containerWidth);
  const year = today.slice(0, 4) || String(new Date().getFullYear());
  return useMemo(() => {
    const rowProps = {
      kind,
      reasonRequired,
      form,
      reasons,
      assignments,
      unit,
      today,
      disabled,
      onRemove,
      onEditLot,
    };
    return helper.columns(
      COLUMNS.filter(
        ([id]) =>
          (config.counterparty !== 'none' ||
            (id !== 'destination' && id !== 'destinationComments')) &&
          (id !== 'reason' || config.reasons !== null) &&
          (id !== 'comments' || config.reasonComments),
      ).map(([id, columnKey]) => {
        const key = columnLabel(id, columnKey, config);
        return helper.display({
          id,
          header: () => (
            <>
              <span className={id === 'actions' ? 'sr-only' : undefined}>
                <DataTableHeaderLabel>
                  {t(id === 'product' ? config.copy.product : key)}
                </DataTableHeaderLabel>
              </span>
              <div aria-hidden className="invisible h-0 overflow-hidden font-normal">
                {id === 'destination' && (
                  <LabelSizer
                    select
                    wrap={compactSelects ? 'two-lines' : 'nowrap'}
                    labels={[
                      t('stock-events.select-option'),
                      ...assignments.map((item) => item.name ?? ''),
                    ]}
                  />
                )}
                {id === 'reason' && (
                  <LabelSizer
                    select
                    wrap={compactSelects ? 'two-lines' : measured ? 'nowrap' : 'wrap'}
                    labels={[
                      ...(!reasonRequired ? [t('stock-events.select-option')] : []),
                      ...reasons.map((item) => item.name),
                    ]}
                  />
                )}
                {id === 'quantity' && (
                  <QuantityHeaderSizer unit={unit} sizing={measured ? 'minimum' : 'full-minimum'} />
                )}
                {measured && id === 'vvm' && (
                  <LabelSizer select labels={[t('vvm.none'), t('vvm.stage-1'), t('vvm.stage-2')]} />
                )}
                {id === 'product' && <div className={measured ? 'w-48' : 'w-28'} />}
                {id === 'lotCode' && (
                  <LabelSizer
                    labels={[
                      t('stock-events.no-batch-defined'),
                      t('stock-events.no-batch-for-product'),
                    ]}
                  />
                )}
                {id === 'expiry' && <ExpirySizer year={year} language={language} />}
                {(id === 'destinationComments' || id === 'comments') && (
                  <div className={measured ? 'w-28' : 'w-32'} />
                )}
                {!measured && id === 'quantity' && (
                  <div className={unit === 'PACKS' ? 'w-28' : 'w-20'} />
                )}
                {id === 'vvm' && <div className="w-24" />}
                {!measured && id === 'date' && <div className="w-32" />}
                {id === 'actions' && <div className="w-7" />}
                {measured && id === 'date' && <DateSizer />}
              </div>
            </>
          ),
          meta:
            id === 'actions'
              ? { className: 'w-10' }
              : id === 'quantity' && !measured
                ? { className: 'w-px' }
                : undefined,
          cell: ({ row }) => (
            <LineCell
              {...rowProps}
              compactSelects={compactSelects}
              id={id}
              index={lineIndex.current.get(row.original.key) ?? -1}
              line={row.original}
            />
          ),
        });
      }),
    );
  }, [
    kind,
    config,
    measured,
    compactSelects,
    reasonRequired,
    form,
    reasons,
    assignments,
    unit,
    today,
    year,
    disabled,
    onRemove,
    onEditLot,
    t,
    language,
    lineIndex,
  ]);
}
