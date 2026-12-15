import { revalidateLogic } from '@tanstack/react-form';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import { DialogLoadError, FieldSkeleton } from '@/components/display/dialog-parts';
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
import { useDialogTarget } from '@/components/form-dialog/use-dialog-target';
import { FieldGroup } from '@/components/ui/field';
import { FACILITY_EDITOR_LOOKUPS } from '@/features/facilities/components/facility-editor-lookups';
import {
  addProgramSchema,
  availablePrograms,
  type FacilityFormValues,
  toProgramRow,
} from '@/features/facilities/lib/facility-form';
import { programName } from '@/features/reference-data/lib/programs';

type AddProgramDialogProps = {
  open: boolean;
  rows: FacilityFormValues['programs'];
  onAdd: (row: FacilityFormValues['programs'][number]) => void;
  onClose: () => void;
};

export function AddProgramDialog({ open, rows, onAdd, onClose }: AddProgramDialogProps) {
  const { t } = useTranslation();
  const { shown, close, dialogProps } = useDialogTarget(open ? 'new' : undefined, onClose);

  return (
    <FormDialog {...dialogProps()}>
      {shown && (
        <QueryBoundary
          errorComponent={({ error, reset }) => (
            <DialogLoadError
              error={error}
              errorTitle={t('facilities.form.load-error-title')}
              onRetry={reset}
              title={t('facilities.form.add-program')}
            />
          )}
          pendingFallback={<AddProgramSkeleton />}
          resetKey="add-program"
        >
          <AddProgramForm
            onAdd={(row) => {
              if (close()) onAdd(row);
            }}
            rows={rows}
          />
        </QueryBoundary>
      )}
    </FormDialog>
  );
}

function AddProgramHeader() {
  const { t } = useTranslation();
  return (
    <FormDialogHeader>
      <FormDialogTitle>{t('facilities.form.add-program')}</FormDialogTitle>
      <FormDialogDescription>{t('facilities.form.add-program-description')}</FormDialogDescription>
    </FormDialogHeader>
  );
}

function AddProgramForm({ rows, onAdd }: Pick<AddProgramDialogProps, 'rows' | 'onAdd'>) {
  const { t } = useTranslation();
  const { data: programs } = useSuspenseQuery(FACILITY_EDITOR_LOOKUPS.programs);
  const items = useMemo(
    () =>
      availablePrograms(programs, rows).map((program) => ({
        value: program.id,
        label: programName(program),
      })),
    [programs, rows],
  );

  const form = useAppForm({
    defaultValues: { programId: null as string | null, startDate: '' },
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: addProgramSchema },
    onSubmit: ({ value }) => {
      const program = programs.find((item) => item.id === value.programId);
      if (program) onAdd(toProgramRow(program, value.startDate));
    },
  });

  return (
    <FormDialogForm onSubmit={form.handleSubmit}>
      <AddProgramHeader />
      <FormDialogBody>
        <FieldGroup>
          <form.AppField name="programId">
            {(field) => (
              <field.ComboboxField
                clearLabel={t('facilities.form.clear-program')}
                emptyMessage={t('facilities.form.no-matches')}
                items={items}
                label={t('facilities.form.program')}
                placeholder={t('facilities.form.pick-program')}
                required
              />
            )}
          </form.AppField>
          <form.AppField name="startDate">
            {(field) => (
              <field.DateField
                description={t('facilities.form.start-date-description')}
                label={t('facilities.form.start-date')}
                required
              />
            )}
          </form.AppField>
        </FieldGroup>
      </FormDialogBody>
      <FormDialogFooter>
        <FormDialogCancel>{t('dialog.cancel')}</FormDialogCancel>
        <FormDialogSubmit>{t('facilities.form.add')}</FormDialogSubmit>
      </FormDialogFooter>
    </FormDialogForm>
  );
}

function AddProgramSkeleton() {
  const { t } = useTranslation();
  return (
    <>
      <AddProgramHeader />
      <FormDialogBody>
        <FieldGroup>
          <FieldSkeleton label={t('facilities.form.program')} required />
          <FieldSkeleton label={t('facilities.form.start-date')} required />
        </FieldGroup>
      </FormDialogBody>
    </>
  );
}
