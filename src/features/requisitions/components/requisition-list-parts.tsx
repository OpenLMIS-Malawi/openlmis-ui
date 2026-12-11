import type { HistoryState } from '@tanstack/react-router';
import { Link } from '@tanstack/react-router';
import type { RowData } from '@tanstack/react-table';
import type { ParseKeys, TFunction } from 'i18next';
import { ClipboardCheckIcon, EyeIcon, WifiOffIcon } from 'lucide-react';
import { type ReactNode, type Ref, use } from 'react';
import { useTranslation } from 'react-i18next';
import { useOfflineNavigation } from '@/components/app-shell/offline-navigation';
import {
  DataTable,
  type DataTableInstance,
  DataTableSkeleton,
} from '@/components/data-table/data-table';
import {
  type CardAction,
  CardActions,
  SecondaryRowActions,
  useInCards,
} from '@/components/display/card-actions';
import { TableCards, TableCardsSkeleton } from '@/components/display/table-cards';
import { WrappingCell } from '@/components/display/wrapping-cell';
import { formatDateValue, formatTimestamp } from '@/components/form/date-value';
import { FlagBadge } from '@/components/shared/flag-badge';
import { Button } from '@/components/ui/button';
import { RequisitionCopiesContext } from '@/features/requisitions/hooks/use-offline-copies';
import { returnState } from '@/features/requisitions/lib/requisition-return';
import type { RequisitionSearch } from '@/features/requisitions/lib/search-facilities';
import type { ApprovalListRow, RequisitionSearchResult } from '@/features/requisitions/lib/types';
import { tableValue } from '@/lib/empty-value';
import { useOnline } from '@/lib/online';
import { isSecureOrigin } from '@/lib/secure-context';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

type ListRecord = RequisitionSearchResult | Omit<ApprovalListRow, 'status'>;
export const requisitionRowLabel = (row: ListRecord, emergency: string) =>
  [
    row.program?.name,
    row.facility?.code,
    row.facility?.name,
    row.processingPeriod?.name,
    row.emergency ? emergency : '',
  ]
    .filter(Boolean)
    .join(' - ');
export const REQUISITION_LIST_COLUMNS = [
  ['program', 'requisitions.columns.program'],
  ['facility', 'requisitions.columns.facility'],
  ['period', 'requisitions.columns.period'],
  ['startDate', 'requisitions.columns.start-date'],
  ['endDate', 'requisitions.columns.end-date'],
] as const;
export const EMERGENCY_COLUMN = ['emergency', 'requisitions.columns.emergency'] as const;

export function hideableColumns<T extends readonly (readonly [string, ParseKeys])[]>(columns: T) {
  return columns
    .filter(([id]) => id !== 'program')
    .map(([id, labelKey]) => ({
      id,
      labelKey,
      ...((id === 'startDate' || id === 'endDate') && { hideBelow: 1024 }),
    }));
}
export function cardColumns<T extends readonly (readonly [string, ParseKeys])[]>(columns: T) {
  const ordered = [...columns];
  const facility = ordered.findIndex(([id]) => id === 'facility');
  const period = ordered.findIndex(([id]) => id === 'period');
  [ordered[facility], ordered[period]] = [ordered[period], ordered[facility]];
  return ordered;
}

export function requisitionListCell(
  id: string,
  record: ListRecord,
  language: string,
  timeZone: string,
  t: TFunction,
) {
  switch (id) {
    case 'program':
      return tableValue(record.program?.name) ? (
        <WrappingCell width="bounded">{record.program?.name}</WrappingCell>
      ) : null;
    case 'facility':
      return record.facility ? (
        <WrappingCell width="bounded">
          {[record.facility.code, record.facility.name].filter(Boolean).join(' - ')}
        </WrappingCell>
      ) : null;
    case 'period':
      return tableValue(record.processingPeriod?.name);
    case 'startDate':
    case 'endDate':
      return tableValue(formatDateValue(record.processingPeriod?.[id] ?? '', language));
    case 'createdDate':
      return tableValue(
        formatTimestamp('createdDate' in record ? record.createdDate : undefined, language, {
          timeZone,
        }),
      );
    case 'submittedDate':
    case 'authorizedDate':
      return 'extraData' in record && record.extraData?.originalRequisition
        ? t('requisitions.approve.not-applicable')
        : tableValue(
            formatTimestamp(
              'statusChanges' in record
                ? record.statusChanges?.[id === 'submittedDate' ? 'SUBMITTED' : 'AUTHORIZED']
                    ?.changeDate
                : undefined,
              language,
              { timeZone },
            ),
          );
    case 'emergency':
      return (
        <FlagBadge
          value={record.emergency}
          trueLabel={t('requisitions.yes')}
          falseLabel={t('requisitions.no')}
        />
      );
  }
}

export function ViewRequisition({
  record,
  linkProps,
  disabled,
  list,
  includeFacility = false,
  actions = [],
}: {
  record: ListRecord;
  linkProps: { search: RequisitionSearch } | { state: HistoryState };
  disabled: boolean;
  list: 'search' | 'approval';
  includeFacility?: boolean;
  actions?: CardAction[];
}) {
  const { t } = useTranslation();
  const cards = useInCards();
  const online = useOnline();
  const offline = useOfflineNavigation();
  const copy = use(RequisitionCopiesContext)?.find((copy) => copy.id === record.id);
  const unavailable = !online && !copy?.single;
  const label = t(
    list === 'search' ? 'requisitions.view.search-action' : 'requisitions.view.action',
  );
  const name = t(
    list === 'search' ? 'requisitions.view.search-action-name' : 'requisitions.view.action-name',
    {
      program: record.program?.name ?? '',
      period: includeFacility
        ? [record.processingPeriod?.name, record.facility?.code, record.facility?.name]
            .filter(Boolean)
            .join(' - ')
        : (record.processingPeriod?.name ?? ''),
    },
  );
  const batchAction: CardAction[] =
    !online && copy?.batch
      ? [
          {
            id: 'batch',
            icon: <ClipboardCheckIcon />,
            label: t('requisitions.batch.title'),
            name: t('requisitions.batch.action-label', {
              requisition: requisitionRowLabel(record, t('requisitions.columns.emergency')),
            }),
            disabled,
            link: (
              <Link
                to="/requisitions/approve/batch"
                search={{ ids: record.id, program: record.program?.id }}
                state={
                  'state' in linkProps
                    ? linkProps.state
                    : returnState({ to: '/requisitions/view', search: linkProps.search })
                }
              />
            ),
          },
        ]
      : [];
  actions = [...batchAction, ...actions];
  const link = (
    <Link
      aria-label={name}
      to="/requisitions/view/$requisitionId"
      params={{ requisitionId: record.id }}
      {...linkProps}
    />
  );
  const groupLabel = t('card-actions.actions-for', {
    name: includeFacility
      ? requisitionRowLabel(record, t('requisitions.columns.emergency'))
      : [record.program?.name, record.processingPeriod?.name].filter(Boolean).join(' - '),
  });
  if (cards)
    return (
      <div
        className="flex shrink-0"
        data-tour={unavailable ? undefined : TOUR_ANCHORS.requisitionOpen}
      >
        <CardActions
          label={groupLabel}
          actions={[
            {
              id: 'view',
              icon: unavailable ? <WifiOffIcon /> : <EyeIcon />,
              label: unavailable ? t('offline.unavailable-title') : label,
              name,
              ...(unavailable ? { onSelect: offline.show } : { link }),
              disabled,
            },
            ...actions,
          ]}
        />
      </div>
    );
  return (
    <fieldset aria-label={groupLabel} className="flex items-center justify-end gap-1">
      <ViewSlot label={label}>
        {unavailable ? (
          <Button
            aria-label={name}
            aria-describedby={offline.descriptionId}
            disabled={disabled}
            onClick={(event) => offline.show(event.currentTarget)}
            size="sm"
            variant="outline"
          >
            {label}
            <WifiOffIcon data-icon="inline-end" />
          </Button>
        ) : (
          <Button
            aria-label={name}
            data-tour={TOUR_ANCHORS.requisitionOpen}
            disabled={disabled}
            nativeButton={false}
            render={link}
            size="sm"
          >
            {label}
          </Button>
        )}
      </ViewSlot>
      <SecondaryRowActions actions={actions} label={groupLabel} slots={isSecureOrigin ? 1 : 0} />
    </fieldset>
  );
}

function ViewSlot({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="grid justify-items-end">
      <div aria-hidden className="invisible col-start-1 row-start-1">
        <Button nativeButton={false} render={<span />} size="sm" variant="outline">
          {label}
          <WifiOffIcon data-icon="inline-end" />
        </Button>
      </div>
      <div className="col-start-1 row-start-1">{children}</div>
    </div>
  );
}

export function RequisitionListTable<TData extends RowData>({
  cards,
  table,
  stale,
  empty,
  footer,
  listRef,
  isRowInvalid,
}: {
  cards: boolean;
  table: DataTableInstance<TData>;
  stale: boolean;
  empty: ReactNode;
  footer: ReactNode;
  listRef: Ref<HTMLUListElement>;
  isRowInvalid?: (row: TData) => boolean;
}) {
  return (
    <>
      {cards ? (
        <TableCards
          tone={(row) => (isRowInvalid?.(row) ? 'invalid' : undefined)}
          busy={stale}
          empty={empty}
          footer={footer}
          listRef={listRef}
          table={table}
          title="program"
        />
      ) : (
        <DataTable
          isRowInvalid={isRowInvalid}
          density="default"
          empty={empty}
          footer={footer}
          isStale={stale}
          layout="auto"
          table={table}
        />
      )}
    </>
  );
}

export function RequisitionListSkeleton<TData extends RowData>({
  cards,
  rowCount,
  table,
  actions = 1,
}: {
  cards: boolean;
  rowCount: number;
  actions?: number;
  table: DataTableInstance<TData>;
}) {
  return cards ? (
    <TableCardsSkeleton actions={actions} rowCount={rowCount} table={table} title="program" />
  ) : (
    <DataTableSkeleton density="default" layout="auto" rowCount={rowCount} table={table} />
  );
}
