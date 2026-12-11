import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { fetchPermissionStrings } from '@/features/auth/api/api';
import { useLoginData } from '@/features/auth/store/login-data';
import { fetchEquipmentStatusCounts } from '@/features/home/api/api';
import { userRecordOptions } from '@/features/reference-data/api/queries';
import { Route } from '@/routes/(protected)/_protected.home';

vi.mock('@/features/auth/api/api', () => ({ fetchPermissionStrings: vi.fn() }));
vi.mock('@/features/home/api/api', async (original) => ({
  ...(await original<typeof import('@/features/home/api/api')>()),
  fetchEquipmentStatusCounts: vi.fn(async () => ({})),
}));
vi.mock('@/features/reports/components/home-report', () => ({ HomeReport: () => null }));

afterEach(() => useLoginData.getState().clearLoginData());

it('shows neither the pending equipment widget nor equipment data for a user with CCE rights', async () => {
  const permissions = Promise.withResolvers<string[]>();
  vi.mocked(fetchPermissionStrings).mockReturnValue(permissions.promise);
  useLoginData.getState().setLoginData({
    referenceDataUserId: 'home-user',
    username: 'home-user',
    accessToken: 'token',
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  queryClient.setQueryData(userRecordOptions('home-user').queryKey, {
    id: 'home-user',
    username: 'home-user',
    firstName: '',
    lastName: '',
    active: true,
    roleAssignments: [],
  });
  const root = createRootRouteWithContext<{ queryClient: QueryClient }>()();
  const loadHome = Route.options.loader;
  if (typeof loadHome !== 'function') throw new Error('Expected Home loader');
  const home = createRoute({
    getParentRoute: () => root,
    path: '/home',
    loader: ({ context }) => loadHome({ context } as Parameters<typeof loadHome>[0]),
    component: Route.options.component,
    pendingComponent: Route.options.pendingComponent,
    pendingMs: 0,
    pendingMinMs: 0,
  });
  const router = createRouter({
    routeTree: root.addChildren([home]),
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: ['/home'] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('home.approvals.title')).toBeInTheDocument();
  expect(screen.queryByText('home.equipment.title')).toBeNull();
  expect(screen.queryByText('home.stats.equipment')).toBeNull();

  await act(() => permissions.resolve(['CCE_INVENTORY_VIEW|facility|program']));
  expect(await screen.findByText('home.empty-title')).toBeInTheDocument();
  expect(fetchEquipmentStatusCounts).not.toHaveBeenCalled();
});
