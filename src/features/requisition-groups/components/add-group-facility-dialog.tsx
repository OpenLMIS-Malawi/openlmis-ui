import { revalidateLogic } from '@tanstack/react-form';
import {
  type QueryClient,
  useIsMutating,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { ErrorAlert } from '@/components/display/dialog-parts';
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
import { facilityOptions } from '@/features/reference-data/api/queries';
import type { MemberFacility } from '@/features/reference-data/lib/types';
import {
  LookupField,
  REQUISITION_GROUP_LOOKUPS,
} from '@/features/requisition-groups/components/group-lookups';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText } from '@/lib/api-error';
import { queryKeys } from '@/lib/key-factory';
import { reportApiError } from '@/lib/report-error';

const ADD_FACILITY_KEY = [...queryKeys.requisitionGroups.all, 'add-facility'];

type AddFacilityProps = {
  open: boolean;
  rows: MemberFacility[];
  onClose: () => void;
  onAdd: (row: MemberFacility) => void;
};

export function AddFacilityDialog({ open, rows, onClose, onAdd }: AddFacilityProps) {
  const { shown, close, dialogProps } = useDialogTarget(open ? 'new' : undefined, onClose);
  const pending = useIsMutating({ mutationKey: ADD_FACILITY_KEY }) > 0;
  return (
    <FormDialog {...dialogProps(pending)} closeButton={!pending}>
      {shown && (
        <AddFacilityForm
          rows={rows}
          onAdd={(row) => {
            if (close()) onAdd(row);
          }}
        />
      )}
    </FormDialog>
  );
}

const addFacilitySchema = z.object({
  facilityId: z.string().nullable().refine(Boolean, 'requisition-groups.form.facility-required'),
});

function useFacilityForm(onAdd: (row: MemberFacility) => void, queryClient: QueryClient) {
  const mutation = useSessionMutation({
    mutationKey: ADD_FACILITY_KEY,
    onError: reportApiError,
    mutationFn: (id: string) => queryClient.fetchQuery(facilityOptions(id)),
    onSuccess: (facility) =>
      onAdd({
        ...facility,
        name: facility.name ?? facility.code,
        type: { ...facility.type, name: facility.type.name ?? undefined },
      }),
  });
  const form = useAppForm({
    defaultValues: { facilityId: null as string | null },
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: addFacilitySchema },
    onSubmit: ({ value }) =>
      value.facilityId ? mutation.mutateAsync(value.facilityId).catch(() => undefined) : undefined,
  });
  return { form, mutation };
}

type FacilityForm = ReturnType<typeof useFacilityForm>['form'];

function AddFacilityForm({ rows, onAdd }: Pick<AddFacilityProps, 'rows' | 'onAdd'>) {
  const { t } = useTranslation();
  const { form, mutation } = useFacilityForm(onAdd, useQueryClient());
  const busy = mutation.isPending;
  return (
    <FormDialogForm onSubmit={form.handleSubmit}>
      <FormDialogHeader>
        <FormDialogTitle>{t('requisition-groups.form.add-facility')}</FormDialogTitle>
        <FormDialogDescription>
          {t('requisition-groups.form.add-facility-description')}
        </FormDialogDescription>
      </FormDialogHeader>
      <FormDialogBody>
        {mutation.isError && (
          <ErrorAlert
            title={t('requisition-groups.form.facility-error-title')}
            description={apiErrorText(mutation.error, 'error.description', t, {
              write: false,
            })}
          />
        )}
        <FieldGroup>
          <LookupField label={t('requisition-groups.form.facility')} required>
            <FacilityPicker form={form} rows={rows} disabled={busy} />
          </LookupField>
        </FieldGroup>
      </FormDialogBody>
      <FormDialogFooter>
        <FormDialogCancel disabled={busy}>{t('requisition-groups.form.cancel')}</FormDialogCancel>
        <FormDialogSubmit pending={busy}>{t('requisition-groups.form.add')}</FormDialogSubmit>
      </FormDialogFooter>
    </FormDialogForm>
  );
}

function FacilityPicker({
  form,
  rows,
  disabled,
}: {
  form: FacilityForm;
  rows: MemberFacility[];
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const { data } = useSuspenseQuery(REQUISITION_GROUP_LOOKUPS.facilities);
  const ids = useMemo(() => new Set(rows.map((row) => row.id)), [rows]);
  const items = useMemo(
    () =>
      data
        .filter((facility) => !ids.has(facility.id))
        .map((facility) => ({
          value: facility.id,
          label: facility.name,
          description: facility.code,
        })),
    [data, ids],
  );
  return (
    <form.AppField name="facilityId">
      {(field) => (
        <field.ComboboxField
          disabled={disabled}
          required
          label={t('requisition-groups.form.facility')}
          placeholder={t('requisition-groups.form.pick-facility')}
          clearLabel={t('requisition-groups.form.clear-facility')}
          emptyMessage={t('requisition-groups.form.no-options')}
          items={items}
        />
      )}
    </form.AppField>
  );
}
