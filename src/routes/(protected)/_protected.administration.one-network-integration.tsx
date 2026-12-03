import { createFileRoute } from '@tanstack/react-router';
import { requireRouteRights } from '@/features/auth/lib/access';
import { RIGHTS } from '@/features/auth/lib/rights';
import { oneNetworkStatusOptions } from '@/features/one-network/api/queries';
import {
  OneNetworkIntegration,
  OneNetworkIntegrationPending,
} from '@/features/one-network/components/one-network-integration';

export const Route = createFileRoute(
  '/(protected)/_protected/administration/one-network-integration',
)({
  staticData: { rights: [RIGHTS.systemSettingsManage] },
  loader: async ({ route, context: { queryClient } }) => {
    await requireRouteRights(queryClient, route);
    void queryClient.prefetchQuery(oneNetworkStatusOptions());
  },
  pendingComponent: OneNetworkIntegrationPending,
  component: OneNetworkIntegration,
});
