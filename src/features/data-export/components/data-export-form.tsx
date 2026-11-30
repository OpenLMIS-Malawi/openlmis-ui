import { useStore } from '@tanstack/react-form';
import { DownloadIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorAlert } from '@/components/display/dialog-parts';
import { useAppForm } from '@/components/form/form';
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
import {
  cancelExport,
  clearExportFailure,
  exportErrorText,
  getExportJob,
  startExport,
  subscribeExportJob,
} from '@/features/data-export/lib/export-job';
import { EXPORT_TYPES, filesOf } from '@/features/data-export/lib/types';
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

/** The export type that owns these files. */
const typeOf = (files: readonly string[]) =>
  EXPORT_TYPES.find((option) => files.some((file) => option.files.includes(file as never)))
    ?.value ?? '';

export function DataExportForm() {
  const { t } = useTranslation();
  const job = useSyncExternalStore(subscribeExportJob, getExportJob);
  const hintId = useId();
  const noticeRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLButtonElement>(null);
  // Coming back shows the export still running, or the one that failed.
  const [initial] = useState(() =>
    job.status === 'idle'
      ? { type: '', files: [] as string[] }
      : { type: typeOf(job.files), files: [...job.files] },
  );
  const lastType = useRef(initial.type);

  const form = useAppForm({
    defaultValues: initial,
    onSubmit: ({ value }) => {
      if (value.files.length > 0) startExport(value.files);
    },
  });
  const type = useStore(form.store, (state) => state.values.type);
  const chosen = useStore(form.store, (state) => state.values.files.length > 0);

  const pending = job.status === 'running';
  const disabled = pending || !chosen;
  const hint = pending
    ? t('data-export.long-running')
    : !chosen
      ? t('data-export.incomplete')
      : undefined;
  const errorText = job.status === 'failed' ? exportErrorText(job.error, t) : null;

  // Only a failure while the page is open takes focus; one found on coming back stays put.
  const seenStatus = useRef(job.status);
  useEffect(() => {
    const before = seenStatus.current;
    seenStatus.current = job.status;
    if (job.status !== 'failed' || before === 'failed') return;
    noticeRef.current?.focus({ preventScroll: true });
    noticeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [job.status]);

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
                      clearExportFailure();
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
                <form.AppField name="files" listeners={{ onChange: clearExportFailure }}>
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
              {errorText && (
                <div className="scroll-mb-24 outline-none" ref={noticeRef} tabIndex={-1}>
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
        <div className="flex shrink-0 gap-2" data-tour={TOUR_ANCHORS.dataTransferSubmit}>
          {pending && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => {
                cancelExport();
                exportRef.current?.focus();
              }}
            >
              {t('data-export.cancel')}
            </Button>
          )}
          <Button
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
