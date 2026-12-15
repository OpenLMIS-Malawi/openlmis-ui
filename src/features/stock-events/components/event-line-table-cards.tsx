import { useTranslation } from 'react-i18next';
import { CardBand, CardControlRow, CardListItem, CardRows } from '@/components/display/card-list';
import { SettingsItem } from '@/components/form/settings-list';
import { productLabel } from '@/features/reference-data/lib/products';
import {
  type CellProps,
  LineCell,
  StockProblemNote,
} from '@/features/stock-events/components/event-line-table-cells';
import {
  type CellId,
  COLUMNS,
  columnLabel,
} from '@/features/stock-events/components/event-line-table-columns';
import {
  allowsEventCounterpartyComments,
  allowsEventReasonComments,
} from '@/features/stock-events/lib/event-form';
import { EVENT_KINDS } from '@/features/stock-events/lib/event-kinds';

const CARD_READ_ONLY: readonly CellId[] = ['lotCode', 'expiry', 'packSize', 'stockOnHand', 'total'];

export function EventLineCard(props: Omit<CellProps, 'id'> & { columns: CellId[] }) {
  const { t } = useTranslation();
  const { columns, ...cellProps } = props;
  const { line, kind, reasons, assignments, unit } = cellProps;
  const config = EVENT_KINDS[kind];
  const details = columns.filter((id) => {
    if (['product', 'productCode', 'actions'].includes(id)) return false;
    if (id === 'destinationComments')
      return allowsEventCounterpartyComments(
        config,
        assignments?.find((item) => item.id === line.counterparty),
      );
    if (id === 'comments')
      return allowsEventReasonComments(
        config,
        reasons.find((item) => item.id === line.reasonId),
      );
    return id !== 'vvm' || line.useVVM;
  });
  return (
    <CardListItem>
      <CardBand>
        <StockProblemNote line={line}>
          <bdi className="min-w-0 wrap-anywhere">
            {productLabel(line.orderable)} ({line.orderable.productCode})
          </bdi>
        </StockProblemNote>
        <LineCell {...cellProps} id="actions" />
      </CardBand>
      <CardRows>
        {details.map((id) => {
          const key = COLUMNS.find(([columnId]) => columnId === id)?.[1] ?? 'stock-events.product';
          const label = t(columnLabel(id, key, config));
          const cell = <LineCell key={id} {...cellProps} id={id} />;
          return CARD_READ_ONLY.includes(id) ? (
            <SettingsItem key={id} label={label}>
              {cell}
            </SettingsItem>
          ) : (
            <CardControlRow
              key={id}
              label={label}
              width={id === 'quantity' && unit === 'PACKS' ? 'wide' : 'half'}
            >
              {cell}
            </CardControlRow>
          );
        })}
      </CardRows>
    </CardListItem>
  );
}
