import { revalidateLogic, useStore } from '@tanstack/react-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ErrorAlert, FieldSkeleton, RetryButton } from '@/components/display/dialog-parts';
import { useAppForm } from '@/components/form/form';
import { fetchSchedule, saveSchedule } from '@/features/dhis2-integration/api/api';
import {
  configurationChoicesOptions,
  scheduleKey,
  scheduleOptions,
} from '@/features/dhis2-integration/api/queries';
import {
  DialogLoading,
  type DialogProps,
  EditorDialog,
} from '@/features/dhis2-integration/components/editor-dialog';
import {
  type ScheduleValues,
  scheduleSchema,
  scheduleValues,
} from '@/features/dhis2-integration/lib/forms';
import type { Schedule } from '@/features/dhis2-integration/lib/types';
import { programsOptions } from '@/features/reference-data/api/queries';
import { programName } from '@/features/reference-data/lib/programs';
import { useOpening } from '@/hooks/use-opening';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText } from '@/lib/api-error';
import { FREQUENCIES, toCron, WEEKDAYS } from '@/lib/cron-schedule';
import { isNotFound } from '@/lib/http';
import { requireOnline } from '@/lib/local-data';
import { useOnline } from '@/lib/online';
import { reportApiError } from '@/lib/report-error';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';

export function ScheduleDialog(props: DialogProps) {
  const { t } = useTranslation();
  const creating = props.target === 'new';
  const opening = useOpening();
  const detail = useQuery({ ...scheduleOptions(props.target, opening), enabled: !creating });
  const title = t(creating ? 'dhis2.schedule.add' : 'dhis2.schedule.edit');
  if (creating || detail.data)
    return <ScheduleForm {...props} title={title} record={detail.data} />;
  return (
    <DialogLoading
      {...props}
      title={title}
      labels={[
        t('programs.name'),
        t('dhis2.tab.configuration'),
        t('profile.notifications.frequency'),
      ]}
      error={detail.error}
      retry={() => void detail.refetch()}
    />
  );
}

function ScheduleForm({
  target,
  title,
  record,
  ...dialog
}: DialogProps & { title: string; record?: Schedule }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const online = useOnline();
  const programs = useQuery(programsOptions());
  const configurations = useQuery(configurationChoicesOptions());
  const submitting = useRef(false);
  const save = useSessionMutation({
    retry: false,
    mutationFn: async (values: ScheduleValues) => {
      const session = getSessionScope();
      requireOnline();
      if (target !== 'new') await fetchSchedule(target);
      assertSessionScope(session);
      requireOnline();
      await saveSchedule(target, values);
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: scheduleKey });
      toast.success(t('dhis2.schedule.saved'), {
        description: t('dhis2.schedule.saved-description'),
      });
    },
    onError: reportApiError,
    onSettled: () => {
      submitting.current = false;
    },
  });
  const form = useAppForm({
    defaultValues: scheduleValues(record),
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: scheduleSchema },
    onSubmit: ({ value }) => {
      if (submitting.current || !online || !save.isCurrent() || !configurations.data?.length)
        return;
      submitting.current = true;
      save.mutate(value);
    },
  });
  const schedule = useStore(form.store, (state) => state.values.schedule);
  const dirty = useStore(form.store, (state) => state.isDirty);
  const programChoices = (programs.data ?? []).map((program) => ({
    value: program.id,
    label: programName(program),
  }));
  if (record?.programId && !programChoices.some(({ value }) => value === record.programId)) {
    programChoices.push({ value: record.programId, label: record.programId });
  }
  const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', timeZone: 'UTC' });

  return (
    <EditorDialog
      {...dialog}
      title={title}
      description={t('dhis2.schedule.help')}
      dirty={dirty}
      pending={save.isPending}
      saved={save.isSuccess}
      valid={online && !!configurations.data?.length}
      onSubmit={form.handleSubmit}
    >
      {save.isError && (
        <ErrorAlert
          title={t('dhis2.save-error')}
          description={apiErrorText(
            save.error,
            isNotFound(save.error) ? 'dhis2.not-found' : 'error.description',
            t,
            { write: true },
          )}
        />
      )}
      {programs.isPending ? (
        <FieldSkeleton label={t('programs.name')} />
      ) : (
        <>
          {programs.isError && (
            <LookupError error={programs.error} retry={() => void programs.refetch()} />
          )}
          <form.AppField name="programId">
            {(field) => (
              <field.ComboboxField
                label={t('programs.name')}
                items={programChoices}
                placeholder={t('dhis2.schedule.all-programs')}
                emptyMessage={t('dhis2.schedule.no-programs')}
                clearLabel={t('data-table.clear-selection')}
                disabled={save.isPending}
                virtualized
              />
            )}
          </form.AppField>
        </>
      )}
      {configurations.isPending ? (
        <FieldSkeleton label={t('dhis2.tab.configuration')} required />
      ) : configurations.isError ? (
        <LookupError error={configurations.error} retry={() => void configurations.refetch()} />
      ) : (
        <form.AppField name="configurationId">
          {(field) => (
            <field.SelectField
              label={t('dhis2.tab.configuration')}
              placeholder={t('dhis2.schedule.select-configuration')}
              description={
                !configurations.data.length ? t('dhis2.schedule.no-configurations') : undefined
              }
              items={configurations.data}
              disabled={save.isPending || !configurations.data.length}
              required
            />
          )}
        </form.AppField>
      )}
      <form.AppField
        name="schedule.frequency"
        listeners={{
          onChange: ({ value }) => {
            if (value === 'custom') {
              const previous = { ...schedule };
              form.setFieldValue('schedule.cron', toCron(previous));
            }
          },
        }}
      >
        {(field) => (
          <field.SelectField
            label={t('profile.notifications.frequency')}
            items={FREQUENCIES.map((value) => ({
              value,
              label: value === 'monthly' ? t('cron.monthly') : t(`profile.notifications.${value}`),
            }))}
            disabled={save.isPending}
            required
          />
        )}
      </form.AppField>
      {schedule.frequency === 'weekly' && (
        <form.AppField name="schedule.weekday">
          {(field) => (
            <field.SelectField
              label={t('profile.notifications.weekday')}
              required
              disabled={save.isPending}
              items={WEEKDAYS.map((value) => ({
                value,
                label: weekday.format(new Date(Date.UTC(2024, 0, 7 + Number(value)))),
              }))}
            />
          )}
        </form.AppField>
      )}
      {schedule.frequency === 'monthly' && (
        <form.AppField name="schedule.dayOfMonth">
          {(field) => (
            <field.NumberField
              label={t('cron.day-of-month')}
              required
              disabled={save.isPending}
              description={t('dhis2.schedule.monthly-help')}
            />
          )}
        </form.AppField>
      )}
      {schedule.frequency === 'custom' ? (
        <form.AppField name="schedule.cron">
          {(field) => (
            <field.TextField
              label={t('profile.notifications.cron')}
              dir="ltr"
              required
              disabled={save.isPending}
              description={t('profile.notifications.cron-description', {
                example: '0 30 23 1 * *',
              })}
            />
          )}
        </form.AppField>
      ) : (
        <form.AppField name="schedule.time">
          {(field) => (
            <field.TextField
              label={t('profile.notifications.time')}
              dir="ltr"
              required
              type="time"
              disabled={save.isPending}
            />
          )}
        </form.AppField>
      )}
      <form.AppField name="description">
        {(field) => (
          <field.TextareaField label={t('dhis2.record-description')} disabled={save.isPending} />
        )}
      </form.AppField>
    </EditorDialog>
  );
}

function LookupError({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useTranslation();
  return (
    <ErrorAlert
      title={t('dhis2.load-error')}
      description={apiErrorText(error, 'error.check-connection', t)}
      action={<RetryButton onClick={retry} />}
    />
  );
}
