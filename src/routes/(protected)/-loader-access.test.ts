import { onlineManager, QueryClient } from '@tanstack/react-query';
import { isNotFound } from '@tanstack/react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchPermissionStrings } from '@/features/auth/api/api';
import { permissionsOptions } from '@/features/auth/api/queries';
import { ForbiddenError } from '@/features/auth/lib/access';
import { useLoginData } from '@/features/auth/store/login-data';
import { fetchOrder } from '@/features/orders/api/api';
import { rolesOptions, userRecordOptions } from '@/features/reference-data/api/queries';
import { fetchRequisitionTemplate } from '@/features/requisition-templates/api/api';
import { fetchRequisition } from '@/features/requisitions/api/api';
import { prepareRequisitionAccess } from '@/features/requisitions/lib/offline-access';
import { readBatch } from '@/features/requisitions/lib/offline-batch';
import { readCopies } from '@/features/requisitions/lib/offline-copies';
import { readSingle } from '@/features/requisitions/lib/offline-single';
import type { RequisitionRecord } from '@/features/requisitions/lib/types';
import { fetchStockEvent } from '@/features/stock-events/api/api';
import { hasOwnDeviceEvents } from '@/features/stock-events/lib/device-event-access';
import { fetchSupervisoryNode } from '@/features/supervisory-nodes/api/api';
import { parsePermissions } from '@/lib/permissions';
import type { RouteWithRights } from '@/lib/route-rights';
import { Route as Template } from '@/routes/(protected)/_protected.administration.requisition-templates_.$id';
import { Route as Node } from '@/routes/(protected)/_protected.administration.supervisory-nodes_.$id';
import { Route as OfflineEvents } from '@/routes/(protected)/_protected.offline-events';
import { Route as Approve } from '@/routes/(protected)/_protected.requisitions.approve';
import { Route as ApproveBatch } from '@/routes/(protected)/_protected.requisitions.approve_.batch';
import { Route as CreateOrders } from '@/routes/(protected)/_protected.requisitions.create-orders_.$orderIds';
import { Route as ViewList } from '@/routes/(protected)/_protected.requisitions.view';
import { Route as ViewDetail } from '@/routes/(protected)/_protected.requisitions.view_.$requisitionId';
import { Route as HistoryDetail } from '@/routes/(protected)/_protected.stock-management.transaction-history_.$eventId';
import { Route as Reverse } from '@/routes/(protected)/_protected.stock-management.transaction-history_.$eventId_.reverse';
import { httpError } from '@/test-utils/http-error';

vi.mock('@/features/auth/api/api', () => ({ fetchPermissionStrings: vi.fn() }));
vi.mock('@/features/orders/api/api', () => ({ fetchOrder: vi.fn() }));
vi.mock('@/features/reference-data/api/api', async (original) => ({
  ...(await original<typeof import('@/features/reference-data/api/api')>()),
  fetchPrograms: vi.fn(async () => []),
  storedTimeZone: () => 'UTC',
}));
vi.mock('@/features/requisition-templates/api/api', async (original) => ({
  ...(await original<typeof import('@/features/requisition-templates/api/api')>()),
  fetchRequisitionTemplate: vi.fn(),
}));
vi.mock('@/features/requisitions/api/api', async (original) => ({
  ...(await original<typeof import('@/features/requisitions/api/api')>()),
  fetchRequisition: vi.fn(),
}));
vi.mock('@/features/requisitions/lib/offline-access', async (original) => ({
  ...(await original<typeof import('@/features/requisitions/lib/offline-access')>()),
  prepareRequisitionAccess: vi.fn(),
}));
vi.mock('@/features/requisitions/lib/offline-batch', async (original) => ({
  ...(await original<typeof import('@/features/requisitions/lib/offline-batch')>()),
  readBatch: vi.fn(),
}));
vi.mock('@/features/requisitions/lib/offline-copies', async (original) => ({
  ...(await original<typeof import('@/features/requisitions/lib/offline-copies')>()),
  beginCopy: vi.fn(async (id: string) => ({ id })),
  readCopies: vi.fn(),
}));
vi.mock('@/features/requisitions/lib/offline-single', async (original) => ({
  ...(await original<typeof import('@/features/requisitions/lib/offline-single')>()),
  readSingle: vi.fn(),
}));
vi.mock('@/features/stock-events/api/api', () => ({ fetchStockEvent: vi.fn() }));
vi.mock('@/features/stock-events/lib/device-event-access', () => ({ hasOwnDeviceEvents: vi.fn() }));
vi.mock('@/features/supervisory-nodes/api/api', () => ({ fetchSupervisoryNode: vi.fn() }));
vi.mock('@/lib/locale-settings-api', () => ({
  fetchCurrencySettings: vi.fn(async () => ({ timeZoneId: 'UTC' })),
}));

const userId = 'opening-user';
const id = '11111111-1111-4111-8111-111111111111';
const program = { id: 'program', code: 'P', name: 'Program', active: true };
const facility = {
  id: 'facility',
  code: 'F',
  name: 'Facility',
  active: true,
  enabled: true,
  type: { id: 'type', code: 'T', name: 'Facility Type' },
  geographicZone: { id: 'zone', code: 'Z', name: 'Zone', level: { name: 'Level' } },
};
const period = {
  id: 'period',
  name: 'Period',
  startDate: '2026-01-01',
  endDate: '2026-01-31',
  durationInMonths: 1,
};
const currency = {
  currencyCode: 'USD',
  currencySymbol: '$',
  currencySymbolSide: 'left',
  currencyDecimalPlaces: 2,
  groupingSize: 3,
  groupingSeparator: ',',
  decimalSeparator: '.',
  timeZoneId: 'UTC',
} satisfies Awaited<ReturnType<typeof readBatch>>['currency'];
const summary = {
  id,
  status: 'INITIATED',
  emergency: false,
  program,
  facility,
  processingPeriod: period,
} as const;
const record = {
  ...summary,
  template: { columnsMap: {} },
  requisitionLineItems: [],
} satisfies RequisitionRecord;
const copy = {
  id,
  userId,
  formatVersion: 1,
  generation: 1,
  revision: 1,
  fetchedAt: 123,
  summary,
  single: {
    record,
    fetchedAt: 123,
    references: { products: [], approved: [], facility, period, program, currency, messages: [] },
  },
} satisfies Awaited<ReturnType<typeof readSingle>>;
const node = { id, code: 'NODE', name: 'Supervisory Node', childNodes: [], partnerNodes: [] };
const template = { id, program: { id } } as Awaited<ReturnType<typeof fetchRequisitionTemplate>>;
const event = { id, facilityId: 'facility', programId: 'program' } as Awaited<
  ReturnType<typeof fetchStockEvent>
>;
type TestRoute = RouteWithRights & { options: { loader?: unknown } };
let client: QueryClient;

function load(
  route: TestRoute,
  params: Record<string, string | undefined> = {},
  deps: Record<string, unknown> = {},
) {
  const loader = route.options.loader as (options: unknown) => unknown;
  return loader({
    route,
    params,
    deps,
    cause: 'enter',
    context: { queryClient: client },
    location: { state: {} },
  });
}

function seedScope(scope: 'view' | 'none') {
  client.setQueryData(rolesOptions().queryKey, [
    {
      id: 'viewer',
      name: 'Viewer',
      rights: [{ id: 'view', name: 'REQUISITION_VIEW', type: 'SUPERVISION' }],
    },
  ]);
  client.setQueryData(userRecordOptions(userId).queryKey, {
    id: userId,
    username: userId,
    firstName: 'First',
    lastName: 'Last',
    active: true,
    roleAssignments: scope === 'view' ? [{ roleId: 'viewer', supervisoryNodeId: 'node' }] : [],
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  onlineManager.setOnline(true);
  useLoginData.getState().setLoginData({
    referenceDataUserId: userId,
    username: userId,
    accessToken: 'test-token',
  });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, networkMode: 'always' } },
  });
  vi.spyOn(client, 'prefetchQuery').mockResolvedValue(undefined);
  vi.mocked(fetchPermissionStrings).mockResolvedValue([]);
  vi.mocked(fetchOrder).mockResolvedValue({ id, status: 'CREATING' } as Awaited<
    ReturnType<typeof fetchOrder>
  >);
  vi.mocked(fetchRequisitionTemplate).mockResolvedValue(template);
  vi.mocked(fetchSupervisoryNode).mockResolvedValue(node);
  vi.mocked(fetchStockEvent).mockResolvedValue(event);
  vi.mocked(fetchRequisition).mockResolvedValue(record);
  vi.mocked(hasOwnDeviceEvents).mockResolvedValue(false);
  vi.mocked(readCopies).mockResolvedValue([]);
  seedScope('none');
});

afterEach(() => {
  client.clear();
  onlineManager.setOnline(true);
  useLoginData.setState({ accessToken: null, referenceDataUserId: null, username: null });
});

it.each([
  { name: 'Supervisory Node', route: Node, params: { id } },
  { name: 'Offline Events', route: OfflineEvents },
  { name: 'Create Orders detail', route: CreateOrders, params: { orderIds: id } },
  { name: 'Requisitions View', route: ViewList, deps: { search: {} } },
  { name: 'Requisitions View Detail', route: ViewDetail, params: { requisitionId: record.id } },
])(
  'propagates $name denial for a signed-in user without rights',
  async ({ route, params, deps }) => {
    await expect(load(route, params, deps)).rejects.toBeInstanceOf(ForbiddenError);
  },
);

it('converts an absent saved template to a route not-found', async () => {
  vi.mocked(fetchPermissionStrings).mockResolvedValue(['REQUISITION_TEMPLATES_MANAGE']);
  vi.mocked(fetchRequisitionTemplate).mockRejectedValue(httpError(404));
  await expect(load(Template, { id })).rejects.toSatisfy(isNotFound);
});

it('starts the template read before permissions settle and propagates the denial', async () => {
  const permissionsStarted = Promise.withResolvers<void>();
  const permissions = Promise.withResolvers<string[]>();
  vi.mocked(fetchPermissionStrings).mockImplementationOnce(() => {
    permissionsStarted.resolve();
    return permissions.promise;
  });

  const loading = load(Template, { id });
  await permissionsStarted.promise;
  const readsWhileWaiting = vi.mocked(fetchRequisitionTemplate).mock.calls.slice();
  permissions.resolve([]);
  await expect(loading).rejects.toBeInstanceOf(ForbiddenError);
  expect(readsWhileWaiting).toEqual([[id]]);
});

it('starts the node read in parallel and queues lookups when access resolves', async () => {
  const access = Promise.withResolvers<string[]>();
  const detail = Promise.withResolvers<typeof node>();
  const detailStarted = Promise.withResolvers<void>();
  const lookupStarted = Promise.withResolvers<void>();
  vi.mocked(fetchPermissionStrings).mockReturnValue(access.promise);
  vi.mocked(fetchSupervisoryNode).mockImplementation(() => {
    detailStarted.resolve();
    return detail.promise;
  });
  vi.mocked(client.prefetchQuery).mockImplementation(async () => lookupStarted.resolve());

  const loading = load(
    Node,
    { id },
    { childPage: 1, childSize: 10, partnerPage: 1, partnerSize: 10 },
  );
  await detailStarted.promise;
  expect(client.prefetchQuery).not.toHaveBeenCalled();
  access.resolve(['SUPERVISORY_NODES_MANAGE']);
  await lookupStarted.promise;
  detail.resolve(node);
  await loading;
});

it('allows recovery of the signed-in user’s device events without a server right', async () => {
  vi.mocked(hasOwnDeviceEvents).mockResolvedValue(true);
  await expect(load(OfflineEvents)).resolves.toBeUndefined();
  expect(hasOwnDeviceEvents).toHaveBeenCalledOnce();
  expect(client.prefetchQuery).toHaveBeenCalled();
});

it('throws not-found synchronously for invalid Create Orders IDs before checking rights', () => {
  expect(() => load(CreateOrders, { orderIds: ' , ' })).toThrow(
    expect.objectContaining({ isNotFound: true }),
  );
  expect(fetchPermissionStrings).not.toHaveBeenCalled();
  expect(fetchOrder).not.toHaveBeenCalled();
});

it('opens Requisitions View using a supervision grant', async () => {
  seedScope('view');
  await expect(load(ViewList, {}, { search: {} })).resolves.toEqual({ userId });
});

it('opens the saved Requisitions View list before downloading access', async () => {
  onlineManager.setOnline(false);
  vi.mocked(readCopies).mockResolvedValue([copy]);
  await expect(load(ViewList, {}, { search: {} })).resolves.toEqual({ userId });
  expect(prepareRequisitionAccess).not.toHaveBeenCalled();
  expect(fetchPermissionStrings).not.toHaveBeenCalled();
});

it('opens Requisitions View Detail with supervision access and a record saved on this device', async () => {
  onlineManager.setOnline(false);
  client.setQueryData(permissionsOptions(userId).queryKey, parsePermissions([]));
  seedScope('view');
  vi.mocked(readSingle).mockResolvedValue(copy);

  await expect(load(ViewDetail, { requisitionId: record.id })).resolves.toMatchObject({
    record,
    userId,
  });
  expect(readSingle).toHaveBeenCalledWith(record.id);
  expect(fetchRequisition).not.toHaveBeenCalled();
});

it.each([
  { name: 'Requisition Approval', route: Approve, deps: { search: {} }, expected: { userId } },
  {
    name: 'Requisition Batch Approval',
    route: ApproveBatch,
    deps: { ids: [record.id] },
    expected: { ids: [record.id], fetchedAt: 123 },
  },
])(
  '$name can check saved rights after its offline access is ready',
  async ({ route, deps, expected }) => {
    onlineManager.setOnline(false);
    const hydration = Promise.withResolvers<void>();
    vi.mocked(prepareRequisitionAccess).mockImplementationOnce(async (queryClient) => {
      await hydration.promise;
      queryClient.setQueryData(
        permissionsOptions(userId).queryKey,
        parsePermissions(['REQUISITION_APPROVE|facility|program']),
      );
    });
    vi.mocked(readBatch).mockResolvedValue({
      fetchedAt: 123,
      response: {
        requisitionDtos: [
          {
            id,
            status: 'AUTHORIZED',
            modifiedDate: '2026-01-01',
            facilityName: facility.name,
            periodName: period.name,
            requisitionLineItems: [],
          },
        ],
        requisitionErrors: [],
      },
      currency,
    });

    const loading = load(route, {}, deps);
    expect(prepareRequisitionAccess).toHaveBeenCalledOnce();
    expect(client.getQueryState(permissionsOptions(userId).queryKey)).toBeUndefined();
    expect(readBatch).not.toHaveBeenCalled();
    hydration.resolve();
    await expect(loading).resolves.toMatchObject(expected);
    expect(fetchPermissionStrings).not.toHaveBeenCalled();
  },
);

it('discards an old Transaction History detail read failure after a user change', async () => {
  const started = Promise.withResolvers<void>();
  const read = Promise.withResolvers<typeof event>();
  vi.mocked(fetchPermissionStrings).mockResolvedValue(['STOCK_CARDS_VIEW']);
  vi.mocked(fetchStockEvent).mockImplementation(() => {
    started.resolve();
    return read.promise;
  });
  const loading = load(HistoryDetail, { eventId: id });
  await started.promise;
  useLoginData.setState({ referenceDataUserId: 'other-user' });
  read.reject(httpError(500));
  await expect(loading).resolves.toBeUndefined();
});

it.each([
  { name: 'Reverse Transaction', route: Reverse, right: 'STOCK_EVENTS_CANCEL', eventReads: 0 },
  {
    name: 'Transaction History detail',
    route: HistoryDetail,
    right: 'STOCK_CARDS_VIEW',
    eventReads: 1,
  },
])(
  'discards an old $name guard denial after a user change',
  async ({ route, right, eventReads }) => {
    const started = Promise.withResolvers<void>();
    const permissions = Promise.withResolvers<string[]>();
    vi.mocked(fetchPermissionStrings).mockImplementationOnce(() => {
      started.resolve();
      return permissions.promise;
    });

    const loading = load(route, { eventId: id });
    await started.promise;
    useLoginData.setState({ referenceDataUserId: 'other-user' });
    permissions.resolve([right]);

    await expect(loading).resolves.toBeUndefined();
    expect(fetchPermissionStrings).toHaveBeenNthCalledWith(1, userId);
    expect(fetchPermissionStrings).toHaveBeenNthCalledWith(2, 'other-user');
    expect(fetchStockEvent).toHaveBeenCalledTimes(eventReads);
  },
);
