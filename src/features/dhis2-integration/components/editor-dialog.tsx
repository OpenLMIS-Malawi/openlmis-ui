import { type ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogLoadError, DialogNotFound, FieldSkeleton } from '@/components/display/dialog-parts';
import { DiscardChangesDialog } from '@/components/display/discard-changes-dialog';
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
import { FieldGroup } from '@/components/ui/field';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { isNotFound } from '@/lib/http';

export type DialogProps = {
  target: string;
  onClose: () => void;
  finalFocus: () => HTMLButtonElement | true;
};

function leavesEditor(current: Record<string, unknown>, next: Record<string, unknown>) {
  return current.edit !== next.edit || current.tab !== next.tab;
}

export function EditorDialog({
  title,
  description,
  pending,
  dirty,
  saved,
  valid = true,
  finalFocus,
  onClose,
  onSubmit,
  children,
}: Omit<DialogProps, 'target'> & {
  title: string;
  description: string;
  pending: boolean;
  dirty: boolean;
  saved: boolean;
  valid?: boolean;
  onSubmit: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const guard = useDiscardGuard(dirty, {
    pending,
    allowLeave: () => saved,
    leavesSamePage: leavesEditor,
  });
  const done = useRef(false);
  useEffect(() => {
    if (saved && !done.current) {
      done.current = true;
      if (!guard.leaveIfAsked()) onClose();
    }
  }, [saved, guard.leaveIfAsked, onClose]);

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      finalFocus={finalFocus}
    >
      <FormDialogForm onSubmit={() => valid && !pending && onSubmit()}>
        <FormDialogHeader>
          <FormDialogTitle>{title}</FormDialogTitle>
          <FormDialogDescription>{description}</FormDialogDescription>
        </FormDialogHeader>
        <FormDialogBody>
          <FieldGroup>{children}</FieldGroup>
        </FormDialogBody>
        <FormDialogFooter>
          <FormDialogCancel disabled={pending}>{t('dialog.cancel')}</FormDialogCancel>
          <FormDialogSubmit disabled={!valid} pending={pending}>
            {t('dhis2.save')}
          </FormDialogSubmit>
        </FormDialogFooter>
      </FormDialogForm>
      <DiscardChangesDialog {...guard.dialog} description={t('dhis2.discard-description')} />
    </FormDialog>
  );
}

export function DialogLoading({
  title,
  labels,
  error,
  retry,
  onClose,
  finalFocus,
}: Omit<DialogProps, 'target'> & {
  title: string;
  labels: string[];
  error?: unknown;
  retry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <FormDialog open onOpenChange={(open) => !open && onClose()} finalFocus={finalFocus}>
      {isNotFound(error) ? (
        <DialogNotFound title={title} description={t('dhis2.not-found')} />
      ) : error ? (
        <DialogLoadError
          title={title}
          errorTitle={t('dhis2.load-error')}
          error={error}
          onRetry={retry}
        />
      ) : (
        <>
          <FormDialogHeader>
            <FormDialogTitle>{title}</FormDialogTitle>
          </FormDialogHeader>
          <FormDialogBody>
            <FieldGroup>
              {labels.map((label) => (
                <FieldSkeleton key={label} label={label} />
              ))}
            </FieldGroup>
          </FormDialogBody>
          <FormDialogFooter>
            <FormDialogCancel>{t('dialog.cancel')}</FormDialogCancel>
          </FormDialogFooter>
        </>
      )}
    </FormDialog>
  );
}
