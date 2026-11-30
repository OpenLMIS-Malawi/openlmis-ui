import { revalidateLogic, useStore } from '@tanstack/react-form';
import { DownloadIcon } from 'lucide-react';
import { useCallback, useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ErrorAlert } from '@/components/display/dialog-parts';
import { useAppForm } from '@/components/form/form';
import { usePageHidden } from '@/components/shared/page-visibility';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import {
  Workspace,
  WorkspaceContent,
  WorkspaceDescription,
  WorkspaceFooter,
  WorkspaceHeader,
  WorkspaceHeading,
  WorkspaceIcon,
  WorkspaceTitle,
} from '@/components/workspace/workspace';
import { exportData } from '@/features/data-export/api/api';
import { EXPORT_FILENAME, EXPORT_TYPES, filesOf } from '@/features/data-export/lib/types';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText, isApiTimeout, isSilentApiError } from '@/lib/api-error';
import { downloadFile } from '@/lib/download-file';
import { useOnline } from '@/lib/online';
import { reportApiError } from '@/lib/report-error';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

const FORM_ID = 'data-export-form';

export function DataExportHeader() {
  const { t } = useTranslation();
  return (
    <WorkspaceHeader>
      <WorkspaceHeading>
        <WorkspaceIcon>
          <DownloadIcon />
        </WorkspaceIcon>
        <WorkspaceTitle>{t('data-export.title')}</WorkspaceTitle>
        <WorkspaceDescription>{t('data-export.description')}</WorkspaceDescription>
      </WorkspaceHeading>
    </WorkspaceHeader>
  );
}

type ExportRequest = { files: readonly string[]; signal: AbortSignal };

export function DataExportForm() {
  const { t } = useTranslation();
  const online = useOnline();
  const pageHidden = usePageHidden();
  const hintId = useId();
  const errorRef = useRef<HTMLDivElement>(null);
  const controller = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
  }, []);
  useEffect(() => stop, [stop]);
  useEffect(() => {
    if (pageHidden) stop();
  }, [pageHidden, stop]);

  const exporting = useSessionMutation({
    mutationFn: ({ files, signal }: ExportRequest) => exportData(files, signal),
    onSuccess: ({ blob, filename }, { signal }) => {
      if (signal.aborted) return;
      const name = filename ?? EXPORT_FILENAME;
      downloadFile(blob, name);
      toast.success(t('data-export.success-title'), {
        description: t('data-export.success-description', { filename: name }),
      });
    },
    onError: (error) => reportApiError(error),
    onSettled: () => {
      controller.current = null;
    },
  });

  const form = useAppForm({
    defaultValues: { type: '', files: [] as string[] },
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    onSubmit: ({ value }) => {
      if (exporting.isPending || !value.type || value.files.length === 0) return;
      const next = new AbortController();
      controller.current = next;
      exporting.mutate({ files: value.files, signal: next.signal });
    },
  });
  const type = useStore(form.store, (state) => state.values.type);
  const chosen = useStore(form.store, (state) => state.values.files.length > 0);

  const pending = exporting.isPending;
  const complete = Boolean(type) && chosen;
  const hint = pending
    ? t('data-export.long-running')
    : !online
      ? t('offline.action-description')
      : !complete
        ? t('data-export.incomplete')
        : undefined;
  const errorText =
    exporting.error && !isSilentApiError(exporting.error)
      ? isApiTimeout(exporting.error)
        ? t('data-export.timeout')
        : apiErrorText(exporting.error, 'data-export.server-error', t)
      : null;

  useEffect(() => {
    if (errorText) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [errorText]);

  const typeItems = EXPORT_TYPES.map((option) => ({
    value: option.value,
    label: t(option.labelKey),
  }));
  const fileItems = filesOf(type).map((name) => ({ value: name, label: `${name}.csv` }));

  return (
    <>
      <Workspace width="form">
        <DataExportHeader />
        <WorkspaceContent>
          <form
            id={FORM_ID}
            noValidate
            aria-busy={pending}
            onSubmit={(event) => {
              event.preventDefault();
              void form.handleSubmit();
            }}
          >
            <FieldGroup>
              <div data-tour={TOUR_ANCHORS.dataTransferType}>
                <form.AppField
                  name="type"
                  listeners={{
                    onChange: ({ value }) => {
                      exporting.reset();
                      form.setFieldValue('files', [...filesOf(value)]);
                    },
                  }}
                >
                  {(field) => (
                    <field.SelectField
                      label={t('data-export.type')}
                      placeholder={t('data-export.type-placeholder')}
                      items={typeItems}
                      size="lg"
                      required
                      disabled={pending}
                    />
                  )}
                </form.AppField>
              </div>
              <div data-tour={TOUR_ANCHORS.dataTransferData}>
                <form.AppField name="files" listeners={{ onChange: () => exporting.reset() }}>
                  {(field) => (
                    <field.MultiComboboxField
                      label={t('data-export.data')}
                      description={t('data-export.data-description', {
                        mapping: '_mapping.csv',
                        identifier: 'orderableIdentifier.csv',
                      })}
                      items={fileItems}
                      emptyMessage={t('data-export.data-empty')}
                      removeLabel={(name) => t('data-export.remove', { name })}
                      size="lg"
                      required
                      disabled={pending || !type}
                    />
                  )}
                </form.AppField>
              </div>
              {errorText && (
                <div ref={errorRef}>
                  <ErrorAlert title={t('data-export.error-title')} description={errorText} />
                </div>
              )}
            </FieldGroup>
          </form>
        </WorkspaceContent>
      </Workspace>
      <WorkspaceFooter width="form">
        <p className="min-w-0 flex-1 text-muted-foreground text-sm" id={hintId}>
          {hint}
        </p>
        <div className="flex shrink-0 gap-2">
          {pending && (
            <Button type="button" variant="outline" size="lg" onClick={stop}>
              {t('data-export.cancel')}
            </Button>
          )}
          <Button
            data-tour={complete && !pending && online ? TOUR_ANCHORS.dataTransferSubmit : undefined}
            type="submit"
            form={FORM_ID}
            size="lg"
            focusableWhenDisabled
            disabled={pending || !online || !complete}
            aria-describedby={hint ? hintId : undefined}
          >
            {pending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <DownloadIcon data-icon="inline-start" />
            )}
            {pending ? t('data-export.exporting') : t('data-export.export')}
          </Button>
        </div>
      </WorkspaceFooter>
    </>
  );
}
