import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory, createRouter } from '@tanstack/react-router';
import { expect, it } from 'vitest';
import { legacyLinkTarget } from '@/lib/legacy-links';
import { routeTree } from '@/route-tree.gen';

const ID = '0b7c3f1e-6b1f-4f0e-9a55-2f6f7a1c9d10';
const OTHER = '1c8d4f2e-7c2f-4a1e-8b66-3a7a8b2dae21';

const router = createRouter({
  routeTree,
  basepath: '/v2',
  history: createMemoryHistory(),
  context: { queryClient: new QueryClient() },
});

function hrefFor(hash: string) {
  const target = legacyLinkTarget(hash);
  return target && router.buildLocation(target).publicHref;
}

it.each([
  ['resetPassword/abc-123', '/v2/reset-password/abc-123'],
  [`requisition/${ID}/fullSupply`, `/v2/requisitions/view/${ID}?tab=fullSupply`],
  [`requisition/${ID}`, `/v2/requisitions/view/${ID}`],
  ['requisitions/convertToOrder', '/v2/requisitions/convert'],
  ['requisitions/approvalList', '/v2/requisitions/approve'],
  [`stockmanagement/stockCardSummaries/${ID}`, `/v2/stock-management/stock-on-hand/${ID}`],
  [`pod/${ID}`, `/v2/orders/proof-of-delivery/${ID}`],
  [
    `requisitions/initiate?facility=${ID}&program=${OTHER}&emergency=true&supervised=false`,
    `/v2/requisitions/initiate?mode=my&facilityId=${ID}&programId=${OTHER}&emergency=true`,
  ],
  [
    `cce/inventory?page=0&size=10&facility=${ID}&program=${OTHER}&supervised=true`,
    `/v2/cce/inventory?mode=supervised&facilityId=${ID}&programId=${OTHER}`,
  ],
])('opens the page an email link named: %s', (link, href) => {
  expect(hrefFor(`!/${link}`)).toBe(href);
});

it.each([
  [`administration/users/${ID}/roles`, '/v2/administration/users'],
  [`stockmanagement/physicalInventory/${ID}`, '/v2/stock-management/physical-inventory'],
  ['requisition/not-an-id', '/v2/requisitions/view'],
  ['requisitions/batchApproval?ids=not-an-id', '/v2/requisitions/approve'],
])('opens the closest screen when the record cannot carry over: %s', (link, href) => {
  expect(hrefFor(`!/${link}`)).toBe(href);
});

it.each([
  [
    `requisitions/batchApproval?ids=${ID},${OTHER}`,
    `/v2/requisitions/approve/batch?ids=${ID}%2C${OTHER}`,
  ],
  [
    `requisitions/view?page=2&facility=${ID}&program=${OTHER}`,
    `/v2/requisitions/view?facility=${ID}&program=${OTHER}`,
  ],
  [`requisitions/orderCreate/${ID},${OTHER}`, `/v2/requisitions/create-orders/${ID}%2C${OTHER}`],
  [`reports/list/stockmanagement/${ID}/options`, `/v2/reports/stockmanagement/${ID}/generate`],
  ['synchronizationErrors?page=0&size=10', '/v2/offline-events?tab=errors'],
])('keeps what an old bookmark points at: %s', (link, href) => {
  expect(hrefFor(`!/${link}`)).toBe(href);
});

it.each(['', '#', 'section', '!/nowhere/at/all', '!/constructor'])(
  'leaves %j to the home page',
  (hash) => expect(legacyLinkTarget(hash)).toBeUndefined(),
);
