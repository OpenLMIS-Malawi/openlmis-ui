import { revalidateLogic } from '@tanstack/react-form';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { ErrorAlert, FieldSkeleton, RetryButton } from '@/components/display/dialog-parts';
import { formatDateValue } from '@/components/form/date-value';
import { useAppForm } from '@/components/form/form';
import {
  FormDialog,
  FormDialogBody,
  FormDialogCancel,
  FormDialogDescription,
  FormDialogFooter,
  FormDialogForm,
  FormDialogHeader,
  FormDialogSubmit,
  FormDialogTitle,
} from '@/components/form-dialog/form-dialog';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { runIntegration } from '@/features/dhis2-integration/api/api';
import {
  periodPickerOptions,
  refreshLogs,
  scheduleOptions,
} from '@/features/dhis2-integration/api/queries';
import {
  DialogLoading,
  type DialogProps,
} from '@/features/dhis2-integration/components/editor-dialog';
import { useOpening } from '@/hooks/use-opening';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText, isApiTimeout, isSilentApiError } from '@/lib/api-error';
import { requireOnline } from '@/lib/local-data';
import { useOnline } from '@/lib/online';
import { reportApiError } from '@/lib/report-error';

const runSchema = z.object({
  periodId: z.string().nullable().refine(Boolean, 'dhis2.validation.period'),
  description: z.string(),
});
type RunValues = z.infer<typeof runSchema>;

export function RunDialog({
  target,
  onClose,
  finalFocus,
  onLogs,
}: DialogProps & { onLogs: () => void }) {
  const { t, i18n } = useTranslation();
  const opening = useOpening();
  const detail = useQuery(scheduleOptions(target, opening));
  const client = useQueryClient();
  const online = useOnline();
  const periods = useInfiniteQuery(periodPickerOptions());
  const submitting = useRef(false);
  const run = useSessionMutation({
    retry: false,
    mutationFn: ({ periodId, description }: RunValues) => {
      requireOnline();
      if (!periodId) throw new Error('Missing processing period');
      return runIntegration(target, periodId, description);
    },
    onSuccess: () => {
      void refreshLogs(client);
      toast.success(t('dhis2.run.queued'), { description: t('dhis2.run.queued-description') });
    },
    onError: reportApiError,
    onSettled: () => {
      submitting.current = false;
    },
  });
  const form = useAppForm({
    defaultValues: { periodId: null, description: '' } as RunValues,
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: runSchema },
    onSubmit: ({ value }) => {
      if (submitting.current || !online || !run.isCurrent()) return;
      submitting.current = true;
      run.mutate(value, { onSuccess: onLogs });
    },
  });
  if (!detail.data) {
    return (
      <DialogLoading
        onClose={onClose}
        finalFocus={finalFocus}
        title={t('dhis2.run.title')}
        labels={[t('dhis2.period')]}
        error={detail.error}
        retry={() => void detail.refetch()}
      />
    );
  }
  const items = [
    ...new Map(
      periods.data?.pages.flatMap(({ content }) =>
        content.map(
          (period) =>
            [
              period.id,
              {
                value: period.id,
                label: period.name,
                description: t('dhis2.run.period-range', {
                  start: formatDateValue(period.startDate, i18n.language),
                  end: formatDateValue(period.endDate, i18n.language),
                }),
              },
            ] as const,
        ),
      ),
    ).values(),
  ];
  const uncertain =
    run.isError &&
    !isSilentApiError(run.error) &&
    isAxiosError(run.error) &&
    (isApiTimeout(run.error) ||
      !run.error.response ||
      [502, 503, 504].includes(run.error.response.status));
  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && !run.isPending && onClose()}
      finalFocus={finalFocus}
    >
      <FormDialogForm onSubmit={() => !run.isPending && !uncertain && form.handleSubmit()}>
        <FormDialogHeader>
          <FormDialogTitle>{t('dhis2.run.title')}</FormDialogTitle>
          <FormDialogDescription>{t('dhis2.run.help')}</FormDialogDescription>
        </FormDialogHeader>
        <FormDialogBody>
          <FieldGroup>
            {run.isError && (
              <ErrorAlert
                title={t(uncertain ? 'dhis2.run.uncertain-title' : 'dhis2.run.error')}
                description={
                  uncertain
                    ? t('dhis2.run.uncertain')
                    : apiErrorText(run.error, 'error.description', t, { write: true })
                }
                action={
                  uncertain ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        void refreshLogs(client);
                        onLogs();
                      }}
                    >
                      {t('dhis2.run.check-logs')}
                    </Button>
                  ) : undefined
                }
              />
            )}
            {periods.isError && (
              <ErrorAlert
                title={t('dhis2.load-error')}
                description={apiErrorText(periods.error, 'error.check-connection', t)}
                action={
                  <RetryButton
                    onClick={() =>
                      void (periods.isFetchNextPageError
                        ? periods.fetchNextPage()
                        : periods.refetch())
                    }
                  />
                }
              />
            )}
            {periods.isPending ? (
              <FieldSkeleton label={t('dhis2.period')} required />
            ) : (
              <form.AppField name="periodId">
                {(field) => (
                  <field.ComboboxField
                    label={t('dhis2.period')}
                    required
                    placeholder={t('dhis2.run.select-period')}
                    items={items}
                    virtualized
                    emptyMessage={t('dhis2.run.no-periods')}
                    clearLabel={t('data-table.clear-selection')}
                    disabled={run.isPending}
                  />
                )}
              </form.AppField>
            )}
            {periods.hasNextPage && (
              <Button
                type="button"
                variant="outline"
                disabled={periods.isFetching || run.isPending}
                onClick={() => void periods.fetchNextPage()}
              >
                {t('dhis2.run.load-more')}
              </Button>
            )}
            <form.AppField name="description">
              {(field) => (
                <field.TextareaField
                  label={t('dhis2.record-description')}
                  disabled={run.isPending}
                />
              )}
            </form.AppField>
          </FieldGroup>
        </FormDialogBody>
        <FormDialogFooter>
          <FormDialogCancel disabled={run.isPending}>{t('dialog.cancel')}</FormDialogCancel>
          <FormDialogSubmit
            pending={run.isPending}
            disabled={!online || !items.length || uncertain}
          >
            {t('dhis2.run.submit')}
          </FormDialogSubmit>
        </FormDialogFooter>
      </FormDialogForm>
    </FormDialog>
  );
}
