import { useSuspenseQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldSkeleton } from '@/components/display/dialog-parts';
import { FieldGroup } from '@/components/ui/field';
import type { RequisitionGroup } from '@/features/reference-data/lib/types';
import {
  LookupField,
  REQUISITION_GROUP_LOOKUPS,
} from '@/features/requisition-groups/components/group-lookups';
import type { GroupForm } from '@/features/requisition-groups/components/requisition-group-editor';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

const GENERAL_FIELDS = {
  edit: [
    { name: 'name', labelKey: 'requisition-groups.form.name' },
    { name: 'code', labelKey: 'requisition-groups.form.code' },
    { name: 'nodeId', labelKey: 'requisition-groups.form.node' },
  ],
  view: [
    { name: 'code', labelKey: 'requisition-groups.form.view-code' },
    { name: 'name', labelKey: 'requisition-groups.form.view-name' },
    { name: 'nodeId', labelKey: 'requisition-groups.form.node' },
  ],
} as const;

export function GeneralFields({
  form,
  readOnly,
  saved,
}: {
  form: GroupForm;
  readOnly: boolean;
  saved?: RequisitionGroup;
}) {
  const { t } = useTranslation();
  const fields = GENERAL_FIELDS[readOnly ? 'view' : 'edit'];
  const savedNodes = useMemo(() => (saved ? [saved.supervisoryNode] : []), [saved]);
  return (
    <FieldGroup>
      <div
        className="grid gap-x-6 gap-y-5 @3xl/main:grid-cols-2"
        data-tour={TOUR_ANCHORS.editorFields}
      >
        {fields.map(({ name, labelKey }) =>
          name === 'nodeId' ? (
            <LookupField key={name} label={t(labelKey)} required={!readOnly}>
              {readOnly ? (
                <NodeControl form={form} readOnly nodes={savedNodes} />
              ) : (
                <NodeField form={form} saved={saved} />
              )}
            </LookupField>
          ) : (
            <form.AppField key={name} name={name}>
              {(field) => (
                <field.TextField
                  autoComplete="off"
                  dir={name === 'code' ? 'ltr' : 'auto'}
                  disabled={readOnly}
                  label={t(labelKey)}
                  required={!readOnly}
                />
              )}
            </form.AppField>
          ),
        )}
      </div>
    </FieldGroup>
  );
}

function NodeField({ form, saved }: { form: GroupForm; saved?: RequisitionGroup }) {
  const { data } = useSuspenseQuery(REQUISITION_GROUP_LOOKUPS.nodes);
  const nodes = useMemo(
    () =>
      saved && !data.some((node) => node.id === saved.supervisoryNode.id)
        ? [...data, saved.supervisoryNode]
        : data,
    [data, saved],
  );
  return <NodeControl form={form} readOnly={false} nodes={nodes} />;
}

function NodeControl({
  form,
  readOnly,
  nodes,
}: {
  form: GroupForm;
  readOnly: boolean;
  nodes: RequisitionGroup['supervisoryNode'][];
}) {
  const { t } = useTranslation();
  const items = useMemo(
    () => nodes.map((node) => ({ value: node.id, label: node.name, description: node.code })),
    [nodes],
  );
  return (
    <form.AppField name="nodeId">
      {(field) => (
        <field.ComboboxField
          items={items}
          label={t('requisition-groups.form.node')}
          placeholder={t('requisition-groups.form.pick-node')}
          clearLabel={t('requisition-groups.form.clear-node')}
          emptyMessage={t('requisition-groups.form.no-options')}
          disabled={readOnly}
          required={!readOnly}
        />
      )}
    </form.AppField>
  );
}

export function GeneralFieldsSkeleton({ readOnly, t }: { readOnly: boolean; t: TFunction }) {
  return (
    <FieldGroup>
      <div className="grid gap-x-6 gap-y-5 @3xl/main:grid-cols-2">
        {GENERAL_FIELDS[readOnly ? 'view' : 'edit'].map(({ name, labelKey }) => (
          <FieldSkeleton key={name} label={t(labelKey)} required={!readOnly} />
        ))}
      </div>
    </FieldGroup>
  );
}
