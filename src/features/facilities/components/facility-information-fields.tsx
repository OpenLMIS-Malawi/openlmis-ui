import { useSuspenseQuery } from '@tanstack/react-query';
import { type ReactNode, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { LookupBoundary } from '@/components/display/dialog-parts';
import { FieldGroup } from '@/components/ui/field';
import type { FacilityForm } from '@/features/facilities/components/facility-editor';
import { FACILITY_EDITOR_LOOKUPS } from '@/features/facilities/components/facility-editor-lookups';
import type { Facility } from '@/features/reference-data/lib/types';
import { toZoneOption } from '@/features/reference-data/lib/zone-filter';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

function LookupField(props: { label: string; required?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <LookupBoundary
      errorDescription={t('facilities.form.load-error-description')}
      errorTitle={t('facilities.form.load-error-title')}
      {...props}
    />
  );
}

type InformationFieldsProps = {
  form: FacilityForm;
  locked: boolean;
  saved: Facility | undefined;
};

export function InformationFields({ form, locked, saved }: InformationFieldsProps) {
  const { t } = useTranslation();

  return (
    <FieldGroup>
      <div
        className="grid gap-x-6 gap-y-5 @3xl/main:grid-cols-2"
        data-tour={TOUR_ANCHORS.editorTabFields}
      >
        <form.AppField name="name">
          {(field) => (
            <field.TextField
              autoComplete="off"
              disabled={locked}
              label={t('facilities.form.name')}
              required
            />
          )}
        </form.AppField>
        <form.AppField name="code">
          {(field) => (
            <field.TextField
              autoComplete="off"
              dir="ltr"
              disabled={locked}
              label={t('facilities.form.code')}
              required
            />
          )}
        </form.AppField>
        <LookupField label={t('facilities.form.type')} required>
          <TypeField current={saved?.type} form={form} />
        </LookupField>
        <LookupField label={t('facilities.form.zone')} required>
          <ZoneField disabled={locked} form={form} />
        </LookupField>
        <form.AppField name="goLiveDate">
          {(field) => (
            <field.DateField
              clearLabel={t('facilities.form.clear-go-live-date')}
              description={t('facilities.form.go-live-date-description')}
              label={t('facilities.form.go-live-date')}
              required={Boolean(saved)}
            />
          )}
        </form.AppField>
        <LookupField label={t('facilities.form.operator')}>
          <OperatorField form={form} />
        </LookupField>
        <form.AppField name="description">
          {(field) => (
            <field.TextareaField disabled={locked} label={t('facilities.form.description')} />
          )}
        </form.AppField>
        <div className="@3xl/main:col-start-1">
          <form.AppField name="active">
            {(field) => (
              <field.SwitchField
                description={t('facilities.form.active-description')}
                disabled={locked}
                label={t('facilities.form.active')}
              />
            )}
          </form.AppField>
        </div>
        <form.AppField name="enabled">
          {(field) => (
            <field.SwitchField
              description={t('facilities.form.enabled-description')}
              label={t('facilities.form.enabled')}
            />
          )}
        </form.AppField>
      </div>
    </FieldGroup>
  );
}

type TypeFieldProps = {
  form: FacilityForm;
  current: Facility['type'] | undefined;
};

function TypeField({ form, current }: TypeFieldProps) {
  const { t } = useTranslation();
  const { data: types } = useSuspenseQuery(FACILITY_EDITOR_LOOKUPS.types);
  const items = useMemo(() => {
    const all =
      current && !types.some((type) => type.id === current.id) ? [...types, current] : types;
    return all
      .map((type) => ({ value: type.id, label: type.name || type.code }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [types, current]);
  return (
    <form.AppField name="typeId">
      {(field) => (
        <field.ComboboxField
          clearLabel={t('facilities.form.clear-type')}
          emptyMessage={t('facilities.form.no-matches')}
          items={items}
          label={t('facilities.form.type')}
          placeholder={t('facilities.form.pick-type')}
          required
        />
      )}
    </form.AppField>
  );
}

function ZoneField({ form, disabled }: { form: FacilityForm; disabled: boolean }) {
  const { t } = useTranslation();
  const { data: zones } = useSuspenseQuery(FACILITY_EDITOR_LOOKUPS.zones);
  const items = useMemo(() => zones.map(toZoneOption), [zones]);
  return (
    <form.AppField name="zoneId">
      {(field) => (
        <field.ComboboxField
          clearLabel={t('facilities.form.clear-zone')}
          disabled={disabled}
          emptyMessage={t('facilities.form.no-matches')}
          items={items}
          label={t('facilities.form.zone')}
          limit={-1}
          placeholder={t('facilities.form.pick-zone')}
          required
        />
      )}
    </form.AppField>
  );
}

function OperatorField({ form }: { form: FacilityForm }) {
  const { t } = useTranslation();
  const { data: operators } = useSuspenseQuery(FACILITY_EDITOR_LOOKUPS.operators);
  const items = useMemo(
    () =>
      operators.map((operator) => ({ value: operator.id, label: operator.name || operator.code })),
    [operators],
  );
  return (
    <form.AppField name="operatorId">
      {(field) => (
        <field.ComboboxField
          clearLabel={t('facilities.form.clear-operator')}
          emptyMessage={t('facilities.form.no-matches')}
          items={items}
          label={t('facilities.form.operator')}
          placeholder={t('facilities.form.pick-operator')}
        />
      )}
    </form.AppField>
  );
}
