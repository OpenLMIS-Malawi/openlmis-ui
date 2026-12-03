import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { PlugIcon, TriangleAlertIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ListError } from '@/components/app-shell/list-error';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import { Alert, AlertAction, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import {
  Workspace,
  WorkspaceContent,
  WorkspaceDescription,
  WorkspaceHeader,
  WorkspaceHeading,
  WorkspaceIcon,
  WorkspaceTitle,
} from '@/components/workspace/workspace';
import { setOneNetworkEnabled } from '@/features/one-network/api/api';
import { oneNetworkStatusOptions } from '@/features/one-network/api/queries';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText, isApiTimeout, keyedApiErrorText, serverMessageKey } from '@/lib/api-error';
import { isOnline, useOnline } from '@/lib/online';
import { reportApiError } from '@/lib/report-error';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

export function OneNetworkIntegration() {
  const { t } = useTranslation();
  return (
    <Workspace width="form">
      <IntegrationHeader />
      <WorkspaceContent>
        <QueryBoundary
          errorComponent={({ error, reset }) => (
            <ListError
              title={t('one-network.load-error-title')}
              description={t('one-network.load-error-description')}
              error={error}
              reset={reset}
            />
          )}
          pendingFallback={<IntegrationBodyPending />}
          resetKey="one-network"
        >
          <IntegrationStatus />
        </QueryBoundary>
      </WorkspaceContent>
    </Workspace>
  );
}

export function OneNetworkIntegrationPending() {
  return (
    <Workspace width="form">
      <IntegrationHeader />
      <WorkspaceContent>
        <IntegrationBodyPending />
      </WorkspaceContent>
    </Workspace>
  );
}

function IntegrationHeader() {
  const { t } = useTranslation();
  return (
    <WorkspaceHeader>
      <WorkspaceHeading>
        <WorkspaceIcon>
          <PlugIcon />
        </WorkspaceIcon>
        <WorkspaceTitle>{t('one-network.title')}</WorkspaceTitle>
        <WorkspaceDescription>{t('one-network.description')}</WorkspaceDescription>
      </WorkspaceHeading>
    </WorkspaceHeader>
  );
}

function IntegrationBodyPending() {
  return (
    <div aria-busy className="flex flex-col gap-4">
      <div className="h-5 w-full max-w-sm">
        <Skeleton />
      </div>
      <div className="h-9 w-full @xl/main:w-40">
        <Skeleton />
      </div>
    </div>
  );
}

function IntegrationStatus() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(oneNetworkStatusOptions());
  const enabled = data?.enabled === true;
  const online = useOnline();
  const { mutateAsync, isCurrent } = useSessionMutation({ mutationFn: setOneNetworkEnabled });
  const running = useRef(false);
  const [pending, setPending] = useState<'enable' | 'disable' | 'check' | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);

  async function changeOrCheck(action: NonNullable<typeof pending>) {
    if (running.current || !isOnline() || !isCurrent()) return;
    running.current = true;
    setPending(action);
    try {
      if (action !== 'check') {
        try {
          await mutateAsync(action === 'enable');
        } catch (error) {
          if (!isCurrent()) return;
          reportApiError(error);
          const status = isAxiosError(error) ? error.response?.status : undefined;
          let description: string | null;
          if (isApiTimeout(error) || status === 504) {
            description = t('one-network.timeout');
          } else if (status === 403) {
            description =
              keyedApiErrorText(serverMessageKey(error), undefined, t) ?? t('one-network.refused');
          } else {
            description = apiErrorText(error, 'error.description', t, { write: true });
          }
          if (description !== null) toast.error(t('one-network.error-title'), { description });
        }
      }

      if (!isCurrent()) return;
      try {
        await queryClient.fetchQuery({ ...oneNetworkStatusOptions(), staleTime: 0 });
        if (isCurrent()) setUnconfirmed(false);
      } catch (error) {
        if (!isCurrent()) return;
        reportApiError(error);
        setUnconfirmed(true);
      }
    } finally {
      running.current = false;
      if (isCurrent()) setPending(null);
    }
  }

  const switching = pending === 'enable' || pending === 'disable';

  return (
    <div className="flex flex-col gap-4">
      <p aria-live="polite" className="text-sm" data-tour={TOUR_ANCHORS.oneNetworkStatus}>
        {t(enabled ? 'one-network.enabled-message' : 'one-network.disabled-message')}
      </p>
      <div className="grid @xl/main:self-start" data-tour={TOUR_ANCHORS.oneNetworkToggle}>
        <Button
          disabled={!online || pending !== null || unconfirmed}
          onClick={() => void changeOrCheck(enabled ? 'disable' : 'enable')}
          size="lg"
        >
          {switching && <Spinner aria-hidden data-icon="inline-start" />}
          {t(
            switching
              ? pending === 'enable'
                ? 'one-network.enabling'
                : 'one-network.disabling'
              : enabled
                ? 'one-network.disable'
                : 'one-network.enable',
          )}
        </Button>
      </div>
      {unconfirmed && (
        <Alert actionLayout="inline" variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>{t('one-network.unconfirmed')}</AlertTitle>
          <AlertAction>
            <Button
              disabled={!online || pending !== null}
              onClick={() => void changeOrCheck('check')}
              size="sm"
              variant="warning"
            >
              {pending === 'check' && <Spinner aria-hidden data-icon="inline-start" />}
              {t('one-network.check-again')}
            </Button>
          </AlertAction>
        </Alert>
      )}
    </div>
  );
}
