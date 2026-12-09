import { revalidateLogic } from '@tanstack/react-form';
import { type QueryClient, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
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
import { programName } from '@/features/reference-data/lib/programs';
import type { ProgramSchedule } from '@/features/reference-data/lib/types';
import {
  LookupField,
  REQUISITION_GROUP_LOOKUPS,
} from '@/features/requisition-groups/components/group-lookups';
import {
  addProgramSchema,
  availablePrograms,
} from '@/features/requisition-groups/lib/requisition-group-form';

type AddProgramProps = {
  open: boolean;
  rows: ProgramSchedule[];
  onClose: () => void;
  onAdd: (row: ProgramSchedule) => void;
};

export function AddProgramScheduleDialog({ open, rows, onClose, onAdd }: AddProgramProps) {
  const { shown, close, dialogProps } = useDialogTarget(open ? 'new' : undefined, onClose);
  return (
    <FormDialog {...dialogProps()}>
      {shown && (
        <AddProgramForm
          rows={rows}
          onAdd={(row) => {
            if (close()) onAdd(row);
          }}
        />
      )}
    </FormDialog>
  );
}

function useProgramForm(
  rows: ProgramSchedule[],
  onAdd: (row: ProgramSchedule) => void,
  queryClient: QueryClient,
) {
  return useAppForm({
    defaultValues: {
      programId: null as string | null,
      scheduleId: null as string | null,
      dropOffId: null as string | null,
      directDelivery: false,
    },
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: addProgramSchema(rows) },
    onSubmit: ({ value }) => {
      const program = queryClient
        .getQueryData(REQUISITION_GROUP_LOOKUPS.programs.queryKey)
        ?.find((item) => item.id === value.programId);
      const schedule = queryClient
        .getQueryData(REQUISITION_GROUP_LOOKUPS.schedules.queryKey)
        ?.find((item) => item.id === value.scheduleId);
      if (!program || !schedule) return;
      onAdd({
        program: { id: program.id, name: programName(program) },
        processingSchedule: schedule,
        directDelivery: value.directDelivery,
        ...(value.dropOffId && { dropOffFacility: { id: value.dropOffId } }),
      });
    },
  });
}

type ProgramForm = ReturnType<typeof useProgramForm>;

function AddProgramForm({ rows, onAdd }: Pick<AddProgramProps, 'rows' | 'onAdd'>) {
  const { t } = useTranslation();
  const form = useProgramForm(rows, onAdd, useQueryClient());
  return (
    <FormDialogForm onSubmit={form.handleSubmit}>
      <FormDialogHeader>
        <FormDialogTitle>{t('requisition-groups.form.add-program')}</FormDialogTitle>
        <FormDialogDescription>
          {t('requisition-groups.form.add-program-description')}
        </FormDialogDescription>
      </FormDialogHeader>
      <FormDialogBody>
        <FieldGroup>
          <LookupField label={t('requisition-groups.form.program')} required>
            <ProgramPicker form={form} rows={rows} />
          </LookupField>
          <LookupField label={t('requisition-groups.form.schedule')} required>
            <SchedulePicker form={form} />
          </LookupField>
          <LookupField label={t('requisition-groups.form.drop-off')}>
            <DropOffPicker form={form} />
          </LookupField>
          <form.AppField name="directDelivery">
            {(field) => <field.SwitchField label={t('requisition-groups.form.direct-delivery')} />}
          </form.AppField>
        </FieldGroup>
      </FormDialogBody>
      <FormDialogFooter>
        <FormDialogCancel>{t('requisition-groups.form.cancel')}</FormDialogCancel>
        <FormDialogSubmit>{t('requisition-groups.form.add')}</FormDialogSubmit>
      </FormDialogFooter>
    </FormDialogForm>
  );
}

function ProgramPicker({ form, rows }: { form: ProgramForm; rows: ProgramSchedule[] }) {
  const { t } = useTranslation();
  const { data } = useSuspenseQuery(REQUISITION_GROUP_LOOKUPS.programs);
  const items = useMemo(
    () =>
      availablePrograms(data, rows).map((program) => ({
        value: program.id,
        label: programName(program),
      })),
    [data, rows],
  );
  return (
    <form.AppField name="programId">
      {(field) => (
        <field.ComboboxField
          required
          label={t('requisition-groups.form.program')}
          placeholder={t('requisition-groups.form.pick-program')}
          clearLabel={t('requisition-groups.form.clear-program')}
          emptyMessage={t('requisition-groups.form.no-options')}
          items={items}
        />
      )}
    </form.AppField>
  );
}

function SchedulePicker({ form }: { form: ProgramForm }) {
  const { t } = useTranslation();
  const { data } = useSuspenseQuery(REQUISITION_GROUP_LOOKUPS.schedules);
  const items = useMemo(
    () =>
      data.map((schedule) => ({
        value: schedule.id,
        label: schedule.name,
        description: schedule.code,
      })),
    [data],
  );
  return (
    <form.AppField name="scheduleId">
      {(field) => (
        <field.ComboboxField
          required
          label={t('requisition-groups.form.schedule')}
          placeholder={t('requisition-groups.form.pick-schedule')}
          clearLabel={t('requisition-groups.form.clear-schedule')}
          emptyMessage={t('requisition-groups.form.no-options')}
          items={items}
        />
      )}
    </form.AppField>
  );
}

function DropOffPicker({ form }: { form: ProgramForm }) {
  const { t } = useTranslation();
  const { data } = useSuspenseQuery(REQUISITION_GROUP_LOOKUPS.facilities);
  const items = useMemo(
    () =>
      data.map((facility) => ({
        value: facility.id,
        label: facility.name,
        description: facility.code,
      })),
    [data],
  );
  return (
    <form.AppField name="dropOffId">
      {(field) => (
        <field.ComboboxField
          label={t('requisition-groups.form.drop-off')}
          placeholder={t('requisition-groups.form.pick-facility')}
          clearLabel={t('requisition-groups.form.clear-facility')}
          emptyMessage={t('requisition-groups.form.no-options')}
          items={items}
        />
      )}
    </form.AppField>
  );
}
