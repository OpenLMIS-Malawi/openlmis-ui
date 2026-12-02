import { isAxiosError } from 'axios';
import i18n, { type TFunction } from 'i18next';
import { toast } from 'sonner';
import { exportData } from '@/features/data-export/api/api';
import { EXPORT_FILENAME } from '@/features/data-export/lib/types';
import { isUnloadAllowed } from '@/hooks/use-leave-guard';
import { apiErrorText, isApiTimeout, isSilentApiError, serverMessageKey } from '@/lib/api-error';
import { downloadFile } from '@/lib/download-file';
import { reportApiError } from '@/lib/report-error';
import { getSessionScope, subscribeSessionScope } from '@/lib/session-scope';

export type ExportJob =
  | { status: 'idle' }
  | { status: 'running'; files: readonly string[] }
  | { status: 'failed'; files: readonly string[]; error: unknown };

const TOAST_ID = 'data-export';
const IDLE: ExportJob = { status: 'idle' };

let job: ExportJob = IDLE;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();

function update(next: ExportJob) {
  job = next;
  for (const listener of listeners) listener();
}

export const getExportJob = () => job;

// Another user signing in sees none of the previous user's export, running or failed.
subscribeSessionScope(() => {
  controller?.abort();
  if (job.status !== 'idle') update(IDLE);
});

export function subscribeExportJob(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A gateway that gave up reads as a slow export, not a lost connection. */
export function exportErrorText(error: unknown, t: TFunction) {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  if (isApiTimeout(error) || status === 504) return t('data-export.timeout');
  if (status !== undefined && status >= 500 && !serverMessageKey(error))
    return t('data-export.server-error');
  return apiErrorText(error, 'data-export.server-error', t);
}

// Reloading or closing the tab would drop the export, so the browser asks first.
function keepTabOpen(event: BeforeUnloadEvent) {
  if (isUnloadAllowed()) return;
  event.preventDefault();
  event.returnValue = '';
}

export function cancelExport() {
  controller?.abort();
}

export function clearExportFailure() {
  if (job.status === 'failed') update(IDLE);
}

/** Runs one export at a time outside any page, so the user can keep working while it builds. */
export function startExport(files: readonly string[]) {
  if (job.status === 'running') return;
  const t = i18n.t;
  const current = new AbortController();
  controller = current;
  const scope = getSessionScope();
  window.addEventListener('beforeunload', keepTabOpen);
  update({ status: 'running', files });
  toast.loading(t('data-export.running-title'), {
    id: TOAST_ID,
    description: t('data-export.running-description'),
    action: { label: t('data-export.cancel'), onClick: cancelExport },
  });

  void exportData(files, current.signal)
    .then(({ blob, filename }) => {
      if (current.signal.aborted || scope !== getSessionScope()) {
        toast.dismiss(TOAST_ID);
        update(IDLE);
        return;
      }
      const name = filename || EXPORT_FILENAME;
      downloadFile(blob, name);
      toast.success(t('data-export.success-title'), {
        id: TOAST_ID,
        description: t('data-export.success-description', { filename: name }),
        action: undefined,
      });
      update(IDLE);
    })
    .catch((error: unknown) => {
      if (current.signal.aborted || isSilentApiError(error) || scope !== getSessionScope()) {
        toast.dismiss(TOAST_ID);
        update(IDLE);
        return;
      }
      reportApiError(error);
      toast.error(t('data-export.error-title'), {
        id: TOAST_ID,
        description: exportErrorText(error, t),
        action: undefined,
      });
      update({ status: 'failed', files, error });
    })
    .finally(() => {
      window.removeEventListener('beforeunload', keepTabOpen);
      if (controller === current) controller = null;
    });
}
