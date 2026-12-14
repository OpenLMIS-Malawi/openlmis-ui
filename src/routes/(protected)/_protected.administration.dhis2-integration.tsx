import { createFileRoute, useRouter } from '@tanstack/react-router';
import { RadioTowerIcon } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Workspace,
  WorkspaceContent,
  WorkspaceDescription,
  WorkspaceHeader,
  WorkspaceHeading,
  WorkspaceIcon,
  WorkspaceTitle,
} from '@/components/workspace/workspace';
import { WorkspaceActionsSlot, WorkspaceSlots } from '@/components/workspace/workspace-tabs';
import { requireRouteRights } from '@/features/auth/lib/access';
import {
  configurationsOptions,
  historyOptions,
  queueOptions,
  schedulesOptions,
} from '@/features/dhis2-integration/api/queries';
import { LogsPanel } from '@/features/dhis2-integration/components/logs-panel';
import { ManagementPanel } from '@/features/dhis2-integration/components/management-panel';
import {
  CLOSED_DIALOGS,
  DHIS2_TABS,
  type Dhis2Search,
  type Dhis2Tab,
  dhis2ListParams,
  dhis2SearchSchema,
} from '@/features/dhis2-integration/lib/search';
import { deploymentTimeZoneOptions } from '@/features/reference-data/api/queries';
import { useSearchNavigation } from '@/hooks/use-search-navigation';
import { RIGHTS } from '@/lib/rights';
import { useSessionScope } from '@/lib/session-scope';

export const Route = createFileRoute('/(protected)/_protected/administration/dhis2-integration')({
  staticData: { rights: [RIGHTS.dhis2Management] },
  validateSearch: dhis2SearchSchema,
  loaderDeps: ({ search }) => ({ tab: search.tab ?? 'logs', params: dhis2ListParams(search) }),
  loader: async ({ context: { queryClient }, deps: { tab, params }, route }) => {
    const permissions = await requireRouteRights(queryClient, route);
    switch (tab) {
      case 'logs':
        void queryClient.prefetchQuery(deploymentTimeZoneOptions());
        void queryClient.prefetchQuery(queueOptions());
        void queryClient.prefetchQuery(historyOptions(params));
        break;
      case 'configuration':
        void queryClient.prefetchQuery(configurationsOptions(params));
        break;
      case 'schedule':
        void queryClient.prefetchQuery(schedulesOptions(params));
        break;
    }
    return { canReadActors: permissions.rights.has(RIGHTS.usersManage) };
  },
  pendingComponent: Dhis2Pending,
  component: Dhis2Page,
});

function Dhis2Pending() {
  const tab = Route.useSearch({ select: (search) => search.tab ?? 'logs' });
  return <Dhis2Workspace tab={tab}>{null}</Dhis2Workspace>;
}

function Dhis2Page() {
  const search = Route.useSearch({ structuralSharing: true });
  const router = useRouter();
  const { canReadActors } = Route.useLoaderData();
  const scope = useSessionScope();
  const tab = search.tab ?? 'logs';
  const opener = useRef<HTMLButtonElement>(null);
  const { closeDialog, openDialog, updateSearch } =
    useSearchNavigation<Dhis2Search>(CLOSED_DIALOGS);
  const target = search.edit ?? search.delete ?? search.run ?? search.response;
  const guard = (action: () => void) => {
    const current = dhis2SearchSchema.parse(router.latestLocation.search);
    if (
      current.tab === search.tab &&
      current.edit === search.edit &&
      current.delete === search.delete &&
      current.run === search.run &&
      current.response === search.response
    )
      action();
  };
  const setTab = (next: Dhis2Tab, replace = false) =>
    updateSearch(
      {
        tab: next === 'logs' ? undefined : next,
        page: undefined,
        size: undefined,
        sort: undefined,
        dir: undefined,
        ...CLOSED_DIALOGS,
      },
      replace,
    );

  const dialog = {
    finalFocus: () => (opener.current?.isConnected ? opener.current : (true as const)),
    onClose: () => guard(closeDialog),
    onOpen: (params: Partial<Dhis2Search>, button: HTMLButtonElement) => {
      opener.current = button;
      void openDialog(params);
    },
  };

  return (
    <Dhis2Workspace tab={tab} onTabChange={(next) => setTab(next)}>
      {search.tab ? (
        <ManagementPanel
          key={`${scope}:${tab}`}
          tab={search.tab}
          search={search}
          onSearchChange={updateSearch}
          onLogs={() => guard(() => setTab('logs', true))}
          dialogKey={`${scope}:${tab}:${search.edit ? 'edit' : search.delete ? 'delete' : 'run'}:${target ?? ''}`}
          {...dialog}
        />
      ) : (
        <LogsPanel
          canReadActors={canReadActors}
          key={scope}
          search={search}
          onSearchChange={updateSearch}
          {...dialog}
        />
      )}
    </Dhis2Workspace>
  );
}

function Dhis2Workspace({
  tab,
  onTabChange,
  children,
}: {
  tab: Dhis2Tab;
  onTabChange?: (tab: Dhis2Tab) => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <WorkspaceSlots>
      <Workspace>
        <WorkspaceHeader>
          <WorkspaceHeading>
            <WorkspaceIcon>
              <RadioTowerIcon />
            </WorkspaceIcon>
            <WorkspaceTitle>{t('nav.administration.dhis2-integration')}</WorkspaceTitle>
            <WorkspaceDescription>{t('dhis2.description')}</WorkspaceDescription>
          </WorkspaceHeading>
          <WorkspaceActionsSlot />
        </WorkspaceHeader>
        <WorkspaceContent>
          <Tabs spacing="page" value={tab} onValueChange={onTabChange}>
            <TabsList aria-label={t('nav.administration.dhis2-integration')} size="lg" wrap>
              {DHIS2_TABS.map((item) => (
                <TabsTrigger key={item} value={item} disabled={!onTabChange}>
                  {t(`dhis2.tab.${item}`)}
                </TabsTrigger>
              ))}
            </TabsList>
            {DHIS2_TABS.map((item) => (
              <TabsContent key={item} value={item}>
                {item === tab ? children : null}
              </TabsContent>
            ))}
          </Tabs>
        </WorkspaceContent>
      </Workspace>
    </WorkspaceSlots>
  );
}
