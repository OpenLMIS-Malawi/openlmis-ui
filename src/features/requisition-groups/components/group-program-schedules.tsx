import { useStore } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import { createColumnHelper, useTable } from '@tanstack/react-table';
import type { TFunction } from 'i18next';
import { NetworkIcon, PlusIcon } from 'lucide-react';
import { type Ref, useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Block } from '@/components/app-shell/skeleton-block';
import {
  DataTable,
  DataTableEmpty,
  type DataTableFeatures,
  DataTableHeaderLabel,
  DataTableSkeleton,
  DataTableToolbar,
  dataTableFeatures,
} from '@/components/data-table/data-table';
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options';
import type { useColumnVisibility } from '@/components/data-table/responsive-columns';
import { TableCards, TableCardsSkeleton } from '@/components/display/table-cards';
import { FlagBadge } from '@/components/shared/flag-badge';
import { Button } from '@/components/ui/button';
import type { ProgramSchedule } from '@/features/reference-data/lib/types';
import { AddProgramScheduleDialog } from '@/features/requisition-groups/components/add-group-program-schedule-dialog';
import { REQUISITION_GROUP_LOOKUPS } from '@/features/requisition-groups/components/group-lookups';
import {
  focusAfterRemove,
  RemoveButton,
} from '@/features/requisition-groups/components/group-row-actions';
import type { GroupForm } from '@/features/requisition-groups/components/requisition-group-editor';
import { useCardView } from '@/hooks/use-card-view';
import { tableValue } from '@/lib/empty-value';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

const PROGRAM_COLUMNS = [
  { id: 'directDelivery', labelKey: 'requisition-groups.form.direct-delivery', hideBelow: '3xl' },
  { id: 'dropOffFacility', labelKey: 'requisition-groups.form.drop-off', hideBelow: 'xl' },
] as const;

const programColumn = createColumnHelper<DataTableFeatures, ProgramSchedule>();

function DropOffName({ id }: { id: string }) {
  const { data, isPending } = useQuery(REQUISITION_GROUP_LOOKUPS.facilities);
  if (isPending) return <Block className="h-4 w-24" />;
  return (
    <span className="whitespace-normal break-words" dir="auto">
      {tableValue(data?.find((facility) => facility.id === id)?.name)}
    </span>
  );
}

function programColumns(t: TFunction, remove?: (index: number) => void) {
  return programColumn.columns([
    programColumn.accessor((row) => tableValue(row.program.name), {
      id: 'program',
      cell: ({ getValue }) => (
        <span className="whitespace-normal break-words" dir="auto">
          {getValue()}
        </span>
      ),
      header: () => (
        <DataTableHeaderLabel>{t('requisition-groups.form.program')}</DataTableHeaderLabel>
      ),
    }),
    programColumn.accessor(
      (row) =>
        row.processingSchedule.name ?? row.processingSchedule.code ?? row.processingSchedule.id,
      {
        id: 'schedule',
        cell: ({ getValue }) => (
          <span className="whitespace-normal break-words" dir="auto">
            {getValue()}
          </span>
        ),
        header: () => (
          <DataTableHeaderLabel>
            {t('requisition-groups.form.schedule-column')}
          </DataTableHeaderLabel>
        ),
        meta: { label: t('requisition-groups.form.schedule-column') },
      },
    ),
    programColumn.display({
      id: 'dropOffFacility',
      header: () => (
        <DataTableHeaderLabel>{t('requisition-groups.form.drop-off')}</DataTableHeaderLabel>
      ),
      cell: ({ row }) =>
        row.original.dropOffFacility?.id ? (
          <DropOffName id={row.original.dropOffFacility.id} />
        ) : null,
      meta: { label: t('requisition-groups.form.drop-off') },
    }),
    programColumn.accessor('directDelivery', {
      meta: { className: 'w-36', label: t('requisition-groups.form.direct-delivery') },
      header: () => (
        <DataTableHeaderLabel>{t('requisition-groups.form.direct-delivery')}</DataTableHeaderLabel>
      ),
      cell: ({ getValue }) => (
        <FlagBadge
          value={getValue()}
          trueLabel={t('requisition-groups.form.yes')}
          falseLabel={t('requisition-groups.form.no')}
        />
      ),
    }),
    ...(remove
      ? [
          programColumn.display({
            id: 'actions',
            header: () => (
              <DataTableHeaderLabel>{t('requisition-groups.actions')}</DataTableHeaderLabel>
            ),
            meta: { className: 'w-24' },
            cell: ({ row }) => (
              <RemoveButton
                name={row.original.program.name ?? row.original.program.id}
                label={t('requisition-groups.form.remove-program', {
                  program: row.original.program.name ?? row.original.program.id,
                })}
                onClick={() => remove(row.index)}
              />
            ),
          }),
        ]
      : []),
  ]);
}

function useProgramColumnView() {
  const { columnView, ...rest } = useCardView(
    PROGRAM_COLUMNS,
    'requisition-group-programs.column-visibility',
  );
  return { view: columnView, ...rest };
}

function ProgramsToolbar({
  view,
  layout,
  readOnly,
  disabled = false,
  addRef,
  onAdd,
}: {
  view: ReturnType<typeof useColumnVisibility>;
  layout: 'table' | 'cards';
  readOnly: boolean;
  disabled?: boolean;
  addRef?: Ref<HTMLButtonElement>;
  onAdd?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <DataTableToolbar>
      <div className="ms-auto">
        <DataTableViewOptions
          size="lg"
          columns={PROGRAM_COLUMNS.map(({ id, labelKey }) => ({ id, label: t(labelKey) }))}
          disabled={disabled}
          layout={layout}
          visibility={view.visibility}
          onVisibilityChange={view.onVisibilityChange}
          onReset={view.onReset}
        />
      </div>
      {!readOnly && (
        <Button
          data-tour={disabled ? undefined : TOUR_ANCHORS.editorAdd}
          size="lg"
          ref={addRef}
          disabled={disabled}
          variant="outline"
          onClick={onAdd}
        >
          <PlusIcon data-icon="inline-start" />
          {t('requisition-groups.form.add-program')}
        </Button>
      )}
    </DataTableToolbar>
  );
}

export function ProgramSchedulesFields({ form, readOnly }: { form: GroupForm; readOnly: boolean }) {
  const { t } = useTranslation();
  const rows = useStore(form.store, (state) => state.values.schedules);
  const tableRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const [adding, setAdding] = useState(false);
  const { measure, view, cards, layout } = useProgramColumnView();
  const remove = useCallback(
    (index: number) => {
      form.removeFieldValue('schedules', index);
      focusAfterRemove(tableRef.current, index, addRef.current);
    },
    [form],
  );
  const columns = useMemo(
    () => programColumns(t, readOnly ? undefined : remove),
    [t, readOnly, remove],
  );
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: rows,
    getRowId: (row) => row.program.id,
    enableSorting: false,
    state: { columnVisibility: view.visibility },
  });
  const empty = (
    <DataTableEmpty
      title={t('requisition-groups.form.no-programs')}
      description={t(
        readOnly
          ? 'requisition-groups.form.no-programs-view-description'
          : 'requisition-groups.form.no-programs-description',
      )}
      icon={<NetworkIcon />}
    />
  );
  return (
    <div className="flex flex-col gap-4" ref={measure}>
      <ProgramsToolbar
        view={view}
        layout={layout}
        readOnly={readOnly}
        addRef={addRef}
        onAdd={() => setAdding(true)}
      />
      {!readOnly && (
        <AddProgramScheduleDialog
          open={adding}
          rows={rows}
          onClose={() => setAdding(false)}
          onAdd={(row) => form.pushFieldValue('schedules', row)}
        />
      )}
      <div ref={tableRef}>
        {cards ? (
          <TableCards table={table} title="program" empty={empty} />
        ) : (
          <DataTable table={table} empty={empty} />
        )}
      </div>
    </div>
  );
}

export function ProgramsSkeleton({ readOnly }: { readOnly: boolean }) {
  const { t } = useTranslation();
  const { measure, view, cards, layout } = useProgramColumnView();
  const columns = useMemo(() => programColumns(t, readOnly ? undefined : () => {}), [t, readOnly]);
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: [],
    enableSorting: false,
    state: { columnVisibility: view.visibility },
  });
  return (
    <div className="flex flex-col gap-4" ref={measure}>
      <ProgramsToolbar view={view} layout={layout} readOnly={readOnly} disabled />
      {cards ? (
        <TableCardsSkeleton table={table} title="program" rowCount={3} />
      ) : (
        <DataTableSkeleton table={table} rowCount={3} />
      )}
    </div>
  );
}
