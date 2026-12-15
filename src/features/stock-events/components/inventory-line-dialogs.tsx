import type { TFunction } from 'i18next';
import type { ComponentProps } from 'react';
import { LoadError } from '@/components/app-shell/load-error';
import { OfflineAlert } from '@/components/app-shell/offline-alert';
import {
  FormDialog,
  FormDialogBody,
  FormDialogCancel,
  FormDialogFooter,
  FormDialogHeader,
  FormDialogTitle,
} from '@/components/form-dialog/form-dialog';
import { Skeleton } from '@/components/ui/skeleton';

export function InventoryReasonsFallback({
  t,
  product,
  offline,
  reasons,
  ...dialog
}: Omit<ComponentProps<typeof FormDialog>, 'children'> & {
  t: TFunction;
  product: string;
  offline: boolean;
  reasons: { isError: boolean; error: unknown; refetch: () => unknown };
}) {
  return (
    <FormDialog {...dialog}>
      <FormDialogHeader>
        <FormDialogTitle>{t('physical-inventory.reasons-title', { product })}</FormDialogTitle>
      </FormDialogHeader>
      <FormDialogBody>
        {reasons.isError ? (
          <LoadError
            error={reasons.error}
            reset={() => void reasons.refetch()}
            title={t('stock-events.reasons-error-title')}
            description={t('stock-events.reasons-error-description')}
          />
        ) : offline ? (
          <OfflineAlert>{t('offline.unavailable-description')}</OfflineAlert>
        ) : (
          <div className="h-20">
            <Skeleton fill />
          </div>
        )}
      </FormDialogBody>
      <FormDialogFooter>
        <FormDialogCancel>{t('stock-events.cancel')}</FormDialogCancel>
      </FormDialogFooter>
    </FormDialog>
  );
}
