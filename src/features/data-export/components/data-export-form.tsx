import { useStore } from '@tanstack/react-form';
import { isAxiosError } from 'axios';
import type { TFunction } from 'i18next';
import { DownloadIcon, TriangleAlertIcon } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ErrorAlert } from '@/components/display/dialog-parts';
import { useAppForm } from '@/components/form/form';
import { usePageHidden } from '@/components/shared/page-visibility';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { apiErrorText, isApiTimeout, serverMessageKey } from '@/lib/api-error';
import { downloadFile } from '@/lib/download-file';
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

/** A gateway that gave up reads as a slow export, not a lost connection. */
function exportErrorText(error: unknown, t: TFunction) {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  if (isApiTimeout(error) || status === 504) return t('data-export.timeout');
  if (status !== undefined && status >= 500 && !serverMessageKey(error))
    return t('data-export.server-error');
  return apiErrorText(error, 'data-export.server-error', t);
}

export function DataExportForm() {
  const { t } = useTranslation();
  const pageHidden = usePageHidden();
  const hintId = useId();
  const noticeRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLButtonElement>(null);
  const controller = useRef<AbortController | null>(null);
  const lastType = useRef('');
  // Set before the re-render, so a second quick submit cannot start another export.
  const running = useRef(false);
  const [interrupted, setInterrupted] = useState(false);

  const stop = useCallback(() => controller.current?.abort(), []);
  useEffect(() => stop, [stop]);

  const exporting = useSessionMutation({
    mutationFn: ({ files, signal }: ExportRequest) => exportData(files, signal),
    onSuccess: ({ blob, filename }, { signal }) => {
      if (signal.aborted) return;
      const name = filename || EXPORT_FILENAME;
      downloadFile(blob, name);
      toast.success(t('data-export.success-title'), {
        description: t('data-export.success-description', { filename: name }),
      });
    },
    onError: reportApiError,
    onSettled: () => {
      running.current = false;
    },
  });

  // Offline or a hidden page hides this page too, so say why the export stopped once it is back.
  useEffect(() => {
    if (!pageHidden || !exporting.isPending) return;
    stop();
    setInterrupted(true);
  }, [pageHidden, exporting.isPending, stop]);

  const clearOutcome = () => {
    exporting.reset();
    setInterrupted(false);
  };

  const form = useAppForm({
    defaultValues: { type: '', files: [] as string[] },
    onSubmit: ({ value }) => {
      if (running.current || value.files.length === 0) return;
      running.current = true;
      setInterrupted(false);
      const next = new AbortController();
      controller.current = next;
      exporting.mutate({ files: value.files, signal: next.signal });
    },
  });
  const type = useStore(form.store, (state) => state.values.type);
  const chosen = useStore(form.store, (state) => state.values.files.length > 0);

  const pending = exporting.isPending;
  const disabled = pending || !chosen;
  const hint = pending
    ? t('data-export.long-running')
    : !chosen
      ? t('data-export.incomplete')
      : undefined;
  const errorText = exporting.error ? exportErrorText(exporting.error, t) : null;
  const notice = Boolean(errorText) || interrupted;

  useEffect(() => {
    if (!notice || pageHidden) return;
    noticeRef.current?.focus({ preventScroll: true });
    noticeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [notice, pageHidden]);

  const typeItems = useMemo(
    () => EXPORT_TYPES.map((option) => ({ value: option.value, label: t(option.labelKey) })),
    [t],
  );
  const fileItems = useMemo(
    () => filesOf(type).map((name) => ({ value: name, label: `${name}.csv` })),
    [type],
  );

  return (
    <>
      <Workspace width="form">
        <DataExportHeader />
        <WorkspaceContent>
          <form
            id={FORM_ID}
            noValidate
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
                      clearOutcome();
                      if (value === lastType.current) return;
                      lastType.current = value;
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
                <form.AppField name="files" listeners={{ onChange: clearOutcome }}>
                  {(field) => (
                    <field.MultiComboboxField
                      label={t('data-export.data')}
                      description={t('data-export.data-description', {
                        mapping: '_mapping.csv',
                        identifier: 'orderableIdentifier.csv',
                      })}
                      items={fileItems}
                      placeholder={t('data-export.data-placeholder')}
                      emptyMessage={t('data-export.data-empty')}
                      removeLabel={(name) => t('data-export.remove', { name })}
                      size="lg"
                      required
                      disabled={pending || !type}
                    />
                  )}
                </form.AppField>
              </div>
              {notice && (
                <div className="scroll-mb-24 outline-none" ref={noticeRef} tabIndex={-1}>
                  {errorText ? (
                    <ErrorAlert title={t('data-export.error-title')} description={errorText} />
                  ) : (
                    <Alert variant="warning">
                      <TriangleAlertIcon />
                      <AlertTitle>{t('data-export.interrupted-title')}</AlertTitle>
                      <AlertDescription>
                        {t('data-export.interrupted-description')}
                      </AlertDescription>
                    </Alert>
                  )}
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
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => {
                stop();
                exportRef.current?.focus();
              }}
            >
              {t('data-export.cancel')}
            </Button>
          )}
          <Button
            data-tour={disabled ? undefined : TOUR_ANCHORS.dataTransferSubmit}
            ref={exportRef}
            type="submit"
            form={FORM_ID}
            size="lg"
            focusableWhenDisabled
            disabled={disabled}
            aria-describedby={hint ? hintId : undefined}
          >
            {pending ? (
              <Spinner aria-hidden="true" data-icon="inline-start" role="presentation" />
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
