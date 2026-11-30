import { Loader2Icon, RefreshCwIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOfflineFailure } from '@/components/app-shell/offline-notice';
import { ErrorAlert } from '@/components/display/dialog-parts';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { WorkspaceFooterPortal } from '@/components/workspace/workspace-tabs';
import { apiErrorText } from '@/lib/api-error';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

type SaveFeedbackProps = {
  conflict: boolean;
  error: unknown;
  reloadError: unknown;
  onReload: () => void;
};

export function SaveFeedback({ conflict, error, reloadError, onReload }: SaveFeedbackProps) {
  const { t } = useTranslation();
  const offline = useOfflineFailure(reloadError, onReload);

  if (conflict) {
    return (
      <Alert variant="warning">
        <RefreshCwIcon />
        <AlertTitle>{t('system-settings.conflict-title')}</AlertTitle>
        <AlertDescription>
          {offline
            ? t('offline.notice-description')
            : reloadError
              ? t('error.description')
              : t('system-settings.conflict-description')}
        </AlertDescription>
        <AlertAction>
          <Button onClick={onReload} size="sm" type="button" variant="outline">
            {t('system-settings.conflict-reload')}
          </Button>
        </AlertAction>
      </Alert>
    );
  }
  if (!error) return null;
  return (
    <ErrorAlert
      description={apiErrorText(error, 'error.description', t, {
        write: true,
      })}
      title={t('system-settings.save-error-title')}
    />
  );
}

type SettingsSaveFooterProps = {
  canSave: boolean;
  pending: boolean;
  onCancel: () => void;
  form: string;
};

export function SettingsSaveFooter({ canSave, pending, onCancel, form }: SettingsSaveFooterProps) {
  const { t } = useTranslation();
  return (
    <WorkspaceFooterPortal>
      <Button disabled={pending || !canSave} onClick={onCancel} size="lg" variant="outline">
        {t('system-settings.cancel')}
      </Button>
      <Button
        data-tour={pending || !canSave ? undefined : TOUR_ANCHORS.accountSave}
        disabled={pending || !canSave}
        form={form}
        size="lg"
        type="submit"
      >
        {pending && <Loader2Icon className="animate-spin" data-icon="inline-start" />}
        {t('system-settings.save')}
      </Button>
    </WorkspaceFooterPortal>
  );
}
