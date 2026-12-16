import { type LinkProps, linkOptions } from '@tanstack/react-router';

const SCREENS: Record<string, LinkProps['to']> = {
  '/administration/adminReportCategories': '/administration/report-categories',
  '/administration/apiKeys': '/administration/service-accounts',
  '/administration/catalogItems/upload': '/administration/equipment-catalog',
  '/administration/dataExport': '/administration/data-export',
  '/administration/dataImport': '/administration/data-import',
  '/administration/facilities': '/administration/facilities',
  '/administration/facilityTypes': '/administration/facility-types',
  '/administration/geographicZones': '/administration/geographic-zones',
  '/administration/isa/manage': '/administration/ideal-stock-amounts',
  '/administration/lots': '/administration/lots',
  '/administration/manage-buq': '/administration/manage-buq',
  '/administration/oneNetworkIntegration': '/administration/one-network-integration',
  '/administration/orderables': '/administration/products',
  '/administration/processingSchedules': '/administration/processing-schedules',
  '/administration/programs': '/administration/programs',
  '/administration/reasons': '/administration/reasons',
  '/administration/rejectionReasonCategories': '/administration/rejection-reason-categories',
  '/administration/rejectionReasons': '/administration/rejection-reasons',
  '/administration/reports': '/administration/reports',
  '/administration/requisitionGroups': '/administration/requisition-groups',
  '/administration/roles': '/administration/roles',
  '/administration/supervisoryNodes': '/administration/supervisory-nodes',
  '/administration/supplyLines': '/administration/supply-lines',
  '/administration/supplyPartners': '/administration/supply-partners',
  '/administration/systemNotifications': '/administration/system-notifications',
  '/administration/templates': '/administration/requisition-templates',
  '/administration/users': '/administration/users',
  '/administration/validDestinations': '/administration/valid-destinations',
  '/administration/validSources': '/administration/valid-sources',
  '/buq/approve': '/buq/approve',
  '/buq/create': '/buq/create',
  '/buq/national-approval': '/buq/national-approval',
  '/buq/national-approve': '/buq/national-approval',
  '/buq/prepare': '/buq/prepare',
  '/cce/inventory': '/cce/inventory',
  '/forgotPassword': '/forgot-password',
  '/offlineEvents': '/offline-events',
  '/orders/fulfillment': '/orders/fulfillment',
  '/orders/manage': '/orders/proof-of-delivery',
  '/orders/view': '/orders/view',
  '/pod': '/orders/proof-of-delivery',
  '/profile': '/profile',
  '/profile/notificationSettings': '/profile/notifications',
  '/profile/roleAssignments': '/profile/roles',
  '/reports': '/reports',
  '/requisition': '/requisitions/view',
  '/requisitions/approvalList': '/requisitions/approve',
  '/requisitions/batchApproval': '/requisitions/approve',
  '/requisitions/convertToOrder': '/requisitions/convert',
  '/requisitions/initiate': '/requisitions/initiate',
  '/requisitions/orderCreate': '/requisitions/create-orders',
  '/requisitions/view': '/requisitions/view',
  '/resetPassword': '/forgot-password',
  '/stockmanagement/adjustment': '/stock-management/adjustments',
  '/stockmanagement/adjustmentMobile': '/stock-management/adjustments',
  '/stockmanagement/issue': '/stock-management/issue',
  '/stockmanagement/issueMobile': '/stock-management/issue',
  '/stockmanagement/physicalInventory': '/stock-management/physical-inventory',
  '/stockmanagement/physicalInventoryMobile': '/stock-management/physical-inventory',
  '/stockmanagement/receive': '/stock-management/receive',
  '/stockmanagement/receiveMobile': '/stock-management/receive',
  '/stockmanagement/stockCardSummaries': '/stock-management/stock-on-hand',
  '/stockmanagement/stockOnHandMobile': '/stock-management/stock-on-hand',
  '/stockmanagement/transactionHistory': '/stock-management/transaction-history',
  '/stockmanagement/unpack': '/stock-management/unpack',
};

const SELECTION_SCREENS = new Set([
  '/cce/inventory',
  '/requisitions/initiate',
  '/stockmanagement/stockCardSummaries',
  '/stockmanagement/transactionHistory',
]);

const ID = '[\\da-f]{8}(?:-[\\da-f]{4}){3}-[\\da-f]{12}';
const IDS = `${ID}(?:,${ID})*`;
const record = (pattern: string) =>
  new RegExp(`^${pattern.replace(':ids', `(${IDS})`).replace(':id', `(${ID})`)}$`, 'i');
const BATCH = record(':ids');

const RECORDS: [RegExp, (id: string, rest: string) => LinkProps][] = [
  [
    /^\/resetPassword\/([^/]+)$/,
    (token) => linkOptions({ to: '/reset-password/$token', params: { token } }),
  ],
  [
    record('/requisition/:id(?:/(.*))?'),
    (requisitionId, tab) =>
      linkOptions({
        to: '/requisitions/view/$requisitionId',
        params: { requisitionId },
        search: { tab: REQUISITION_TABS.find((name) => name === tab) },
      }),
  ],
  [
    record('/requisitions/orderCreate/:ids'),
    (orderIds) =>
      linkOptions({ to: '/requisitions/create-orders/$orderIds', params: { orderIds } }),
  ],
  [
    record('/pod/:id'),
    (podId) => linkOptions({ to: '/orders/proof-of-delivery/$podId', params: { podId } }),
  ],
  [
    record('/orders/:id/shipment'),
    (orderId) => linkOptions({ to: '/orders/fulfillment/$orderId', params: { orderId } }),
  ],
  [
    record('/stockmanagement/stockCardSummaries/:id'),
    (stockCardId) =>
      linkOptions({ to: '/stock-management/stock-on-hand/$stockCardId', params: { stockCardId } }),
  ],
  [
    record('/stockmanagement/transactionHistory/:id(?:/reverse)?'),
    (eventId) =>
      linkOptions({ to: '/stock-management/transaction-history/$eventId', params: { eventId } }),
  ],
  [
    record('/reports/list/dashboard/:id'),
    (dashboardId) =>
      linkOptions({ to: '/reports/dashboards/$dashboardId', params: { dashboardId } }),
  ],
  [
    record('/reports/list/([a-z][\\w-]*)/:id/options'),
    (module, reportId) =>
      linkOptions({ to: '/reports/$module/$reportId/generate', params: { module, reportId } }),
  ],
];

const REQUISITION_TABS = ['fullSupply', 'nonFullSupply', 'patients'] as const;

function selection(query: URLSearchParams) {
  const facilityId = query.get('facility');
  const programId = query.get('program');
  if (!facilityId || !programId) return undefined;
  return {
    mode: query.get('supervised') === 'true' ? 'supervised' : 'my',
    facilityId,
    programId,
    emergency: query.get('emergency') === 'true' || undefined,
  } as const;
}

/** The new page for an old `#!/...` link: the same record, else the closest screen above it. */
export function legacyLinkTarget(hash: string): LinkProps | undefined {
  const link = hash.replace(/^#/, '');
  if (!link.startsWith('!/')) return undefined;
  const [path = '', search = ''] = link.slice(1).split(/\?(.*)/s);
  const query = new URLSearchParams(search);

  if (path === '/synchronizationErrors')
    return linkOptions({ to: '/offline-events', search: { tab: 'errors' } });
  if (path === '/requisitions/view')
    return linkOptions({
      to: '/requisitions/view',
      search: {
        facility: query.get('facility') ?? undefined,
        program: query.get('program') ?? undefined,
      },
    });
  const ids = query.get('ids') ?? '';
  if (path === '/requisitions/batchApproval' && BATCH.test(ids))
    return linkOptions({ to: '/requisitions/approve/batch', search: { ids } });

  for (const [pattern, target] of RECORDS) {
    const match = pattern.exec(path);
    if (match) return target(match[1] ?? '', match[2] ?? '');
  }

  for (let screen = path; screen; screen = screen.slice(0, screen.lastIndexOf('/'))) {
    const to = Object.hasOwn(SCREENS, screen) ? SCREENS[screen] : undefined;
    if (to) return { to, search: SELECTION_SCREENS.has(path) ? selection(query) : undefined };
  }
  return undefined;
}
