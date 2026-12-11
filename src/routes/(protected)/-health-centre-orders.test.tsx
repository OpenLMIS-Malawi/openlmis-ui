import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  type AnyRouter,
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { permissionsOptions } from '@/features/auth/api/queries';
import { ForbiddenError } from '@/features/auth/lib/access';
import { useLoginData } from '@/features/auth/store/login-data';
import { userRecordOptions } from '@/features/reference-data/api/queries';
import {
  fetchParameterOptions,
  fetchTemplateReport,
  generateReport,
} from '@/features/reports/api/api';
import { requisitionRolesOptions } from '@/features/requisitions/lib/offline-access';
import { MALAWI_REPORTS } from '@/lib/malawi-reports';
import { parsePermissions } from '@/lib/permissions';
import { Route } from '@/routes/(protected)/_protected.orders.health-centre-orders';
import { Route as GenericReport } from '@/routes/(protected)/_protected.reports_.$module.$reportId.generate';
import { reportParameter } from '@/test-utils/report-templates';

vi.mock('@/features/reports/api/api', async (original) => ({
  ...(await original<typeof import('@/features/reports/api/api')>()),
  fetchTemplateReport: vi.fn(),
  fetchParameterOptions: vi.fn(),
  generateReport: vi.fn(),
}));
vi.mock('@/lib/download-file', () => ({ downloadFile: vi.fn() }));

const USER = 'orders-user';
const { templateId, module } = MALAWI_REPORTS.healthCentreOrders;
const template = {
  id: templateId,
  name: 'Aggregate Orders',
  supportedFormats: ['csv', 'xls'],
  templateParameters: [
    reportParameter({
      name: 'period',
      displayName: 'Period',
      required: true,
      selectExpression: '/api/reports/processingPeriods',
      selectProperty: 'name',
    }),
    reportParameter({
      name: 'district',
      displayName: 'District',
      required: true,
      selectExpression: '/api/reports/districts',
      selectProperty: 'name',
    }),
  ],
};

beforeEach(() => {
  useLoginData.setState({ referenceDataUserId: USER });
  vi.mocked(fetchTemplateReport).mockResolvedValue(template);
  vi.mocked(fetchParameterOptions).mockImplementation(async ({ path }) => [
    { name: path.endsWith('districts') ? 'Central' : 'January' },
  ]);
  vi.mocked(generateReport).mockResolvedValue({
    blob: new Blob(['order']),
    filename: 'orders.csv',
  });
});
afterEach(() => useLoginData.setState({ referenceDataUserId: undefined }));

function clientFor(right: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(permissionsOptions(USER).queryKey, parsePermissions([right]));
  queryClient.setQueryData(userRecordOptions(USER).queryKey, {
    id: USER,
    username: USER,
    firstName: 'Orders',
    lastName: 'User',
    active: true,
    roleAssignments: [],
  });
  queryClient.setQueryData(requisitionRolesOptions().queryKey, []);
  return queryClient;
}

it('opens and generates the Health Centre Orders report with only ORDERS_VIEW', async () => {
  const user = userEvent.setup();
  const queryClient = clientFor('ORDERS_VIEW');
  const root = createRootRouteWithContext<{ queryClient: QueryClient }>()();
  const group = createRoute({ getParentRoute: () => root, id: '(protected)' });
  const layout = createRoute({ getParentRoute: () => group, id: '_protected' });
  const page = createRoute({
    ...Route.options,
    getParentRoute: () => layout,
    path: 'orders/health-centre-orders',
  } as never);
  const router = createRouter({
    routeTree: root.addChildren([
      group.addChildren([layout.addChildren([page] as never)] as never),
    ] as never),
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: ['/orders/health-centre-orders'] }),
  } as never) as AnyRouter;
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  expect(await screen.findByRole('heading', { name: 'Aggregate Orders' })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'nav.orders.health-centre-orders' })).toBeVisible();
  expect(fetchTemplateReport).toHaveBeenCalledWith(module, templateId, expect.any(AbortSignal));
  expect(screen.getByRole('radio', { name: 'CSV' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'XLS' })).toBeVisible();
  expect(screen.queryByRole('radio', { name: 'PDF' })).not.toBeInTheDocument();
  for (const [label, option] of [
    ['Period', 'January'],
    ['District', 'Central'],
  ] as const) {
    const field = screen.getByRole('combobox', { name: label });
    expect(field).toHaveAttribute('aria-required', 'true');
    await waitFor(() => expect(field).toBeEnabled());
    await user.click(field);
    await user.click(await screen.findByRole('option', { name: option }));
  }
  await user.click(screen.getByRole('button', { name: 'reports.generate.submit' }));
  await waitFor(() =>
    expect(generateReport).toHaveBeenCalledWith(
      module,
      templateId,
      'csv',
      { period: 'January', district: 'Central', lang: 'en' },
      expect.any(AbortSignal),
    ),
  );
});

it('keeps Health Centre Orders and the generic report generator gated by their own rights', async () => {
  const loader = Route.options.loader as CallableFunction;
  const genericLoader = GenericReport.options.loader as CallableFunction;
  const reportViewer = { queryClient: clientFor('REPORTS_VIEW') };
  const ordersViewer = { queryClient: clientFor('ORDERS_VIEW') };
  const params = { module: 'requisitions', reportId: 'report' };

  await expect(loader({ route: Route, context: reportViewer })).rejects.toBeInstanceOf(
    ForbiddenError,
  );
  await expect(
    genericLoader({ route: GenericReport, context: ordersViewer, params }),
  ).rejects.toBeInstanceOf(ForbiddenError);
  expect(fetchTemplateReport).not.toHaveBeenCalled();
  await expect(
    genericLoader({ route: GenericReport, context: reportViewer, params }),
  ).resolves.toEqual({ userId: USER });
  expect(fetchTemplateReport).toHaveBeenCalledWith(
    'requisitions',
    'report',
    expect.any(AbortSignal),
  );
});
