import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { AlertTriangleIcon, CircleXIcon, EllipsisIcon, Trash2Icon } from 'lucide-react';
import { type ReactElement, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useOfflineNavigationDialog } from '@/components/app-shell/offline-navigation';
import { formatTimestamp } from '@/components/form/date-value';
import { SettingsList } from '@/components/form/settings-list';
import { useDialogTarget } from '@/components/form-dialog/use-dialog-target';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  DeviceEventLines,
  EventDetailItem,
} from '@/features/stock-events/components/device-event-lines';
import {
  canRemoveDeviceEvent,
  DeviceEventRemoval,
  removeKey,
} from '@/features/stock-events/components/device-event-removal';
import { EventStatus } from '@/features/stock-events/components/event-status';
import { useRefusedEventRetry } from '@/features/stock-events/hooks/use-refused-event-retry';
import { announceDeviceSave } from '@/features/stock-events/lib/device-save-announcement';
import { EVENT_KINDS } from '@/features/stock-events/lib/event-kinds';
import { refreshAfterStockEventAccepted } from '@/features/stock-events/lib/refresh-after-stock-event-accepted';
import { refusalMessage } from '@/features/stock-events/lib/refusal-message';
import { createStockEventContext } from '@/features/stock-events/lib/stock-event-local';
import type { QueuedStockEvent } from '@/features/stock-events/lib/stock-event-queue';
import {
  copyRefusedEvent,
  type DeviceEvent,
  resolveUncertain,
  sameDeviceAttempt,
} from '@/features/stock-events/lib/stock-event-sync';
import { useDialogCardLayout } from '@/hooks/use-card-view';
import { useMenuOpensDialog } from '@/hooks/use-menu-opens-dialog';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { recordLabel } from '@/lib/facility-program-selection';
import { useOnline } from '@/lib/online';

const confirmationCopy = {
  recorded: { title: 'offline-events.recorded', warning: 'offline-events.recorded-warning' },
  resend: { title: 'offline-events.send-again', warning: 'offline-events.duplicate-warning' },
  copy: { title: 'offline-events.copy', warning: 'offline-events.copy-warning' },
} as const;
const pauseCopy = {
  'access-changed': {
    title: 'offline-events.access-changed',
    description: 'offline-events.access-changed-description',
  },
  'draft-changed': {
    title: 'offline-events.draft-changed',
    description: 'offline-events.draft-changed-description',
  },
} as const;

type RecoveryConfirmation = {
  choice: keyof typeof confirmationCopy;
  event: DeviceEvent;
};

export function DeviceEventRecovery({
  event,
  canView,
  canSend,
  timeZone,
  onClose,
  onCopied,
  onRemoved,
  refreshOfflineDownload,
}: {
  event: DeviceEvent;
  canView: boolean;
  canSend: boolean;
  timeZone?: string;
  onClose: () => void;
  onCopied?: () => void;
  onRemoved?: () => void;
  refreshOfflineDownload?: (refreshKey: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const online = useOnline();
  const descriptionId = useId();
  const connectionId = useId();
  const sendReasonId = useId();
  const copyReasonId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const offlineNavigation = useOfflineNavigationDialog();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [removing, setRemoving] = useState<DeviceEvent | null>(null);
  if (removing && !sameDeviceAttempt(removing, event)) setRemoving(null);
  const [confirmation, setConfirmation] = useState<RecoveryConfirmation | null>(null);
  if (confirmation && !sameDeviceAttempt(confirmation.event, event)) setConfirmation(null);
  const confirmationTarget = useDialogTarget(confirmation ?? undefined, () =>
    setConfirmation(null),
  );
  const confirmationShown = confirmationTarget.shown;
  const operation = useSessionMutation({
    mutationFn: async ({ choice, event }: RecoveryConfirmation) => {
      const context = createStockEventContext(event);
      if (choice === 'resend' && !canSend) return false;
      if (choice === 'copy')
        return event.error && EVENT_KINDS[event.kind].editorRoute
          ? copyRefusedEvent(context, event.error)
          : undefined;
      return resolveUncertain(context, event as QueuedStockEvent, choice);
    },
    retry: false,
  });
  const retry = useRefusedEventRetry(
    event,
    canSend,
    () => {
      onRemoved?.();
      onClose();
    },
    onClose,
  );
  const pending = operation.isPending || retry.pending;
  const { measure, cards: compact } = useDialogCardLayout('xl');
  const act = async (confirmation: RecoveryConfirmation) => {
    const { choice, event } = confirmation;
    const editorRoute = EVENT_KINDS[event.kind].editorRoute;
    try {
      const changed = await operation.mutateAsync(confirmation);
      if (!operation.isCurrent()) return;
      setConfirmation(null);
      if (changed) {
        if (choice === 'recorded') {
          refreshAfterStockEventAccepted(queryClient, event, refreshOfflineDownload);
          announceDeviceSave('offline-events.recorded-by-you');
        }
        if (choice === 'resend') announceDeviceSave('offline-events.status-queued');
        if (choice === 'copy' && onCopied) onCopied();
        else if (choice === 'copy' && editorRoute)
          await navigate({
            to: editorRoute,
            params: { programId: event.programId },
            replace: true,
          });
        else {
          onRemoved?.();
          onClose();
        }
      } else {
        toast.warning(t('offline-events.changed-title'), {
          description: t('offline-events.changed-description'),
        });
        onClose();
      }
    } catch {
      if (!operation.isCurrent()) return;
      toast.error(t('offline-events.action-failed'), {
        description: t('offline-events.action-failed-description'),
      });
    }
  };
  const stockChanged = event.error?.category === 'stock-changed';
  const fallbackReason = t('offline-events.refused-description');
  const reason = refusalMessage(event.error, t);
  const timestamp = (value?: number) =>
    value
      ? formatTimestamp(new Date(value).toISOString(), i18n.language, { time: 'short', timeZone })
      : '';
  const historyLink = event.receipt?.serverEventId ? (
    <Link
      to="/stock-management/transaction-history/$eventId"
      params={{ eventId: event.receipt.serverEventId }}
      preload={false}
    />
  ) : (
    <Link
      to="/stock-management/transaction-history"
      search={{
        mode: 'my',
        facilityId: event.facilityId,
        programId: event.programId,
        type: EVENT_KINDS[event.kind].historyType,
      }}
      preload={false}
    />
  );
  const actions: RecoveryAction[] = [
    ...(canView
      ? [
          {
            id: 'history',
            label: t('offline-events.history'),
            link: historyLink,
            unavailable: !online,
            describedBy: !online ? connectionId : undefined,
            onSelect: online
              ? undefined
              : (target: HTMLElement | null) => offlineNavigation.show(target),
          },
        ]
      : []),
    ...(retry.available
      ? [
          {
            id: 'retry',
            label: t('offline-events.retry-refused'),
            disabled: pending || !canSend,
            focusableWhenDisabled: true,
            describedBy: !canSend ? sendReasonId : undefined,
            onSelect: () => void retry.retry(),
          },
        ]
      : []),
    ...(event.status === 'uncertain'
      ? [
          {
            id: 'recorded',
            label: t('offline-events.recorded'),
            disabled: pending,
            onSelect: () => setConfirmation({ choice: 'recorded', event }),
          },
          {
            id: 'resend',
            label: t('offline-events.send-again'),
            disabled: pending || !canSend,
            focusableWhenDisabled: true,
            describedBy: !canSend ? sendReasonId : undefined,
            onSelect: () => setConfirmation({ choice: 'resend', event }),
          },
        ]
      : []),
    ...(event.status === 'refused' && EVENT_KINDS[event.kind].editorRoute
      ? [
          {
            id: 'copy',
            label: t('offline-events.copy'),
            disabled: pending || !!event.error?.resolvedAt,
            focusableWhenDisabled: true,
            describedBy: event.error?.resolvedAt ? copyReasonId : undefined,
            onSelect: () => setConfirmation({ choice: 'copy', event }),
          },
        ]
      : []),
    ...(canRemoveDeviceEvent(event)
      ? [
          {
            id: 'remove',
            label: t(removeKey(event)),
            destructive: true,
            disabled: pending,
            onSelect: () => setRemoving(event),
          },
        ]
      : []),
  ];
  const mainAction = ['retry', 'copy', 'history']
    .map((id) => actions.find((action) => action.id === id))
    .find((action) => action !== undefined);
  const menuActions = actions.filter((action) => action !== mainAction);
  const loneRemoval =
    menuActions.length === 1 && menuActions[0].destructive ? menuActions[0] : undefined;
  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open && !pending) onClose();
        }}
      >
        <DialogContent
          size="xl"
          layout="scroll"
          aria-describedby={descriptionId}
          initialFocus={closeRef}
        >
          <DialogHeader>
            <DialogTitle>{t('offline-events.details')}</DialogTitle>
            <p className="sr-only" id={descriptionId}>
              {t(EVENT_KINDS[event.kind].copy.eventType)}.{' '}
              {t(
                event.receipt?.source === 'user'
                  ? 'offline-events.recorded-by-you'
                  : `offline-events.status-${event.status}`,
              )}
            </p>
          </DialogHeader>
          <div className="shrink-0 min-w-0" ref={measure}>
            <SettingsList density="compact">
              <EventDetailItem label={t('offline-events.pending-event')}>
                <span className="inline-flex flex-wrap items-center justify-end gap-2">
                  <span>{t(EVENT_KINDS[event.kind].copy.eventType)}</span>
                  <EventStatus event={event} />
                </span>
              </EventDetailItem>
              {[
                [t('facility-program.facility'), recordLabel(event.facility)],
                [t('facility-program.program'), recordLabel(event.program)],
                [t('offline-events.queued-at'), timestamp(event.queuedAt)],
                [t('offline-events.attempted-at'), timestamp(event.attemptStartedAt)],
                [t('offline-events.signature'), event.payload.signature],
                ...(event.receipt
                  ? [
                      [t('offline-events.server-event-id'), event.receipt.serverEventId],
                      [t('stock-event.document-number'), event.receipt.documentNumber],
                    ]
                  : []),
              ]
                .filter(([, value]) => value != null && value !== '')
                .map(([label, value]) => (
                  <EventDetailItem key={label} label={label}>
                    <span dir="auto">{value}</span>
                  </EventDetailItem>
                ))}
            </SettingsList>
          </div>
          <div
            data-event-lines-region
            className="min-h-0 min-w-0 flex flex-col gap-3 overflow-y-auto"
          >
            {(stockChanged || event.status === 'refused') && (
              <Alert variant={stockChanged ? 'warning' : 'destructive'}>
                {stockChanged ? <AlertTriangleIcon /> : <CircleXIcon />}
                <AlertTitle>
                  {t(
                    stockChanged ? 'offline-events.stock-changed' : 'offline-events.status-refused',
                  )}
                </AlertTitle>
                <AlertDescription>
                  <div className="flex min-w-0 flex-col gap-2.5">
                    <div>
                      {t(
                        stockChanged
                          ? 'offline-events.stock-changed-description'
                          : 'offline-events.refused-description',
                      )}
                    </div>
                    {event.status === 'refused' && reason !== fallbackReason && (
                      <figure className="flex min-w-0 flex-col gap-1 border-s-2 border-current/30 ps-3">
                        <figcaption className="text-xs font-medium">
                          {t('offline-events.full-error')}
                        </figcaption>
                        <blockquote dir="auto" className="text-pretty break-words text-foreground">
                          {reason}
                        </blockquote>
                      </figure>
                    )}
                  </div>
                </AlertDescription>
              </Alert>
            )}
            {event.pauseReason && (
              <Alert variant="warning">
                <AlertTriangleIcon />
                <AlertTitle>{t(pauseCopy[event.pauseReason].title)}</AlertTitle>
                <AlertDescription>{t(pauseCopy[event.pauseReason].description)}</AlertDescription>
              </Alert>
            )}
            {event.status === 'uncertain' && (
              <>
                <Alert variant="warning">
                  <AlertTriangleIcon />
                  <AlertTitle>{t('offline-events.status-uncertain')}</AlertTitle>
                  <AlertDescription>{t('offline-events.uncertain-description')}</AlertDescription>
                </Alert>
                {canView ? (
                  <>
                    {!online && (
                      <p className="text-sm text-muted-foreground">
                        {t('offline-events.history-offline')}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {event.stockCards?.map((card) => (
                        <div key={card.id} className="max-w-full min-w-0">
                          <Button
                            width="full"
                            variant="outline"
                            onClick={(click) => {
                              if (!online) {
                                click.preventDefault();
                                offlineNavigation.show(click.currentTarget);
                              }
                            }}
                            aria-describedby={!online ? connectionId : undefined}
                            nativeButton={false}
                            role="link"
                            render={
                              <Link
                                to="/stock-management/stock-on-hand/$stockCardId"
                                params={{ stockCardId: card.id }}
                                preload={false}
                              />
                            }
                          >
                            <span className="truncate">
                              {t('offline-events.stock-card', {
                                product:
                                  event.lines.find(
                                    (line) =>
                                      line.orderable.id === card.orderableId &&
                                      (line.lot && 'id' in line.lot ? line.lot.id : null) ===
                                        (card.lotId ?? null),
                                  )?.orderable.fullProductName || card.orderableId,
                              })}
                            </span>
                          </Button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-sm">{t('offline-events.no-view')}</p>
                )}
              </>
            )}
            <DeviceEventLines event={event} />
          </div>
          {!online && canView && (
            <p id={connectionId} className="sr-only">
              {t('offline.connection-required')}
            </p>
          )}
          {!canSend && (event.status === 'uncertain' || retry.available) && (
            <p id={sendReasonId} className="text-sm text-muted-foreground">
              {t('offline-events.no-send')}
            </p>
          )}
          {event.status === 'refused' && event.error?.resolvedAt && (
            <p id={copyReasonId} className="text-sm text-muted-foreground">
              {t('offline-events.copy-resolved')}
            </p>
          )}
          <DialogFooter wrap>
            {compact ? (
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {menuActions.length > 0 && !loneRemoval && (
                  <RecoveryActionsMenu
                    actions={menuActions}
                    label={t('offline-events.more-actions')}
                  />
                )}
                {loneRemoval && <RemovalIconButton action={loneRemoval} />}
                {mainAction && (
                  <div className="flex-auto">
                    <RecoveryActionButton action={mainAction} fill />
                  </div>
                )}
                <div className="flex-auto">
                  <Button ref={closeRef} disabled={pending} onClick={onClose} width="full">
                    {t('offline-events.close')}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {actions.map((action) => (
                  <RecoveryActionButton action={action} key={action.id} />
                ))}
                <Button ref={closeRef} disabled={pending} onClick={onClose}>
                  {t('offline-events.close')}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
        {removing && (
          <DeviceEventRemoval
            event={removing}
            onClose={() => setRemoving(null)}
            onRemoved={() => {
              onRemoved?.();
              onClose();
            }}
          />
        )}
        <AlertDialog {...confirmationTarget.dialogProps(pending)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t(confirmationCopy[confirmationShown?.choice ?? 'resend'].title)}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t(confirmationCopy[confirmationShown?.choice ?? 'resend'].warning)}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={pending}>{t('offline-events.cancel')}</AlertDialogCancel>
              <Button
                disabled={pending}
                variant={confirmationShown?.choice === 'resend' ? 'destructive' : 'default'}
                onClick={() => {
                  if (confirmation) void act(confirmation);
                }}
              >
                {t(confirmationCopy[confirmationShown?.choice ?? 'resend'].title)}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Dialog>
      {offlineNavigation.dialog}
    </>
  );
}

type RecoveryAction = {
  id: string;
  label: string;
  destructive?: boolean;
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  unavailable?: boolean;
  describedBy?: string;
  link?: ReactElement;
  onSelect?: (target: HTMLElement | null) => void;
};

function RecoveryActionButton({ action, fill }: { action: RecoveryAction; fill?: boolean }) {
  return (
    <Button
      variant={action.destructive ? 'destructive' : 'outline'}
      width={fill ? 'full' : 'default'}
      disabled={action.disabled}
      focusableWhenDisabled={action.focusableWhenDisabled}
      aria-describedby={action.describedBy}
      nativeButton={!action.link}
      role={action.link ? 'link' : undefined}
      render={action.link}
      onClick={(click) => {
        if (!action.onSelect) return;
        click.preventDefault();
        action.onSelect(click.currentTarget);
      }}
    >
      {action.destructive && <Trash2Icon data-icon="inline-start" />}
      {action.label}
    </Button>
  );
}

function RemovalIconButton({ action }: { action: RecoveryAction }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={action.label}
            aria-describedby={action.describedBy}
            disabled={action.disabled}
            focusableWhenDisabled={action.focusableWhenDisabled}
            size="icon"
            variant="destructive"
            onClick={(click) => action.onSelect?.(click.currentTarget)}
          />
        }
      >
        <Trash2Icon />
      </TooltipTrigger>
      <TooltipContent>{action.label}</TooltipContent>
    </Tooltip>
  );
}

function RecoveryActionsMenu({ actions, label }: { actions: RecoveryAction[]; label: string }) {
  const menu = useMenuOpensDialog();
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <DropdownMenu onOpenChange={menu.onOpenChange}>
      <DropdownMenuTrigger
        render={<Button aria-label={label} ref={trigger} size="icon" variant="outline" />}
      >
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" finalFocus={menu.finalFocus} width="auto">
        {actions.map((action) => (
          <DropdownMenuItem
            key={action.id}
            disabled={action.disabled}
            aria-describedby={action.describedBy}
            data-unavailable={action.unavailable || undefined}
            render={action.link}
            variant={action.destructive ? 'destructive' : 'default'}
            onClick={(click) => {
              const select = action.onSelect;
              if (!select) return;
              click.preventDefault();
              menu.opensDialog(() => select(trigger.current))();
            }}
          >
            {action.destructive && <Trash2Icon />}
            {action.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
