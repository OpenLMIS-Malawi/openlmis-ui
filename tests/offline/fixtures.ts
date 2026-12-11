import type { BrowserContext, Page } from '@playwright/test';

export async function stub(
  context: BrowserContext,
  stock: () => Promise<'finish' | 'fail'>,
  ids: { home: string; program: string; programName?: string; inventory?: boolean } = {
    home: 'home',
    program: 'program',
  },
  userId = 'download-user',
) {
  const products = [
    {
      id: 'product',
      productCode: 'MED',
      fullProductName: 'Fixture Product',
      description: null,
      netContent: 10,
      meta: { versionNumber: 1 },
      identifiers: { tradeItem: 'trade' },
    },
    {
      id: 'second',
      productCode: 'SECOND',
      fullProductName: 'Second Product',
      description: null,
      netContent: 1,
      meta: { versionNumber: 1 },
      identifiers: { tradeItem: 'second-trade' },
    },
  ];
  const programs = [ids.program, 'never'].map((id) => ({
    id,
    code: id,
    name: id === ids.program ? (ids.programName ?? 'Fixture Medicines') : 'Never Downloaded',
    active: true,
  }));
  await context.route('**/api{,/**,?*}', async (route) => {
    const url = new URL(route.request().url());
    const fixtures: Record<string, unknown> = {
      '/api/oauth/token': {
        referenceDataUserId: userId,
        username: userId,
        access_token: 'fixture-token',
        expires_in: 1800,
      },
      [`/api/users/${userId}/permissionStrings`]: [
        'LOTS_MANAGE',
        ...programs.flatMap(({ id }) => [
          `STOCK_ADJUST|${ids.home}|${id}`,
          `STOCK_CARDS_VIEW|${ids.home}|${id}`,
          ...(ids.inventory ? [`STOCK_INVENTORIES_EDIT|${ids.home}|${id}`] : []),
        ]),
      ],
      [`/api/users/${userId}`]: {
        id: userId,
        username: userId,
        firstName: 'Download',
        lastName: 'User',
        active: true,
        homeFacilityId: ids.home,
        roleAssignments: [],
      },
      [`/api/users/${userId}/programs`]: programs,
      [`/api/facilities/${ids.home}`]: {
        id: ids.home,
        code: 'HOME',
        name: 'Fixture Clinic',
        active: true,
        enabled: true,
        type: { id: 'type', code: 'CLINIC', name: 'Clinic' },
        geographicZone: { id: 'zone', code: 'ZONE', name: 'Zone', level: { name: 'District' } },
        supportedPrograms: programs.map((program) => ({
          ...program,
          supportActive: true,
          supportLocallyFulfilled: true,
        })),
      },
      '/api/facilities/minimal': {
        content: [
          { id: ids.home, code: 'HOME', name: 'Fixture Clinic', supportedPrograms: programs },
        ],
      },
      '/api/systemNotifications': { content: [], totalElements: 0, totalPages: 0 },
      '/api/stockCardSummaries': { content: [], totalElements: 0, totalPages: 0 },
      '/api/orderables/search': {
        content: [
          {
            id: 'product',
            productCode: 'MED',
            fullProductName: 'Fixture Product',
            description: null,
            netContent: 10,
            meta: { versionNumber: 1 },
          },
        ],
        totalPages: 1,
      },
      '/api/validDestinations': {
        content: [
          {
            id: 'destination',
            name: 'Fixture Ward',
            programId: ids.program,
            facilityTypeId: 'type',
            isFreeTextAllowed: false,
            geoLevelAffinityId: null,
            node: { id: 'ward-node', referenceId: 'ward', refDataFacility: false },
          },
          {
            id: 'private',
            name: 'Private',
            programId: ids.program,
            facilityTypeId: 'type',
            isFreeTextAllowed: true,
            geoLevelAffinityId: null,
            node: { id: 'private-node', referenceId: 'private', refDataFacility: false },
          },
        ],
        totalPages: 1,
      },
      '/api/validSources': {
        content: [
          {
            id: 'source',
            name: 'Fixture Supplier',
            programId: ids.program,
            facilityTypeId: 'type',
            isFreeTextAllowed: false,
            geoLevelAffinityId: null,
            node: { id: 'supplier-node', referenceId: 'supplier', refDataFacility: false },
          },
        ],
        totalPages: 1,
      },
      '/api/orderables': {
        content: [
          {
            id: 'product',
            productCode: 'MED',
            fullProductName: 'Fixture Product',
            netContent: 10,
            identifiers: { tradeItem: 'trade-product' },
            meta: { versionNumber: 1 },
          },
          {
            id: 'vaccine',
            productCode: 'VAC',
            fullProductName: 'Fixture Vaccine',
            netContent: 1,
            identifiers: { tradeItem: 'trade-vaccine' },
            meta: { versionNumber: 1 },
          },
        ],
        totalPages: 1,
      },
      '/api/orderableFulfills': {},
      '/api/lots': {
        content: [
          {
            id: 'lot-1',
            lotCode: 'LOT-1',
            expirationDate: '2099-12-31',
            tradeItemId: 'trade-vaccine',
          },
        ],
        totalPages: 1,
      },
      '/api/tradeItems': { content: [], totalPages: 1 },
      '/api/validReasons': [
        {
          hidden: false,
          reason: {
            id: 'reason',
            name: 'Damaged',
            reasonType: 'DEBIT',
            reasonCategory: 'ADJUSTMENT',
            isFreeTextAllowed: true,
            tags: [],
          },
        },
        {
          hidden: false,
          reason: {
            id: 'issue-reason',
            name: 'Issue',
            reasonType: 'DEBIT',
            reasonCategory: 'TRANSFER',
            isFreeTextAllowed: false,
            tags: [],
          },
        },
        {
          hidden: false,
          reason: {
            id: 'receive-reason',
            name: 'Receive',
            reasonType: 'CREDIT',
            reasonCategory: 'TRANSFER',
            isFreeTextAllowed: false,
            tags: [],
          },
        },
      ],
    };
    if (ids.inventory) {
      if (url.pathname === '/api/physicalInventories')
        return route.fulfill({
          json:
            url.searchParams.get('program') === ids.program
              ? [
                  {
                    id: 'inventory',
                    facilityId: ids.home,
                    programId: ids.program,
                    lineItems: [
                      { orderableId: 'product', quantity: 20 },
                      { orderableId: 'second', lotId: 'existing', quantity: null },
                    ],
                  },
                ]
              : [],
        });
      if (['/api/orderables', '/api/orderables/search'].includes(url.pathname))
        return route.fulfill({ json: { content: products, totalPages: 1 } });
      if (url.pathname === '/api/orderableFulfills')
        return route.fulfill({
          json: { product: { canFulfillForMe: [] }, second: { canFulfillForMe: [] } },
        });
      if (url.pathname === '/api/lots')
        return route.fulfill({
          json: {
            content: [
              {
                id: 'existing',
                lotCode: 'EXISTING',
                tradeItemId: 'second-trade',
                expirationDate: '2030-01-01',
              },
            ],
            totalPages: 1,
          },
        });
      if (url.pathname === '/api/v2/stockCardSummaries' && !url.searchParams.has('nonEmptyOnly'))
        return route.fulfill({
          json: {
            content: products.map((product) => ({
              orderable: { id: product.id, versionNumber: 1 },
              canFulfillForMe: [
                {
                  stockCard: { id: `card-${product.id}` },
                  orderable: { id: product.id, versionNumber: 1 },
                  lot: product.id === 'second' ? { id: 'existing' } : null,
                  stockOnHand: product.id === 'product' ? 12 : 20,
                  active: true,
                },
              ],
            })),
            totalPages: 1,
          },
        });
    }
    if (url.pathname === '/api/v2/stockCardSummaries') {
      if (url.searchParams.get('nonEmptyOnly') !== 'true')
        return route.fulfill(
          url.searchParams.get('programId') === 'never'
            ? { status: 503, json: {} }
            : {
                json: {
                  content: ['product', 'vaccine'].map((id) => ({
                    orderable: { id, versionNumber: 1 },
                    canFulfillForMe: [],
                  })),
                  totalPages: 1,
                },
              },
        );

      if (url.searchParams.get('programId') === 'never')
        return route.fulfill({ status: 503, json: { message: 'Unavailable program' } });
      if ((await stock()) === 'fail') return route.abort('timedout');
      return route
        .fulfill({
          json: {
            content: [
              {
                orderable: { id: 'product', versionNumber: 1 },
                canFulfillForMe: [
                  {
                    stockCard: { id: 'card' },
                    orderable: { id: 'product' },
                    lot: null,
                    stockOnHand: 20,
                  },
                ],
              },
            ],
            totalElements: 1,
            number: 0,
            totalPages: 1,
          },
        })
        .catch(() => undefined);
    }
    return route.fulfill(
      url.pathname in fixtures ? { json: fixtures[url.pathname] } : { status: 404, json: {} },
    );
  });
  await context.route('**/api/stockEvents**', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  );
  await context.route('**/localeSettings{,/**,?*}', (route) =>
    route.fulfill({ json: { timeZoneId: 'UTC' } }),
  );
}
export async function login(
  page: Page,
  username = 'download-user',
  programName = 'Fixture Medicines',
  target = '/stock-management/adjustments',
) {
  await page.goto(`./login?redirect=${encodeURIComponent(target)}`);
  await page.getByRole('textbox', { name: 'Username', exact: true }).fill(username);
  await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.waitForURL((url) => url.pathname.endsWith(target));
  await page.getByText(programName, { exact: true }).first().waitFor();
}
export async function generation(page: Page) {
  return page.evaluate(async () => {
    const name = (await indexedDB.databases()).find((db) =>
      db.name?.endsWith(':download-user'),
    )?.name;
    if (!name) return null;
    return new Promise<string | null>((resolve) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => {
        const db = request.result;
        const read = db
          .transaction('homeStockDownloads')
          .objectStore('homeStockDownloads')
          .get(['home', 'program']);
        read.onsuccess = () => {
          db.close();
          resolve(read.result?.generation ?? null);
        };
      };
    });
  });
}
