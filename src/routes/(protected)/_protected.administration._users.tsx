import { createFileRoute, Outlet, useLocation } from '@tanstack/react-router';
import { UsersIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Workspace,
  WorkspaceContent,
  WorkspaceDescription,
  WorkspaceHeader,
  WorkspaceHeading,
  WorkspaceIcon,
  WorkspaceTitle,
} from '@/components/workspace/workspace';
import {
  WorkspaceActionsSlot,
  WorkspaceSlots,
  WorkspaceTabs,
} from '@/components/workspace/workspace-tabs';
import { requireRouteRights } from '@/features/auth/lib/access';
import { RIGHTS } from '@/features/auth/lib/rights';
import { useAppName } from '@/lib/app-configuration';

export const Route = createFileRoute('/(protected)/_protected/administration/_users')({
  staticData: { rights: [RIGHTS.usersManage] },
  beforeLoad: async ({ context: { queryClient } }): Promise<void> => {
    await requireRouteRights(queryClient, Route);
  },
  component: UsersLayout,
});

function UsersLayout() {
  const { t } = useTranslation();
  const appName = useAppName();
  const lockouts = useLocation({
    select: ({ pathname }) => pathname.replace(/\/$/, '').endsWith('/lockouts'),
  });
  return (
    <WorkspaceSlots>
      <Workspace>
        <WorkspaceHeader>
          <WorkspaceHeading>
            <WorkspaceIcon>
              <UsersIcon />
            </WorkspaceIcon>
            <WorkspaceTitle>{t('users.title')}</WorkspaceTitle>
            <WorkspaceDescription>
              {lockouts ? t('users.lockouts.description') : t('users.description', { appName })}
            </WorkspaceDescription>
          </WorkspaceHeading>
          <WorkspaceActionsSlot />
        </WorkspaceHeader>
        <WorkspaceContent>
          <WorkspaceTabs
            label={t('users.title')}
            tabs={[
              { to: '/administration/users', label: t('users.title'), connectionRequired: true },
              {
                to: '/administration/users/lockouts',
                label: t('users.lockouts.tab'),
                connectionRequired: true,
              },
            ]}
          >
            <Outlet />
          </WorkspaceTabs>
        </WorkspaceContent>
      </Workspace>
    </WorkspaceSlots>
  );
}
