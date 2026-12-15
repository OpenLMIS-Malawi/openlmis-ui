import { useStore } from '@tanstack/react-form';
import { BuildingIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTableCard, DataTableHeaderLabel } from '@/components/data-table/data-table';
import { CardActions } from '@/components/display/card-actions';
import {
  CardBand,
  CardControlRow,
  CardList,
  CardListItem,
  CardRows,
} from '@/components/display/card-list';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { AddProgramDialog } from '@/features/facilities/components/add-facility-program-dialog';
import type { FacilityForm } from '@/features/facilities/components/facility-editor';
import type { FacilityFormValues } from '@/features/facilities/lib/facility-form';
import { programName } from '@/features/reference-data/lib/programs';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

export function ProgramsFields({ form, cards }: { form: FacilityForm; cards: boolean }) {
  const { t } = useTranslation();
  const rows = useStore(form.store, (state) => state.values.programs);
  const table = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const [adding, setAdding] = useState(false);

  const removeRow = (index: number) => {
    form.removeFieldValue('programs', index);
    // The pressed button is gone, so the next row's takes the focus, or Add Program.
    requestAnimationFrame(() => {
      const buttons = table.current?.querySelectorAll<HTMLElement>('[data-remove-program]');
      const next = buttons?.[Math.min(index, buttons.length - 1)];
      (next ?? addButton.current)?.focus();
    });
  };

  const rowFields = (row: FacilityFormValues['programs'][number], index: number) => {
    const name = programName(row);
    const named = (field: string) => t('facilities.form.row-label', { program: name, field });
    return {
      name,
      active: (
        <form.AppField name={`programs[${index}].supportActive`}>
          {(field) => (
            <field.SwitchField label={named(t('facilities.form.program-active'))} layout="inline" />
          )}
        </form.AppField>
      ),
      startDate: (
        <form.AppField name={`programs[${index}].supportStartDate`}>
          {(field) => (
            <field.DateField
              label={named(t('facilities.form.start-date'))}
              layout="inline"
              required={!row.saved}
            />
          )}
        </form.AppField>
      ),
      locallyFulfilled: (
        <form.AppField name={`programs[${index}].supportLocallyFulfilled`}>
          {(field) => (
            <field.SwitchField
              label={named(t('facilities.form.locally-fulfilled'))}
              layout="inline"
            />
          )}
        </form.AppField>
      ),
      remove:
        !row.saved &&
        (cards ? (
          <CardActions
            label={t('card-actions.actions-for', { name })}
            actions={[
              {
                id: 'remove',
                icon: <Trash2Icon />,
                label: t('facilities.form.remove-program', { program: name }),
                destructive: true,
                data: { 'data-remove-program': true },
                onSelect: () => removeRow(index),
              },
            ]}
          />
        ) : (
          <Button
            aria-label={t('facilities.form.remove-program', { program: name })}
            data-remove-program
            onClick={() => removeRow(index)}
            size="icon-sm"
            variant="destructive"
          >
            <Trash2Icon />
          </Button>
        )),
    };
  };

  const empty = (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <BuildingIcon />
        </EmptyMedia>
        <EmptyTitle>{t('facilities.form.no-programs-title')}</EmptyTitle>
        <EmptyDescription>{t('facilities.form.no-programs-description')}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button
          data-tour={TOUR_ANCHORS.editorAdd}
          onClick={() => setAdding(true)}
          ref={addButton}
          size="lg"
          variant="outline"
        >
          <PlusIcon data-icon="inline-start" />
          {t('facilities.form.add-program')}
        </Button>
      </div>
      <AddProgramDialog
        onAdd={(row) => form.pushFieldValue('programs', row)}
        onClose={() => setAdding(false)}
        open={adding}
        rows={rows}
      />
      <div data-tour={TOUR_ANCHORS.listTable} ref={table}>
        {cards ? (
          <CardList empty={rows.length === 0 && empty}>
            {rows.map((row, index) => {
              const fields = rowFields(row, index);
              return (
                <CardListItem key={row.id}>
                  <CardBand>
                    <bdi className="min-w-0 wrap-anywhere">{fields.name}</bdi>
                    {fields.remove && <div className="shrink-0">{fields.remove}</div>}
                  </CardBand>
                  <CardRows>
                    <CardControlRow label={t('facilities.form.program-active')} width="fit">
                      {fields.active}
                    </CardControlRow>
                    <CardControlRow label={t('facilities.form.start-date')}>
                      {fields.startDate}
                    </CardControlRow>
                    <CardControlRow label={t('facilities.form.locally-fulfilled')} width="fit">
                      {fields.locallyFulfilled}
                    </CardControlRow>
                  </CardRows>
                </CardListItem>
              );
            })}
          </CardList>
        ) : (
          <DataTableCard>
            {rows.length === 0 ? (
              empty
            ) : (
              <Table density="comfortable">
                <TableHeader surface="muted">
                  <TableRow>
                    <TableHead>
                      <DataTableHeaderLabel>{t('facilities.form.program')}</DataTableHeaderLabel>
                    </TableHead>
                    <TableHead>
                      <DataTableHeaderLabel>
                        {t('facilities.form.program-active')}
                      </DataTableHeaderLabel>
                    </TableHead>
                    <TableHead>
                      <DataTableHeaderLabel>{t('facilities.form.start-date')}</DataTableHeaderLabel>
                    </TableHead>
                    <TableHead>
                      <DataTableHeaderLabel>
                        {t('facilities.form.locally-fulfilled')}
                      </DataTableHeaderLabel>
                    </TableHead>
                    <TableHead>
                      <span className="sr-only">{t('facilities.form.actions')}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, index) => {
                    const fields = rowFields(row, index);
                    return (
                      <TableRow key={row.id}>
                        <TableCell>
                          <span className="whitespace-normal font-medium" dir="auto">
                            {fields.name}
                          </span>
                        </TableCell>
                        <TableCell>{fields.active}</TableCell>
                        <TableCell>
                          <div className="min-w-44">{fields.startDate}</div>
                        </TableCell>
                        <TableCell>{fields.locallyFulfilled}</TableCell>
                        <TableCell>
                          {fields.remove && <div className="flex justify-end">{fields.remove}</div>}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </DataTableCard>
        )}
      </div>
    </div>
  );
}
