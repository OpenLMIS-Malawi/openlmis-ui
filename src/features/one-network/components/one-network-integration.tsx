import {
  skipToken,
  useIsFetching,
  useIsMutating,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { CircleCheckIcon, CircleOffIcon, PlugIcon, TriangleAlertIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ListError } from '@/components/app-shell/list-error';
import { QueryBoundary } from '@/components/app-shell/query-boundary';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { fetchOneNetworkStatus, setOneNetworkEnabled } from '@/features/one-network/api/api';
import { oneNetworkStatusOptions } from '@/features/one-network/api/queries';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText, isApiTimeout } from '@/lib/api-error';
import { useAppName } from '@/lib/app-configuration';
import { isRefused } from '@/lib/http';
import { queryKeys } from '@/lib/key-factory';
import { isOnline, useOnline } from '@/lib/online';
import { reportApiError } from '@/lib/report-error';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

const switchMutation = { mutationKey: queryKeys.oneNetwork.switch };
const statusQuery = { queryKey: queryKeys.oneNetwork.status };
const switchLabels = {
  enable: { idle: 'one-network.enable', pending: 'one-network.enabling' },
  disable: { idle: 'one-network.disable', pending: 'one-network.disabling' },
} as const;

export function OneNetworkIntegration() {
  const { t } = useTranslation();
  const appName = useAppName();
  return (
    <Workspace width="form">
      <IntegrationHeader />
      <WorkspaceContent>
        <QueryBoundary
          errorComponent={({ error, reset }) => (
            <ListError
              title={t('one-network.load-error-title')}
              description={t('one-network.load-error-description', { appName })}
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
  const appName = useAppName();
  return (
    <WorkspaceHeader>
      <WorkspaceHeading>
        <WorkspaceIcon>
          <PlugIcon />
        </WorkspaceIcon>
        <WorkspaceTitle>{t('one-network.title')}</WorkspaceTitle>
        <WorkspaceDescription>{t('one-network.description', { appName })}</WorkspaceDescription>
      </WorkspaceHeading>
    </WorkspaceHeader>
  );
}

function IntegrationBodyPending() {
  return (
    <div aria-busy className="h-28 w-full @xl/main:h-20">
      <Skeleton />
    </div>
  );
}

function IntegrationStatus() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(oneNetworkStatusOptions());
  const enabled = data?.enabled === true;
  const online = useOnline();
  const { mutateAsync, isCurrent } = useSessionMutation({
    ...switchMutation,
    mutationFn: setOneNetworkEnabled,
  });
  const switchInFlight = useIsMutating(switchMutation) > 0;
  const statusFetching = useIsFetching(statusQuery) > 0;
  const running = useRef(false);
  const [pending, setPending] = useState<'enable' | 'disable' | 'check' | null>(null);
  const unconfirmedKey = queryKeys.oneNetwork.unconfirmed;
  const { data: unconfirmed } = useQuery({
    queryKey: unconfirmedKey,
    queryFn: skipToken,
    initialData: false,
    gcTime: Infinity,
  });

  async function changeOrCheck(action: NonNullable<typeof pending>) {
    if (running.current || !isOnline() || !isCurrent()) return;
    if (queryClient.isMutating(switchMutation) > 0 || queryClient.isFetching(statusQuery) > 0)
      return;
    if (action !== 'check' && queryClient.getQueryData(unconfirmedKey)) return;
    running.current = true;
    setPending(action);
    let timedOut = false;
    try {
      if (action !== 'check') {
        try {
          await mutateAsync(action === 'enable');
        } catch (error) {
          if (!isCurrent()) return;
          reportApiError(error);
          timedOut = isApiTimeout(error) || (isAxiosError(error) && error.response?.status === 504);
          let description: string | null;
          if (timedOut) {
            description = t('one-network.timeout');
          } else if (isRefused(error)) {
            description = apiErrorText(error, 'one-network.refused', t, {
              write: true,
              allowServerMessage: false,
            });
          } else {
            description = apiErrorText(error, 'error.description', t, { write: true });
          }
          if (description !== null) toast.error(t('one-network.error-title'), { description });
        }
      }

      if (!isCurrent()) return;
      try {
        await queryClient.cancelQueries(statusQuery);
        if (!isCurrent()) return;
        await queryClient.fetchQuery({
          ...oneNetworkStatusOptions(),
          // Keep the explicit confirmation read running when the page unmounts.
          queryFn: () => fetchOneNetworkStatus(),
          staleTime: 0,
        });
        if (isCurrent()) queryClient.setQueryData(unconfirmedKey, timedOut);
      } catch (error) {
        if (!isCurrent()) return;
        reportApiError(error);
        queryClient.setQueryData(unconfirmedKey, true);
      }
    } finally {
      running.current = false;
      if (isCurrent()) setPending(null);
    }
  }

  const action = enabled ? 'disable' : 'enable';
  const switching = pending === 'enable' || pending === 'disable';
  const switchBusy = switching || switchInFlight || statusFetching;

  return (
    <div className="flex flex-col gap-4">
      <Alert
        actionLayout="inline-start"
        data-tour={TOUR_ANCHORS.oneNetworkStatus}
        role="status"
        variant={enabled ? 'success' : 'default'}
      >
        {enabled ? <CircleCheckIcon /> : <CircleOffIcon />}
        <AlertTitle>
          {t(enabled ? 'one-network.enabled-title' : 'one-network.disabled-title')}
        </AlertTitle>
        <AlertDescription>
          {t(enabled ? 'one-network.enabled-message' : 'one-network.disabled-message')}
        </AlertDescription>
        <AlertAction>
          <Button
            data-tour={TOUR_ANCHORS.oneNetworkToggle}
            disabled={!online || pending !== null || switchBusy || unconfirmed}
            onClick={() => void changeOrCheck(action)}
            variant={enabled ? 'destructive' : 'default'}
          >
            {switchBusy && pending !== 'check' && (
              <Spinner aria-hidden="true" data-icon="inline-start" role="presentation" />
            )}
            {t(switching ? switchLabels[pending].pending : switchLabels[action].idle)}
          </Button>
        </AlertAction>
      </Alert>
      {unconfirmed && (
        <Alert actionLayout="inline" variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>{t('one-network.unconfirmed')}</AlertTitle>
          <AlertAction>
            <Button
              disabled={!online || pending !== null || switchInFlight || statusFetching}
              onClick={() => void changeOrCheck('check')}
              size="sm"
              variant="warning"
            >
              {pending === 'check' && (
                <Spinner aria-hidden="true" data-icon="inline-start" role="presentation" />
              )}
              {t('one-network.check-again')}
            </Button>
          </AlertAction>
        </Alert>
      )}
    </div>
  );
}
