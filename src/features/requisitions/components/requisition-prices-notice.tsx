import { InfoIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useAppName } from '@/lib/app-configuration';
import type { RequisitionStatus } from '@/lib/requisition-status';

export const showsIndicativePrices = (status: RequisitionStatus | undefined) =>
  status === 'AUTHORIZED' || status === 'IN_APPROVAL';

export function RequisitionPricesNotice() {
  const { t } = useTranslation();
  const appName = useAppName();
  return (
    <Alert variant="info" role="note">
      <InfoIcon aria-hidden />
      <AlertDescription>{t('requisitions.prices-indicative', { appName })}</AlertDescription>
    </Alert>
  );
}
