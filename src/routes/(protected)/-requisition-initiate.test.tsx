import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  type AnyRouter,
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchPermissionStrings } from '@/features/auth/api/api';
import { ForbiddenError } from '@/features/auth/lib/access';
import { useLoginData } from '@/features/auth/store/login-data';
import { fetchFacility, fetchMinimalFacilities } from '@/features/reference-data/api/api';
import {
  facilityOptions,
  homeFacilityOptions,
  minimalFacilitiesOptions,
  processingPeriodOptions,
  userProgramsOptions,
  userRecordOptions,
} from '@/features/reference-data/api/queries';
import { periodsForInitiateOptions, requisitionOptions } from '@/features/requisitions/api/queries';
import type { RequisitionRecord } from '@/features/requisitions/lib/types';
import { client } from '@/integrations/axios';
import { Route } from '@/routes/(protected)/_protected.requisitions.initiate';
import { httpError } from '@/test-utils/http-error';

const f = '00000000-0000-4000-8000-000000000001';
const p = '00000000-0000-4000-8000-000000000002';
const supervised = '00000000-0000-4000-8000-000000000003';
const path = `/requisitions/initiate?mode=my&facilityId=${f}&programId=${p}`;
const headers = { date: 'Sun, 01 Feb 2026 00:00:00 GMT' };
const period = { id: 'period', name: 'January', startDate: '2026-01-01', endDate: '2026-01-31' };
vi.mock('@/features/auth/api/api', () => ({ fetchPermissionStrings: vi.fn() }));
vi.mock('@/features/reference-data/api/api', () => ({
  fetchUserRecord: vi.fn(async () => ({
    id: 'u',
    homeFacilityId: '00000000-0000-4000-8000-000000000001',
  })),
  fetchUserPrograms: vi.fn(async () => [
    { id: '00000000-0000-4000-8000-000000000002', name: 'Family Planning' },
  ]),
  fetchMinimalFacilities: vi.fn(async () => [
    { id: '00000000-0000-4000-8000-000000000001', name: 'Comfort', code: 'HC01' },
  ]),
  fetchFacility: vi.fn(async () => ({ supportedPrograms: [] })),
}));
function renderRoute(entry = path) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const root = createRootRouteWithContext<{ queryClient: QueryClient }>()();
  const group = createRoute({ getParentRoute: () => root, id: '(protected)' });
  const layout = createRoute({ getParentRoute: () => group, id: '_protected' });
  const page = createRoute({
    ...Route.options,
    getParentRoute: () => layout,
    path: 'requisitions/initiate',
  } as never);
  const detail = createRoute({
    getParentRoute: () => layout,
    path: 'requisitions/view/$requisitionId',
    component: () => <div>Opened requisition</div>,
  });
  const router = createRouter({
    routeTree: root.addChildren([
      group.addChildren([layout.addChildren([page, detail] as never)] as never),
    ] as never),
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [entry] }),
  } as never) as AnyRouter;
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, queryClient };
}
function facility(id: string, type: string): Awaited<ReturnType<typeof fetchFacility>> {
  return {
    id,
    name: id,
    code: id,
    type: { id: type, name: type, code: type },
    active: true,
    enabled: true,
    geographicZone: { id: 'zone', name: 'Zone', code: 'ZONE', level: { name: 'District' } },
    supportedPrograms: [],
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  useLoginData.setState({ referenceDataUserId: 'u' });
  vi.mocked(fetchPermissionStrings).mockResolvedValue([`REQUISITION_CREATE|${f}|${p}`]);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 1200,
  } as DOMRect);
  vi.mocked(fetchFacility).mockImplementation(async (id) => facility(id, 'DHO'));
  vi.spyOn(client, 'get').mockResolvedValue({ data: [period], headers });
  vi.spyOn(client, 'post').mockResolvedValue({ data: { id: 'new' } });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it('applies Emergency and the picker selection to the URL, sending only safe period parameters', async () => {
  const { router, queryClient } = renderRoute('/requisitions/initiate');
  const emergency = await screen.findByRole('radio', {
    name: 'requisitions.requisition.emergency',
  });
  await waitFor(() => expect(emergency).not.toHaveAttribute('aria-disabled', 'true'));
  await userEvent.click(emergency);
  expect(client.get).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'facility-program.search' }));
  await screen.findByText('January');
  expect(router.state.location.search).toEqual({
    mode: 'my',
    facilityId: f,
    programId: p,
    emergency: true,
  });
  expect(client.get).toHaveBeenCalledWith('/requisitions/periodsForInitiate', {
    params: { facilityId: f, programId: p, emergency: true },
  });
  await act(() => router.history.back());
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: 'requisitions.requisition.regular' })).toBeChecked(),
  );
  queryClient.clear();
});
it.each([1200, 390])(
  'initiates from the %ipx layout without a suggested period and carries the return search',
  async (width) => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width } as DOMRect);
    const { router, queryClient } = renderRoute();
    await userEvent.click(
      await screen.findByRole('button', { name: 'requisitions.initiate.proceed-label' }),
    );
    await screen.findByText('Opened requisition');
    expect(client.post).toHaveBeenCalledWith(
      '/v2/requisitions/initiate',
      {},
      {
        params: { program: p, facility: f, emergency: false },
        headers: { 'Idempotency-Key': expect.any(String) },
        timeout: 0,
      },
    );
    expect(router.state.location.pathname).toBe('/requisitions/view/new');
    expect(router.state.location.state.requisitionReturn).toEqual({
      to: '/requisitions/initiate',
      search: { mode: 'my', facilityId: f, programId: p },
    });
    queryClient.clear();
  },
);
it.each([
  [{ messageKey: 'requisition.error.unknown', message: 'Server reason' }, 'Server reason'],
  [
    {
      messageKey: 'requisition.error.initiate.finishPreviousRequisition',
      message: 'English server text',
    },
    'requisitions.initiate.error.finish-previous',
  ],
])('keeps the search and explains a definite failure: %o', async (body, description) => {
  const errorToast = vi.spyOn(toast, 'error');
  vi.mocked(client.post).mockRejectedValue(httpError(400, body));
  const { router, queryClient } = renderRoute();
  await userEvent.click(
    await screen.findByRole('button', { name: 'requisitions.initiate.proceed-label' }),
  );
  await waitFor(() =>
    expect(errorToast).toHaveBeenCalledWith('requisitions.initiate.initiate-failed', {
      description,
    }),
  );
  expect(router.state.location.pathname).toBe('/requisitions/initiate');
  await userEvent.click(
    screen.getByRole('button', { name: 'requisitions.initiate.proceed-label' }),
  );
  await waitFor(() => expect(client.post).toHaveBeenCalledTimes(2));
  const calls = vi.mocked(client.post).mock.calls;
  expect(calls[0]?.[2]?.headers?.['Idempotency-Key']).not.toBe(
    calls[1]?.[2]?.headers?.['Idempotency-Key'],
  );
  queryClient.clear();
});
it('refetches an uncertain outcome before another attempt and takes a fresh key', async () => {
  let finish: ((value: { data: (typeof period)[]; headers: typeof headers }) => void) | undefined;
  const { queryClient } = renderRoute(`${path}&emergency=true`);
  await screen.findByText('January');
  vi.mocked(client.post).mockRejectedValueOnce(httpError(502));
  vi.mocked(client.get).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'requisitions.initiate.proceed-label' }),
  );
  await waitFor(() => {
    expect(finish).toBeTypeOf('function');
    expect(
      screen.getByRole('button', { name: 'requisitions.initiate.proceed-label' }),
    ).toBeDisabled();
  });
  await act(() => finish?.({ data: [period], headers }));
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'requisitions.initiate.proceed-label' }),
    ).toBeEnabled(),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'requisitions.initiate.proceed-label' }),
  );
  await screen.findByText('Opened requisition');
  const calls = vi.mocked(client.post).mock.calls;
  expect(calls[0]?.[2]?.headers?.['Idempotency-Key']).not.toBe(
    calls[1]?.[2]?.headers?.['Idempotency-Key'],
  );
  queryClient.clear();
});
it('refuses a user who lacks all three entry rights', async () => {
  vi.mocked(fetchPermissionStrings).mockResolvedValue(['REQUISITION_VIEW']);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await expect(
    (Route.options.loader as CallableFunction)({
      route: Route,
      context: { queryClient },
      deps: { search: {} },
    }),
  ).rejects.toBeInstanceOf(ForbiddenError);
  expect(client.get).not.toHaveBeenCalled();
  queryClient.clear();
});

it.each([
  { emergency: false, granted: true, prefetch: true },
  { emergency: false, granted: false, prefetch: false },
  { emergency: true, granted: true, homeType: 'DHO', prefetch: true },
  { emergency: true, granted: true, homeType: 'HC', prefetch: false },
])(
  'prefetches granted bookmarked selections with cold picker references: %o',
  async ({ emergency, granted, homeType, prefetch }) => {
    vi.mocked(fetchPermissionStrings).mockResolvedValue([
      `REQUISITION_CREATE|${granted ? supervised : f}|${p}`,
    ]);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    if (homeType) {
      await queryClient.prefetchQuery(userRecordOptions('u'));
      queryClient.setQueryData(homeFacilityOptions(f).queryKey, facility(f, homeType));
    }
    const search = { mode: 'supervised', facilityId: supervised, programId: p, emergency };
    await (Route.options.loader as CallableFunction)({
      route: Route,
      context: { queryClient },
      deps: { search },
    });
    if (prefetch) {
      expect(client.get).toHaveBeenCalledWith('/requisitions/periodsForInitiate', {
        params: { facilityId: supervised, programId: p, emergency },
      });
      expect(fetchFacility).toHaveBeenCalledWith(supervised);
      await waitFor(() =>
        expect(queryClient.getQueryData(facilityOptions(supervised).queryKey)?.id).toBe(supervised),
      );
    } else {
      expect(client.get).not.toHaveBeenCalled();
      expect(fetchFacility).not.toHaveBeenCalled();
    }
    queryClient.clear();
  },
);

it.each([true, false])(
  'uses cached picker options for a supervised facility with active=%s',
  async (active) => {
    vi.mocked(fetchPermissionStrings).mockResolvedValue([`REQUISITION_CREATE|${supervised}|${p}`]);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(userRecordOptions('u').queryKey, {
      id: 'u',
      homeFacilityId: f,
      username: 'u',
      firstName: 'First',
      lastName: 'Last',
      roleAssignments: [],
      active: true,
    });
    queryClient.setQueryData(userProgramsOptions('u').queryKey, [
      { id: p, code: 'FP', name: 'Family Planning', active: true },
    ]);
    queryClient.setQueryData(minimalFacilitiesOptions().queryKey, [
      { id: f, name: 'Comfort', code: 'HOME', active: true },
      { id: supervised, name: 'Supervised', code: 'OTHER', active },
    ]);
    await (Route.options.loader as CallableFunction)({
      route: Route,
      context: { queryClient },
      deps: { search: { mode: 'supervised', facilityId: supervised, programId: p } },
    });
    if (active) {
      expect(client.get).toHaveBeenCalledWith('/requisitions/periodsForInitiate', {
        params: { facilityId: supervised, programId: p, emergency: false },
      });
      expect(fetchFacility).toHaveBeenCalledWith(supervised);
    } else {
      expect(client.get).not.toHaveBeenCalled();
      expect(fetchFacility).not.toHaveBeenCalled();
    }
    queryClient.clear();
  },
);

it.each(['DHO', 'HC'])(
  'checks the home type %s before prefetching a cold Emergency link',
  async (homeType) => {
    vi.mocked(fetchPermissionStrings).mockResolvedValue([`REQUISITION_CREATE|${supervised}|${p}`]);
    const home = Promise.withResolvers<ReturnType<typeof facility>>();
    vi.mocked(fetchFacility).mockImplementation((id) =>
      id === f ? home.promise : Promise.resolve(facility(id, 'HC')),
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const search = { mode: 'supervised', facilityId: supervised, programId: p, emergency: true };
    await (Route.options.loader as CallableFunction)({
      route: Route,
      context: { queryClient },
      deps: { search },
    });
    await waitFor(() => expect(fetchFacility).toHaveBeenCalledWith(f));
    expect(client.get).not.toHaveBeenCalled();
    expect(fetchFacility).not.toHaveBeenCalledWith(supervised);
    home.resolve(facility(f, homeType));
    if (homeType === 'DHO') {
      await waitFor(() =>
        expect(client.get).toHaveBeenCalledWith('/requisitions/periodsForInitiate', {
          params: { facilityId: supervised, programId: p, emergency: true },
        }),
      );
      expect(fetchFacility).toHaveBeenCalledWith(supervised);
    } else {
      await waitFor(() =>
        expect(queryClient.getQueryState(homeFacilityOptions(f).queryKey)?.status).toBe('success'),
      );
      expect(client.get).not.toHaveBeenCalled();
      expect(fetchFacility).not.toHaveBeenCalledWith(supervised);
    }
    queryClient.clear();
  },
);

it('opens an existing requisition for an AUTHORIZE-only user without posting', async () => {
  vi.mocked(fetchPermissionStrings).mockResolvedValue([`REQUISITION_AUTHORIZE|${f}|${p}`]);
  vi.mocked(client.get).mockResolvedValue({
    headers,
    data: [{ ...period, requisitionId: 'existing', requisitionStatus: 'SUBMITTED' }],
  });
  const { router, queryClient } = renderRoute();
  await userEvent.click(
    await screen.findByRole('button', { name: 'requisitions.initiate.proceed-label' }),
  );
  await screen.findByText('Opened requisition');
  expect(router.state.location.pathname).toBe('/requisitions/view/existing');
  expect(router.state.location.state.requisitionReturn?.search).toEqual({
    mode: 'my',
    facilityId: f,
    programId: p,
  });
  expect(client.post).not.toHaveBeenCalled();
  queryClient.clear();
});
it('offers no Proceed on a not-started period to a user without CREATE', async () => {
  vi.mocked(fetchPermissionStrings).mockResolvedValue([`REQUISITION_AUTHORIZE|${f}|${p}`]);
  const { queryClient } = renderRoute();
  await screen.findByText('January');
  expect(
    screen.queryByRole('button', { name: 'requisitions.initiate.proceed-label' }),
  ).not.toBeInTheDocument();
  queryClient.clear();
});
it('does not post again when reconciliation fails, and the next click only reconciles', async () => {
  const { queryClient } = renderRoute(`${path}&emergency=true`);
  await screen.findByText('January');
  vi.mocked(client.post).mockRejectedValueOnce(httpError(502));
  vi.mocked(client.get).mockRejectedValueOnce(httpError(502));
  await userEvent.click(
    screen.getByRole('button', { name: 'requisitions.initiate.proceed-label' }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'requisitions.initiate.proceed-label' }),
    ).toBeEnabled(),
  );
  expect(client.get).toHaveBeenCalledTimes(2);
  await userEvent.click(
    screen.getByRole('button', { name: 'requisitions.initiate.proceed-label' }),
  );
  await waitFor(() => expect(client.get).toHaveBeenCalledTimes(3));
  expect(client.post).toHaveBeenCalledTimes(1);
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'requisitions.initiate.proceed-label' }),
    ).toBeEnabled(),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'requisitions.initiate.proceed-label' }),
  );
  await screen.findByText('Opened requisition');
  expect(client.post).toHaveBeenCalledTimes(2);
  queryClient.clear();
});
it('adds a history entry and reloads periods on each repeated Search', async () => {
  const { router, queryClient } = renderRoute();
  await screen.findByText('January');
  const before = router.history.length;
  await userEvent.click(screen.getByRole('button', { name: 'facility-program.search' }));
  await waitFor(() => expect(router.history.length).toBe(before + 1));
  expect(client.get).toHaveBeenCalledTimes(2);
  queryClient.clear();
});

it('shows a translated unsupported-program failure and retries the period query', async () => {
  vi.mocked(client.get).mockRejectedValueOnce(
    httpError(400, {
      messageKey: 'requisition.error.facilityDoesNotSupportProgram',
      message: 'Raw facility and program IDs',
    }),
  );
  const { queryClient } = renderRoute();
  await screen.findByText('requisitions.initiate.error.not-supported-description');
  expect(screen.queryByText('Raw facility and program IDs')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Try Again' }));
  await screen.findByText('January');
  queryClient.clear();
});

it('opens the initiated requisition without waiting for a periods refetch', async () => {
  const { router, queryClient } = renderRoute();
  const proceed = await screen.findByRole('button', {
    name: 'requisitions.initiate.proceed-label',
  });
  vi.mocked(client.get).mockImplementation(() => new Promise(() => {}));
  await userEvent.click(proceed);
  await screen.findByText('Opened requisition');
  expect(router.state.location.pathname).toBe('/requisitions/view/new');
  expect(
    vi.mocked(client.get).mock.calls.filter(([url]) => url === '/requisitions/periodsForInitiate'),
  ).toHaveLength(1);
  queryClient.clear();
});

it.each(['DHO', 'HC'])('uses home type %s even for a supervised selection', async (homeType) => {
  vi.mocked(fetchPermissionStrings).mockResolvedValue([`REQUISITION_CREATE|${supervised}|${p}`]);
  vi.mocked(fetchMinimalFacilities).mockResolvedValueOnce([
    { id: f, name: 'Comfort', code: 'HOME', active: true },
    { id: supervised, name: 'Supervised', code: 'OTHER', active: true },
  ]);
  vi.mocked(fetchFacility).mockImplementation(async (id) =>
    facility(id, id === f ? homeType : homeType === 'DHO' ? 'HC' : 'DHO'),
  );
  const { queryClient } = renderRoute(
    `/requisitions/initiate?mode=supervised&facilityId=${supervised}&programId=${p}&emergency=true`,
  );
  const emergency = await screen.findByRole('radio', {
    name: 'requisitions.requisition.emergency',
  });
  if (homeType === 'DHO') {
    await screen.findByText('January');
    expect(emergency).toBeChecked();
  } else {
    await waitFor(() => expect(emergency).toHaveAttribute('aria-disabled', 'true'));
    expect(screen.getByRole('radio', { name: 'requisitions.requisition.regular' })).toBeChecked();
    expect(client.get).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'facility-program.search' }));
    await screen.findByText('January');
    const requests = vi.mocked(client.get).mock.calls;
    expect(requests.length).toBeGreaterThan(0);
    for (const request of requests) {
      expect(request).toEqual([
        '/requisitions/periodsForInitiate',
        { params: { facilityId: supervised, programId: p, emergency: false } },
      ]);
    }
  }
  queryClient.clear();
});

it('does not show periods for an inactive supervised facility deep link', async () => {
  vi.mocked(fetchPermissionStrings).mockResolvedValue([`REQUISITION_CREATE|${supervised}|${p}`]);
  vi.mocked(fetchMinimalFacilities).mockResolvedValueOnce([
    { id: f, name: 'Comfort', code: 'HOME', active: true },
    { id: supervised, name: 'Supervised', code: 'OTHER', active: false },
  ]);
  const { queryClient } = renderRoute(
    `/requisitions/initiate?mode=supervised&facilityId=${supervised}&programId=${p}`,
  );
  await screen.findByText('requisitions.initiate.select-required');
  expect(screen.queryByText('January')).not.toBeInTheDocument();
  queryClient.clear();
});

it.each([{}, { date: 'invalid' }])(
  'fails closed without a usable server Date header %o',
  async (headers) => {
    vi.mocked(client.get).mockResolvedValue({ data: [period], headers });
    const { queryClient } = renderRoute();
    await screen.findByText('requisitions.initiate.server-date-unavailable');
    expect(screen.queryByText('January')).not.toBeInTheDocument();
    queryClient.clear();
  },
);

it('uses the server Date rather than the browser clock for regular periods', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-06-01'));
  vi.mocked(client.get).mockResolvedValue({
    data: [period],
    headers: { date: 'Fri, 30 Jan 2026 23:59:59 GMT' },
  });
  const { queryClient } = renderRoute();
  await screen.findByText('requisitions.initiate.no-periods');
  expect(screen.queryByText('January')).not.toBeInTheDocument();
  queryClient.clear();
});

it.each(['from the cache', 'with a fallback read'])(
  'opens the created LMIS Form and reports the period the server created %s',
  async (source) => {
    const errorToast = vi.spyOn(toast, 'error');
    const { router, queryClient } = renderRoute();
    const proceed = await screen.findByRole('button', {
      name: 'requisitions.initiate.proceed-label',
    });
    const created = { id: 'new', processingPeriod: { id: 'other' } } as RequisitionRecord;
    if (source === 'from the cache') {
      queryClient.setQueryData(requisitionOptions('new').queryKey, created);
    } else {
      vi.mocked(client.get).mockResolvedValueOnce({ data: created, headers: {} });
    }
    queryClient.setQueryData(processingPeriodOptions('other').queryKey, {
      ...period,
      id: 'other',
      name: 'February',
      durationInMonths: 1,
    });
    await userEvent.click(proceed);
    await screen.findByText('Opened requisition');
    await waitFor(() =>
      expect(errorToast).toHaveBeenCalledWith('requisitions.initiate.period-mismatch-title', {
        description: 'requisitions.initiate.period-mismatch',
      }),
    );
    expect(router.state.location.pathname).toBe('/requisitions/view/new');
    expect(
      vi
        .mocked(client.get)
        .mock.calls.filter(([url]) => url === '/requisitions/periodsForInitiate'),
    ).toHaveLength(2);
    queryClient.clear();
  },
);

it('invalidates the searched periods when it cannot read the created LMIS Form', async () => {
  const { queryClient } = renderRoute();
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const proceed = await screen.findByRole('button', {
    name: 'requisitions.initiate.proceed-label',
  });
  vi.mocked(client.get).mockRejectedValueOnce(httpError(503));
  await userEvent.click(proceed);
  await screen.findByText('Opened requisition');
  await waitFor(() =>
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: periodsForInitiateOptions({ facilityId: f, programId: p, emergency: false })
        .queryKey,
    }),
  );
  expect(client.get).toHaveBeenCalledWith('/v2/requisitions/new');
  queryClient.clear();
});

it('hides period rows while the searched type is changed', async () => {
  const { queryClient } = renderRoute();
  await screen.findByText('January');
  const emergency = screen.getByRole('radio', { name: 'requisitions.requisition.emergency' });
  await waitFor(() => expect(emergency).not.toHaveAttribute('aria-disabled', 'true'));
  await userEvent.click(emergency);
  await screen.findByText('requisitions.initiate.search-changed');
  expect(screen.queryByText('January')).not.toBeInTheDocument();
  queryClient.clear();
});

it('withholds refused rows until same-search access and periods both succeed', async () => {
  const { queryClient } = renderRoute();
  const proceed = await screen.findByRole('button', {
    name: 'requisitions.initiate.proceed-label',
  });
  vi.mocked(client.post).mockRejectedValueOnce(httpError(403));
  await userEvent.click(proceed);
  await screen.findByText('requisitions.initiate.reload-periods');
  expect(screen.queryByText('January')).not.toBeInTheDocument();

  let grant: (permissions: string[]) => void = () => {};
  let loadPeriods: (response: { data: (typeof period)[]; headers: typeof headers }) => void =
    () => {};
  vi.mocked(fetchPermissionStrings).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        grant = resolve;
      }),
  );
  vi.mocked(client.get).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        loadPeriods = resolve;
      }),
  );
  const reads = vi.mocked(client.get).mock.calls.length;
  await userEvent.click(screen.getByRole('button', { name: 'facility-program.search' }));
  expect(client.get).toHaveBeenCalledTimes(reads);
  expect(screen.queryByText('January')).not.toBeInTheDocument();
  await act(() => grant([`REQUISITION_CREATE|${f}|${p}`]));
  await waitFor(() => expect(client.get).toHaveBeenCalledTimes(reads + 1));
  expect(screen.queryByText('January')).not.toBeInTheDocument();
  await act(() => loadPeriods({ data: [period], headers }));
  await screen.findByText('January');
  expect(client.post).toHaveBeenCalledTimes(1);
  queryClient.clear();
});
