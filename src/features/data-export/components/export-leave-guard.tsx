import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { DiscardChangesDialog } from '@/components/display/discard-changes-dialog';
import {
  cancelExport,
  getExportJob,
  subscribeExportJob,
} from '@/features/data-export/lib/export-job';
import { type LeaveIntent, useLeaveGuard } from '@/hooks/use-leave-guard';

type PendingLeave = { proceed: () => void; intent: LeaveIntent };

/** While an export runs, Back To Legacy, an update or signing out asks before stopping it. */
export function ExportLeaveGuard() {
  const { t } = useTranslation();
  const running = useSyncExternalStore(
    subscribeExportJob,
    () => getExportJob().status === 'running',
  );
  const [pendingLeave, setPendingLeave] = useState<PendingLeave | null>(null);
  const ask = useCallback(
    (proceed: () => void, intent: LeaveIntent) => setPendingLeave({ proceed, intent }),
    [],
  );
  useLeaveGuard(running, ask);

  // The export finished while the user was deciding, so nothing is lost by leaving.
  useEffect(() => {
    if (running || !pendingLeave) return;
    setPendingLeave(null);
    pendingLeave.proceed();
  }, [running, pendingLeave]);

  const signingOut = pendingLeave?.intent === 'sign-out';
  return (
    <DiscardChangesDialog
      open={running && pendingLeave !== null}
      title={t('data-export.leave-title')}
      description={t(
        signingOut ? 'data-export.sign-out-description' : 'data-export.leave-description',
      )}
      actionLabel={t(signingOut ? 'data-export.stop-and-sign-out' : 'data-export.stop-and-leave')}
      cancelLabel={t('data-export.keep-exporting')}
      signingOut={signingOut}
      onKeepEditing={() => setPendingLeave(null)}
      onDiscard={() => {
        const leave = pendingLeave;
        setPendingLeave(null);
        cancelExport();
        leave?.proceed();
      }}
    />
  );
}
