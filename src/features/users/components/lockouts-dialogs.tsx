import { ChevronDownIcon, LockOpenIcon } from 'lucide-react';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import type { Picked } from '@/components/valid-assignments/selection';
import type { UnlockResults } from '@/features/users/api/api';

function Usernames({ names }: { names: readonly string[] }) {
  return (
    <ul className="flex flex-col gap-1 px-2 text-sm">
      {names.map((name) => (
        <li className="wrap-anywhere" key={name}>
          <bdi>{name}</bdi>
        </li>
      ))}
    </ul>
  );
}

export function UnlockConfirmation({
  picked,
  pending,
  online,
  error,
  onClose,
  onConfirm,
  trigger,
}: {
  picked: Picked | null;
  pending: boolean;
  online: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  const { t } = useTranslation();
  const count = picked?.size ?? 0;
  return (
    <AlertDialog
      open={count > 0}
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <AlertDialogContent finalFocus={trigger}>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <LockOpenIcon />
          </AlertDialogMedia>
          <AlertDialogTitle>{t('users.lockouts.confirm-title', { count })}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('users.lockouts.confirm-description', { count })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="max-h-48 overflow-auto">
          <Usernames names={picked ? [...picked.values()] : []} />
        </div>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t('dialog.cancel')}</AlertDialogCancel>
          <Button disabled={pending || !online} onClick={onConfirm}>
            {pending && <Spinner data-icon="inline-start" />}
            {t('users.lockouts.unlock')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function UnlockResultsDialog({
  result,
  finalFocus,
  onClose,
}: {
  finalFocus: RefObject<HTMLElement | null>;
  result: { outcome: UnlockResults; picked: Picked } | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const sections = result
    ? [
        { label: t('users.lockouts.unlocked'), ids: result.outcome.unlocked },
        { label: t('users.lockouts.not-found'), ids: result.outcome.notFound },
        { label: t('users.lockouts.failed'), ids: result.outcome.failed },
      ]
    : [];
  return (
    <Dialog
      open={!!result}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        finalFocus={() => {
          finalFocus.current?.focus();
          return false;
        }}
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>{t('users.lockouts.summary-title')}</DialogTitle>
        </DialogHeader>
        <div className="max-h-72 overflow-auto">
          <div className="flex flex-col gap-2">
            {sections.map(
              ({ label, ids }, index) =>
                (index === 0 || ids.length > 0) && (
                  <Collapsible key={label}>
                    <CollapsibleTrigger
                      render={<Button align="between" variant="outline" width="full" />}
                    >
                      {label}
                      <span className="flex items-center gap-2">
                        <Badge variant="secondary">
                          {t('users.lockouts.result-count', { count: ids.length })}
                        </Badge>
                        <ChevronDownIcon />
                      </span>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <Usernames names={ids.map((id) => result?.picked.get(id) ?? id)} />
                    </CollapsibleContent>
                  </Collapsible>
                ),
            )}
          </div>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>{t('dialog.close')}</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
