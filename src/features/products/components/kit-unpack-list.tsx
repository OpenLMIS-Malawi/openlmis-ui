import { revalidateLogic, useStore } from '@tanstack/react-form';
import { BoxesIcon, Loader2Icon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useMemo, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  DataTableCard,
  DataTableEmpty,
  DataTableHeaderLabel,
  DataTableToolbar,
} from '@/components/data-table/data-table';
import { CardActions } from '@/components/display/card-actions';
import {
  CardBand,
  CardControlRow,
  CardList,
  CardListItem,
  CardRows,
} from '@/components/display/card-list';
import { ErrorAlert } from '@/components/display/dialog-parts';
import { DiscardChangesDialog } from '@/components/display/discard-changes-dialog';
import { useAppForm } from '@/components/form/form';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { WorkspaceFooterPortal } from '@/components/workspace/workspace-tabs';
import { KitProductsDialog } from '@/features/products/components/kit-products-dialog';
import { useProductSave } from '@/features/products/hooks/use-product-save';
import {
  hasKitChanges,
  kitFormSchema,
  toKitBody,
  toKitFormValues,
  toKitRow,
} from '@/features/products/lib/kit-form';
import type { Product, ProductDetail } from '@/features/products/lib/types';
import { productName } from '@/features/reference-data/lib/product-name';
import { useCardLayout } from '@/hooks/use-card-view';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { apiErrorText } from '@/lib/api-error';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

const FORM_ID = 'kit-unpack-list-form';

type KitUnpackListProps = {
  kit: ProductDetail;
  products: readonly Product[];
  readOnly: boolean;
  adding: boolean;
  onAddOpen: () => void;
  onAddClose: () => void;
  onDone: () => void;
};

export function KitUnpackList({
  kit,
  products,
  readOnly,
  adding,
  onAddOpen,
  onAddClose,
  onDone,
}: KitUnpackListProps) {
  const { t } = useTranslation();
  const save = useProductSave(kit.id);
  const leaving = useRef(false);
  const listRegion = useRef<HTMLElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const kitLabel = productName(kit);
  const { measure, cards } = useCardLayout<HTMLFormElement>();

  const form = useAppForm({
    defaultValues: toKitFormValues(kit, products),
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: kitFormSchema() },
    onSubmit: ({ value }) =>
      save
        .mutateAsync((latest) => toKitBody(value, latest), {
          onSuccess: (saved) => {
            toast.success(t('products.kit.saved-title'), {
              description: t('products.kit.saved', { product: kitLabel }),
            });
            if (hasKitChanges(form.state.values, saved)) return;
            leaving.current = true;
            if (!guard.leaveIfAsked()) onDone();
          },
        })
        .catch(() => undefined),
  });

  const changed = useStore(form.store, (state) => hasKitChanges(state.values, kit));
  const guard = useDiscardGuard(changed, { allowLeave: () => leaving.current });
  const rows = useStore(form.store, (state) => state.values.children);
  const removeRow = (index: number) => {
    flushSync(() => form.removeFieldValue('children', index));
    const buttons = listRegion.current?.querySelectorAll<HTMLButtonElement>('[data-kit-remove]');
    (buttons?.[Math.min(index, buttons.length - 1)] ?? addButton.current)?.focus();
  };
  const inKit = useMemo(() => new Set(rows.map((row) => row.id)), [rows]);

  const rowFields = (row: (typeof rows)[number], index: number) => {
    const name = row.name || row.code;
    return {
      name,
      quantity: (
        <form.AppField name={`children[${index}].quantity`}>
          {(field) => (
            <field.NumberField
              disabled={readOnly}
              label={t('products.kit.quantity-of', { product: name })}
              layout="inline"
              required
            />
          )}
        </form.AppField>
      ),
      actions:
        !readOnly &&
        (cards ? (
          <CardActions
            label={t('card-actions.actions-for', { name })}
            actions={[
              {
                id: 'remove',
                icon: <Trash2Icon />,
                label: t('products.kit.remove-product', { product: name }),
                destructive: true,
                data: { 'data-kit-remove': '' },
                onSelect: () => removeRow(index),
              },
            ]}
          />
        ) : (
          <Button
            aria-label={t('products.kit.remove-product', { product: name })}
            data-kit-remove=""
            onClick={() => removeRow(index)}
            size="icon-sm"
            type="button"
            variant="destructive"
          >
            <Trash2Icon />
          </Button>
        )),
    };
  };
  const empty = (
    <DataTableEmpty
      description={t(readOnly ? 'products.kit.empty-read-only' : 'products.kit.empty-description')}
      icon={<BoxesIcon />}
      title={t('products.kit.empty-title')}
    />
  );

  const addProducts = (picked: Product[]) =>
    form.setFieldValue('children', (current) => [
      ...current,
      ...picked.map((product) => toKitRow(product)),
    ]);

  return (
    <>
      <form
        className="flex flex-col gap-4"
        id={FORM_ID}
        ref={measure}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (changed) void form.handleSubmit();
        }}
      >
        {!readOnly && (
          <DataTableToolbar>
            <div className="w-full @2xl/main:ms-auto @2xl/main:w-auto">
              <Button
                data-tour={TOUR_ANCHORS.editorAdd}
                size="lg"
                onClick={onAddOpen}
                ref={addButton}
                type="button"
                width="full"
              >
                <PlusIcon data-icon="inline-start" />
                {t('products.kit.add')}
              </Button>
            </div>
          </DataTableToolbar>
        )}
        {save.isError && (
          <ErrorAlert
            description={apiErrorText(save.error, 'error.description', t, { write: true })}
            title={t('products.kit.save-error-title')}
          />
        )}
        <section
          aria-label={t('products.kit.products')}
          data-tour={TOUR_ANCHORS.listTable}
          ref={listRegion}
        >
          {cards ? (
            <CardList empty={rows.length === 0 && empty}>
              {rows.map((row, index) => {
                const fields = rowFields(row, index);
                return (
                  <CardListItem key={row.id}>
                    <CardBand>
                      <span className="flex min-w-0 flex-col wrap-anywhere">
                        <bdi>{fields.name}</bdi>
                        {row.name && (
                          <span className="font-normal text-muted-foreground text-xs" dir="ltr">
                            {row.code}
                          </span>
                        )}
                      </span>
                      {fields.actions && <div className="shrink-0">{fields.actions}</div>}
                    </CardBand>
                    <CardRows>
                      <CardControlRow label={t('products.kit.quantity')}>
                        {fields.quantity}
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
                        <DataTableHeaderLabel>{t('products.kit.product')}</DataTableHeaderLabel>
                      </TableHead>
                      <TableHead>
                        <DataTableHeaderLabel>{t('products.kit.quantity')}</DataTableHeaderLabel>
                      </TableHead>
                      {!readOnly && (
                        <TableHead>
                          <span className="sr-only">{t('products.actions')}</span>
                        </TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row, index) => {
                      const fields = rowFields(row, index);
                      return (
                        <TableRow key={row.id}>
                          <TableCell>
                            <span className="flex flex-col whitespace-normal break-words">
                              <span className="font-medium" dir="auto">
                                {fields.name}
                              </span>
                              {row.name && (
                                <span className="text-muted-foreground text-xs" dir="ltr">
                                  {row.code}
                                </span>
                              )}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="w-20 @md/main:w-28">{fields.quantity}</div>
                          </TableCell>
                          {fields.actions && (
                            <TableCell>
                              <div className="flex justify-end">{fields.actions}</div>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </DataTableCard>
          )}
        </section>
      </form>
      <WorkspaceFooterPortal width="default">
        <Button
          disabled={save.isPending}
          focusableWhenDisabled={save.isPending}
          onClick={onDone}
          size="lg"
          variant="outline"
        >
          {t(readOnly ? 'products.edit.back' : 'products.edit.cancel')}
        </Button>
        {!readOnly && (
          <Button
            data-tour={!changed || save.isPending ? undefined : TOUR_ANCHORS.editorActions}
            disabled={!changed || save.isPending}
            focusableWhenDisabled={save.isPending}
            form={FORM_ID}
            size="lg"
            type="submit"
          >
            {save.isPending && <Loader2Icon className="animate-spin" data-icon="inline-start" />}
            {t('products.kit.save')}
          </Button>
        )}
      </WorkspaceFooterPortal>
      <KitProductsDialog
        inKit={inKit}
        kitId={kit.id}
        onAdd={addProducts}
        onClose={onAddClose}
        open={adding && !readOnly}
      />
      <DiscardChangesDialog description={t('products.kit.discard-description')} {...guard.dialog} />
    </>
  );
}
