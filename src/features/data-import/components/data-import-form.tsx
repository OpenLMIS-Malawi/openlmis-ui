import { useStore } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { InfoIcon, TriangleAlertIcon, UploadIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ErrorAlert } from '@/components/display/dialog-parts';
import { DiscardChangesDialog } from '@/components/display/discard-changes-dialog';
import { UploadErrorText } from '@/components/file-transfer/upload-error-text';
import { useAppForm } from '@/components/form/form';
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
import { importData } from '@/features/data-import/api/api';
import { ImportResult } from '@/features/data-import/components/import-result';
import { describeImportError, isErrorKey } from '@/features/data-import/lib/import-errors';
import { importOutcome } from '@/features/data-import/lib/import-outcome';
import {
  type FileResult,
  filesOf,
  IMPORT_TYPES,
  zipFileSchema,
} from '@/features/data-import/lib/types';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { formatFileSize } from '@/lib/file-size';
import { queryKeys } from '@/lib/key-factory';
import { useOnline } from '@/lib/online';
import { reportApiError, reportUntranslatedKeys } from '@/lib/report-error';
import { getDataImportMaxBytes } from '@/lib/runtime-config';
import { getSessionUserId } from '@/lib/session-scope';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';
import { invalidateUserQueries } from '@/lib/user-queries';

const FORM_ID = 'data-import-form';

const IMPORTED_DATA = [
  queryKeys.orderables.all,
  queryKeys.tradeItems.all,
  queryKeys.facilities.all,
  queryKeys.programs.all,
  queryKeys.geographicZones.all,
  queryKeys.roles.all,
  queryKeys.facilityTypeApprovedProducts.all,
  queryKeys.requisitionGroups.all,
  [...queryKeys.supervisoryNodes.all, 'facilities'],
];

export function DataImportHeader() {
  const { t } = useTranslation();
  return (
    <WorkspaceHeader>
      <WorkspaceHeading>
        <WorkspaceIcon>
          <UploadIcon />
        </WorkspaceIcon>
        <WorkspaceTitle>{t('data-import.title')}</WorkspaceTitle>
        <WorkspaceDescription>{t('data-import.description')}</WorkspaceDescription>
      </WorkspaceHeading>
    </WorkspaceHeader>
  );
}

export function RolesWarning() {
  const { t } = useTranslation();
  return (
    <Alert variant="warning" role="note">
      <TriangleAlertIcon />
      <AlertTitle>{t('data-import.roles-warning-title')}</AlertTitle>
      <AlertDescription>{t('data-import.roles-warning')}</AlertDescription>
    </Alert>
  );
}

function TypeInstructions({ type }: { type: string }) {
  const { t, i18n } = useTranslation();
  // Each name is isolated so the list keeps the page's reading order in Arabic.
  const files = new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(
    filesOf(type).map((file) => `\u2068${file}\u2069`),
  );
  return (
    <Alert variant="info" role="note">
      <InfoIcon />
      <AlertTitle>{t('data-import.instructions.contains', { files })}</AlertTitle>
      <AlertDescription>
        <ul className="list-disc ps-4">
          <li>{t('data-import.instructions.other-files')}</li>
          <li>{t('data-import.instructions.no-folders')}</li>
          <li>
            {t('data-import.instructions.clean-export', {
              mapping: '_mapping.csv',
              identifier: 'orderableIdentifier.csv',
            })}
          </li>
        </ul>
      </AlertDescription>
    </Alert>
  );
}

export function DataImportForm() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const router = useRouter();
  const online = useOnline();
  const hintId = useId();
  const errorId = useId();
  const errorRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const [result, setResult] = useState<FileResult[] | null>(null);

  // Imported rows may change any list, and role assignments may change the user's own rights.
  const refreshImportedData = async () => {
    await Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    const userId = getSessionUserId();
    if (userId !== null) await invalidateUserQueries(queryClient, userId);
    await router.invalidate();
  };

  const importing = useSessionMutation({
    mutationFn: importData,
    retry: false,
    networkMode: 'always',
    onSuccess: (results) => {
      form.reset();
      setResult(results);
      if (importOutcome(results) === 'imported')
        toast.success(t('data-import.success-title'), {
          description: t('data-import.success-description'),
        });
      else
        toast.warning(t('data-import.warning-title'), {
          description: t('data-import.warning-description'),
        });
      reportUntranslatedKeys(
        'Untranslated import row error',
        results
          .flatMap((result) => result.errors?.flatMap((row) => row.errors) ?? [])
          .filter(isErrorKey),
        { path: '/importData' },
      );
      void refreshImportedData();
    },
    onError: (error) => {
      reportApiError(error);
      if (describeImportError(error, t)?.kind !== 'uncertain') return;
      // Some files may already be saved, so sending the archive again takes a deliberate new pick.
      form.setFieldValue('file', undefined);
      void refreshImportedData();
    },
  });

  const form = useAppForm({
    defaultValues: { type: '', file: undefined as File | undefined },
    onSubmit: ({ value }) => {
      if (!value.file || importing.isPending) return;
      setResult(null);
      return importing.mutateAsync(value.file).catch(() => undefined);
    },
  });
  const type = useStore(form.store, (state) => state.values.type);
  const file = useStore(form.store, (state) => state.values.file);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const fileValid = file !== undefined && zipFileSchema.safeParse(file).success;
  const busy = importing.isPending || submitting;
  const failure = importing.isError ? describeImportError(importing.error, t) : null;
  const guard = useDiscardGuard(file !== undefined, { pending: busy });

  const disabled = busy || !online || !type || !fileValid;
  const hint = busy
    ? t('data-import.long-running')
    : !online
      ? t('offline.action-description')
      : file && !fileValid
        ? t('data-import.invalid-file')
        : !type
          ? t('data-import.incomplete')
          : !file
            ? t('data-import.incomplete-file')
            : undefined;

  useEffect(() => {
    if (!result) return;
    resultRef.current?.focus({ preventScroll: true });
    resultRef.current?.scrollIntoView({ block: 'start' });
  }, [result]);
  const failedAt = failure ? importing.submittedAt : 0;
  useEffect(() => {
    if (!failedAt) return;
    errorRef.current?.focus({ preventScroll: true });
    errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [failedAt]);

  const typeItems = useMemo(
    () => IMPORT_TYPES.map((option) => ({ value: option.value, label: t(option.labelKey) })),
    [t],
  );

  return (
    <>
      <Workspace width="form">
        <DataImportHeader />
        <WorkspaceContent>
          <div className="flex min-w-0 flex-col gap-6">
            <form
              id={FORM_ID}
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                if (disabled) return;
                void form.handleSubmit();
              }}
            >
              <FieldGroup>
                <div data-tour={TOUR_ANCHORS.dataTransferType}>
                  <form.AppField name="type" listeners={{ onChange: () => importing.reset() }}>
                    {(field) => (
                      <field.SelectField
                        label={t('data-import.type')}
                        placeholder={t('data-import.type-placeholder')}
                        items={typeItems}
                        size="lg"
                        required
                        disabled={busy}
                      />
                    )}
                  </form.AppField>
                </div>
                {type && <TypeInstructions type={type} />}
                <RolesWarning />
                <div data-tour={TOUR_ANCHORS.dataTransferFile}>
                  <form.AppField
                    name="file"
                    validators={{ onChange: zipFileSchema }}
                    listeners={{
                      // Clearing the file after a failure keeps its explanation in view.
                      onChange: ({ value }) => value && importing.reset(),
                    }}
                  >
                    {(field) => (
                      <field.FileField
                        accept=".zip"
                        label={t('data-import.zip-file')}
                        description={t('data-import.zip-file-description', {
                          size: formatFileSize(getDataImportMaxBytes(), i18n.language, 'floor'),
                        })}
                        emptyLabel={t('data-import.select-file')}
                        removeLabel={t('file-transfer.remove-file')}
                        fileSize={
                          field.state.value
                            ? formatFileSize(
                                field.state.value.size,
                                i18n.language,
                                field.state.value.size > getDataImportMaxBytes() ? 'ceil' : 'floor',
                              )
                            : undefined
                        }
                        describedBy={failure ? errorId : undefined}
                        size="lg"
                        required
                        disabled={busy || !type}
                      />
                    )}
                  </form.AppField>
                </div>
                {failure && (
                  <div
                    className="scroll-mb-24 outline-none"
                    id={errorId}
                    ref={errorRef}
                    tabIndex={-1}
                  >
                    <ErrorAlert
                      title={t(
                        failure.kind === 'refused'
                          ? 'data-import.refused-title'
                          : 'data-import.error-title',
                      )}
                      description={
                        <UploadErrorText
                          explanation={failure.explanation}
                          message={failure.message}
                        />
                      }
                    />
                  </div>
                )}
              </FieldGroup>
            </form>
            {result && <ImportResult headingRef={resultRef} results={result} />}
          </div>
        </WorkspaceContent>
      </Workspace>
      <WorkspaceFooter width="form">
        <p className="min-w-0 flex-1 text-muted-foreground text-sm" id={hintId}>
          {hint}
        </p>
        <div className="flex shrink-0" data-tour={TOUR_ANCHORS.dataTransferSubmit}>
          <Button
            type="submit"
            form={FORM_ID}
            size="lg"
            focusableWhenDisabled
            disabled={disabled}
            aria-describedby={hint ? hintId : undefined}
          >
            {busy ? (
              <Spinner aria-hidden="true" data-icon="inline-start" role="presentation" />
            ) : (
              <UploadIcon data-icon="inline-start" />
            )}
            {busy ? t('data-import.importing') : t('data-import.import')}
          </Button>
        </div>
      </WorkspaceFooter>
      <DiscardChangesDialog
        description={t('file-transfer.discard-description')}
        {...guard.dialog}
      />
    </>
  );
}
