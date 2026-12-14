import { revalidateLogic, useStore } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ErrorAlert } from '@/components/display/dialog-parts';
import { useAppForm } from '@/components/form/form';
import {
  CONFIGURATION_FIELD_ERRORS,
  createConfiguration,
  fetchConfigurationDetail,
  updateConfiguration,
} from '@/features/dhis2-integration/api/api';
import { configurationKey, scheduleKey } from '@/features/dhis2-integration/api/queries';
import {
  DialogLoading,
  type DialogProps,
  EditorDialog,
} from '@/features/dhis2-integration/components/editor-dialog';
import {
  AUTH_TYPES,
  type ConfigurationValues,
  CredentialError,
  configurationSchema,
  configurationValues,
  credentialsForUpdate,
  EMPTY_CONFIGURATION,
  targetUrlError,
} from '@/features/dhis2-integration/lib/forms';
import { useOpening } from '@/hooks/use-opening';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText, fieldErrorFor } from '@/lib/api-error';
import { isNotFound } from '@/lib/http';
import { requireOnline } from '@/lib/local-data';
import { useOnline } from '@/lib/online';
import { reportApiError } from '@/lib/report-error';
import { assertSessionScope, getSessionScope, SessionEndedError } from '@/lib/session-scope';

type Opening = { id: number; values: ConfigurationValues; signal: AbortSignal };

export function ConfigurationDialog(props: DialogProps) {
  const { t } = useTranslation();
  const creating = props.target === 'new';
  const [values, setValues] = useState<ConfigurationValues>();
  const [error, setError] = useState<unknown>();
  const [read, setRead] = useState(() => ({ target: props.target }));
  const title = t(creating ? 'dhis2.configuration.add' : 'dhis2.configuration.edit');
  useEffect(() => {
    const { target } = read;
    if (target === 'new') return;
    const controller = new AbortController();
    const scope = getSessionScope();
    fetchConfigurationDetail(target, controller.signal).then(
      (detail) => {
        if (!controller.signal.aborted && scope === getSessionScope())
          setValues(configurationValues(detail));
      },
      (failure: unknown) => {
        if (!controller.signal.aborted && scope === getSessionScope()) {
          reportApiError(failure);
          setError(failure);
        }
      },
    );
    return () => controller.abort();
  }, [read]);

  if (creating || values) {
    return <ConfigurationForm {...props} title={title} initial={values ?? EMPTY_CONFIGURATION} />;
  }
  return (
    <DialogLoading
      {...props}
      title={title}
      labels={[t('dhis2.name'), t('dhis2.configuration.target-url'), t('dhis2.configuration.auth')]}
      error={error}
      retry={() => {
        setError(undefined);
        setRead({ target: props.target });
      }}
    />
  );
}

function ConfigurationForm({
  target,
  title,
  initial,
  ...dialog
}: DialogProps & { title: string; initial: ConfigurationValues }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const online = useOnline();
  const openingId = useOpening();
  const pendingWrite = useRef<Opening | null>(null);
  const submitting = useRef(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    return () => {
      controller.current?.abort();
      pendingWrite.current = null;
    };
  }, []);
  const save = useSessionMutation({
    retry: false,
    mutationFn: async (id: number) => {
      const current = pendingWrite.current;
      if (!current || current.id !== id || current.signal.aborted) throw new SessionEndedError();
      pendingWrite.current = null;
      const session = getSessionScope();
      requireOnline();
      if (target === 'new') return createConfiguration(current.values);
      const detail = await fetchConfigurationDetail(target, current.signal);
      assertSessionScope(session);
      if (current.signal.aborted) throw new SessionEndedError();
      requireOnline();
      return updateConfiguration(target, credentialsForUpdate(current.values, detail, initial));
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: configurationKey });
      void client.invalidateQueries({ queryKey: scheduleKey });
      toast.success(t('dhis2.configuration.saved'), {
        description: t('dhis2.configuration.saved-description'),
      });
    },
    onError: reportApiError,
    onSettled: () => {
      submitting.current = false;
    },
  });
  const form = useAppForm({
    defaultValues: initial,
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: configurationSchema(target === 'new' ? undefined : initial.auth) },
    onSubmit: ({ value }) => {
      if (submitting.current || !online || !save.isCurrent()) return;
      submitting.current = true;
      controller.current = new AbortController();
      pendingWrite.current = { id: openingId, values: value, signal: controller.current.signal };
      save.mutate(openingId);
    },
  });
  const auth = useStore(form.store, (state) => state.values.auth);
  const keepCredential = target !== 'new' && auth === initial.auth;
  const credentialHint = keepCredential ? t('dhis2.configuration.keep-credential') : undefined;
  const dirty = useStore(form.store, (state) => state.isDirty);
  const refusal = fieldErrorFor(save.error, CONFIGURATION_FIELD_ERRORS);
  useEffect(() => {
    if (refusal) {
      form.setFieldMeta(refusal.field, (meta) => ({
        ...meta,
        errorMap: { ...meta.errorMap, onServer: refusal.key },
      }));
    }
  }, [refusal, form]);
  return (
    <EditorDialog
      {...dialog}
      title={title}
      description={t('dhis2.configuration.help')}
      dirty={dirty}
      pending={save.isPending}
      saved={save.isSuccess}
      valid={online}
      onSubmit={form.handleSubmit}
    >
      {save.isError && !refusal && (
        <ErrorAlert
          title={t('dhis2.save-error')}
          description={apiErrorText(
            save.error,
            save.error instanceof CredentialError
              ? save.error.key
              : isNotFound(save.error)
                ? 'dhis2.not-found'
                : 'error.description',
            t,
            { write: true, allowServerMessage: false },
          )}
        />
      )}
      <form.AppField
        name="name"
        listeners={{
          onChange: () =>
            form.setFieldMeta('name', (meta) => ({
              ...meta,
              errorMap: { ...meta.errorMap, onServer: undefined },
            })),
        }}
      >
        {(field) => <field.TextField label={t('dhis2.name')} required disabled={save.isPending} />}
      </form.AppField>
      <form.AppField
        name="targetUrl"
        validators={{ onMount: ({ value }) => (value ? targetUrlError(value) : undefined) }}
        listeners={{
          onChange: () =>
            form.setFieldMeta('targetUrl', (meta) => ({
              ...meta,
              errorMap: { ...meta.errorMap, onMount: undefined, onServer: undefined },
            })),
        }}
      >
        {(field) => (
          <field.TextField
            autoComplete="off"
            dir="ltr"
            type="url"
            required
            label={t('dhis2.configuration.target-url')}
            disabled={save.isPending}
          />
        )}
      </form.AppField>
      <form.AppField name="auth">
        {(field) => (
          <field.RadioGroupField
            variant="segmented"
            label={t('dhis2.configuration.auth')}
            disabled={save.isPending}
            options={AUTH_TYPES.filter((value) => initial.auth === 'NONE' || value !== 'NONE').map(
              (value) => ({
                value,
                label: t(
                  `dhis2.configuration.auth-${value.toLowerCase() as 'none' | 'basic' | 'bearer'}`,
                ),
              }),
            )}
          />
        )}
      </form.AppField>
      {auth === 'BASIC' && (
        <>
          <form.AppField name="username">
            {(field) => (
              <field.TextField
                label={t('users.username')}
                autoComplete="off"
                required
                disabled={save.isPending}
              />
            )}
          </form.AppField>
          <form.AppField name="password">
            {(field) => (
              <field.PasswordField
                label={t('dhis2.configuration.password')}
                showLabel={t('users.password.show')}
                hideLabel={t('users.password.hide')}
                autoComplete="new-password"
                required={!keepCredential}
                description={credentialHint}
                disabled={save.isPending}
              />
            )}
          </form.AppField>
        </>
      )}
      {auth === 'BEARER' && (
        <form.AppField name="token">
          {(field) => (
            <field.PasswordField
              label={t('dhis2.configuration.token')}
              showLabel={t('dhis2.configuration.show-token')}
              hideLabel={t('dhis2.configuration.hide-token')}
              autoComplete="new-password"
              required={!keepCredential}
              description={credentialHint}
              disabled={save.isPending}
            />
          )}
        </form.AppField>
      )}
    </EditorDialog>
  );
}
