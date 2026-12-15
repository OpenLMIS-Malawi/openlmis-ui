import type { ReceiveDevice } from '@/features/stock-events/api/queries';
import { ApprovedProductLotPicker } from '@/features/stock-events/components/approved-product-lot-picker';
import type { BaseProps } from '@/features/stock-events/components/product-lot-picker-fields';
import { StockCardLotPicker } from '@/features/stock-events/components/stock-card-lot-picker';
import type { EventLine } from '@/features/stock-events/lib/event-form';
import type { EventCardFilter } from '@/features/stock-events/lib/products';

export { ProductLotPickerSkeleton } from '@/features/stock-events/components/product-lot-picker-skeleton';

type Props = BaseProps &
  (
    | { from?: 'stock-cards'; cardFilter: EventCardFilter }
    | {
        from: 'approved-products';
        device: ReceiveDevice;
        canManageLots: boolean;
        lines: readonly Pick<EventLine, 'key' | 'lot'>[];
        cards?: boolean;
      }
  );

export function ProductLotPicker(props: Props) {
  if (props.from === 'approved-products') return <ApprovedProductLotPicker {...props} />;
  return <StockCardLotPicker {...props} />;
}
