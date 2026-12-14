import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { Trash2Icon } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { RetryButton, SkeletonLine } from '@/components/display/dialog-parts';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  CONFIGURATION_IN_USE,
  deleteConfiguration,
  deleteSchedule,
} from '@/features/dhis2-integration/api/api';
import {
  configurationKey,
  configurationOptions,
  scheduleKey,
  scheduleOptions,
} from '@/features/dhis2-integration/api/queries';
import type { DialogProps } from '@/features/dhis2-integration/components/editor-dialog';
import type { ManagementTab } from '@/features/dhis2-integration/lib/search';
import { useOpening } from '@/hooks/use-opening';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText, serverMessageKey } from '@/lib/api-error';
import { isNotFound } from '@/lib/http';
import { requireOnline } from '@/lib/local-data';
import { useOnline } from '@/lib/online';
import { reportApiError } from '@/lib/report-error';

export function DeleteIntegrationDialog({
  tab,
  target,
  onClose,
  finalFocus,
}: DialogProps & { tab: ManagementTab }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const online = useOnline();
  const opening = useOpening();
  const cancel = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const isConfiguration = tab === 'configuration';
  const configuration = useQuery({
    ...configurationOptions(target, opening),
    enabled: isConfiguration,
  });
  const schedule = useQuery({ ...scheduleOptions(target, opening), enabled: !isConfiguration });
  const detail = isConfiguration ? configuration : schedule;
  const recordName = configuration.data?.name ?? schedule.data?.configuration.name;
  const invalidate = () =>
    void client.invalidateQueries({
      queryKey: isConfiguration ? configurationKey : scheduleKey,
    });
  const remove = useSessionMutation({
    retry: false,
    mutationFn: async () => {
      requireOnline();
      await (isConfiguration ? deleteConfiguration(target) : deleteSchedule(target));
    },
    onSuccess: () => {
      invalidate();
      toast.success(t(isConfiguration ? 'dhis2.configuration.deleted' : 'dhis2.schedule.deleted'), {
        description: t(
          isConfiguration
            ? 'dhis2.configuration.deleted-description'
            : 'dhis2.schedule.deleted-description',
        ),
      });
    },
    onError: (error) => {
      reportApiError(error);
      if (isNotFound(error)) invalidate();
      const inUse =
        isConfiguration &&
        isAxiosError(error) &&
        (serverMessageKey(error) === CONFIGURATION_IN_USE ||
          [400, 409].includes(error.response?.status ?? 0));
      const description = apiErrorText(
        error,
        inUse
          ? 'dhis2.configuration.in-use-description'
          : isNotFound(error)
            ? 'dhis2.not-found'
            : 'error.description',
        t,
        { write: true, allowServerMessage: !isConfiguration },
      );
      if (description !== null)
        toast.error(t(inUse ? 'dhis2.configuration.in-use' : 'dhis2.delete-error'), {
          description,
        });
    },
    onSettled: () => {
      submitting.current = false;
    },
  });
  const title = t(isConfiguration ? 'dhis2.configuration.delete' : 'dhis2.schedule.delete');
  const missing = isNotFound(detail.error);
  return (
    <AlertDialog open onOpenChange={(open) => !open && !remove.isPending && onClose()}>
      <AlertDialogContent initialFocus={cancel} finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogMedia variant="destructive">
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {detail.isPending ? (
            <SkeletonLine width="medium" />
          ) : (
            <AlertDialogDescription>
              {detail.isError
                ? t(missing ? 'dhis2.not-found' : 'error.check-connection')
                : t(
                    isConfiguration
                      ? 'dhis2.configuration.delete-description'
                      : 'dhis2.schedule.delete-description',
                    { name: recordName ?? '' },
                  )}
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={remove.isPending} ref={cancel}>
            {t(detail.isError ? 'dialog.close' : 'dialog.cancel')}
          </AlertDialogCancel>
          {detail.isError && !missing && <RetryButton onClick={() => void detail.refetch()} />}
          {!detail.isError && (
            <Button
              variant="destructive"
              disabled={!online || !detail.data || remove.isPending}
              focusableWhenDisabled={remove.isPending}
              onClick={() => {
                if (submitting.current || !remove.isCurrent()) return;
                submitting.current = true;
                remove.mutate(undefined, { onSuccess: onClose, onError: onClose });
              }}
            >
              {remove.isPending && <Spinner data-icon="inline-start" />}
              {t('dhis2.delete')}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
