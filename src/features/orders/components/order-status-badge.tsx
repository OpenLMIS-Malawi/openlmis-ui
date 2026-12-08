import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { ORDER_STATUS_TONES, type OrderStatus, orderStatusKey } from '@/lib/order-status';

export function OrderStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const key = orderStatusKey(status);
  return (
    <Badge variant={key ? ORDER_STATUS_TONES[status as OrderStatus] : 'secondary'} wrap="normal">
      {key ? t(key) : status}
    </Badge>
  );
}
