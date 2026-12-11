import { describe, expect, it } from 'vitest';
import { quantityValue } from '@/components/form/quantity-value';
import {
  buildInventoryLines,
  filterInventoryLines,
  inventoryBaseline,
  inventoryFirstInvalid,
  inventoryLineKey,
  inventoryLocalCopy,
  inventoryPage,
  inventoryPageOf,
  inventoryProgress,
  inventoryStructureEqual,
} from '@/features/stock-events/lib/physical-inventory-lines';

const product = {
  id: 'p',
  productCode: 'C1',
  fullProductName: 'Aspirin',
  description: null,
  netContent: 10,
  dispensable: { displayUnit: 'Strip' },
  programs: [{ programId: 'program', orderableCategoryDisplayName: 'Medicines' }],
};
const stock = { orderable: product, lot: null, stockOnHand: 5, stockCardId: 'card', active: true };
const server = [{ orderableId: 'p', lotId: null, quantity: -1, stockAdjustments: [] }];
const lines = () => buildInventoryLines([stock], server);

describe('inventory line identities and merge', () => {
  it('distinguishes no lot, a saved lot and two new lots', () => {
    expect([
      inventoryLineKey('p'),
      inventoryLineKey('p', 'l'),
      inventoryLineKey('p', null, 'a'),
      inventoryLineKey('p', null, 'b'),
    ]).toEqual(['p|none', 'p|l', 'p|new:a', 'p|new:b']);
  });
  it('marks saved -1 as a member with a blank count and gives local changes precedence', () => {
    expect(lines()[0]).toMatchObject({ isAdded: true, quantity: { doses: '' } });
    const local = { ...lines()[0], quantity: quantityValue('9', 10), justAdded: true };
    expect(buildInventoryLines([stock], server, [local])[0]).toMatchObject({
      quantity: quantityValue('9', 10),
      justAdded: true,
    });
  });
  it('includes zero counts and reasons without a card and drops ineligible products only once loaded', () => {
    const stockless = { ...stock, stockCardId: null, stockOnHand: null };
    expect(buildInventoryLines([stockless], [])).toEqual([]);
    expect(buildInventoryLines([stockless], [{ orderableId: 'p', quantity: 0 }])).toHaveLength(1);
    expect(
      buildInventoryLines(
        [stockless],
        [
          {
            orderableId: 'p',
            stockAdjustments: [
              { reason: { id: 'r', name: 'Lost', reasonType: 'DEBIT' }, quantity: 1 },
            ],
          },
        ],
      ),
    ).toHaveLength(1);
    expect(buildInventoryLines([stock], server)).toHaveLength(1);
  });
});

describe('inventory display', () => {
  it('does not search a no-lot label when no product has a lot, as legacy', () => {
    expect(
      filterInventoryLines(lines(), { keyword: 'No Lot Defined' }, String, 'No Lot Defined'),
    ).toEqual([]);
  });
  const counted = {
    ...lines()[0],
    quantity: quantityValue('9', 10),
    lot: { id: 'l', lotCode: 'Batch', expirationDate: '2026-01-02' },
  };
  it.each([' c1 ', 'aspirin', 'aspirin - strip', 'strip', '5', '9', 'batch', '02/01/2026'])(
    'searches legacy fields: %s',
    (keyword) => {
      expect(filterInventoryLines([counted], { keyword }, () => '02/01/2026')).toEqual([counted]);
    },
  );
  it('hides only inactive zero balances and searches the no-lot label', () => {
    const inactive = { ...lines()[0], active: false, stockOnHand: 0 };
    expect(
      filterInventoryLines([inactive, { ...inactive, stockOnHand: 2 }], {}, String),
    ).toHaveLength(1);
    expect(filterInventoryLines([inactive], { includeInactive: true }, String)).toEqual([inactive]);
    expect(
      filterInventoryLines(
        [...lines(), counted],
        { keyword: 'No Lot Defined' },
        String,
        'No Lot Defined',
      ),
    ).toHaveLength(1);
  });
  it('pages whole products, orders no lot before lot codes and builds category bands', () => {
    const many = Array.from({ length: 21 }, (_, i) => ({
      ...counted,
      key: String(i),
      orderable: { ...product, id: String(i), productCode: String(i).padStart(2, '0') },
    }));
    const page = inventoryPage(
      [...many, { ...many[0], key: 'no-lot', lot: null }],
      'program',
      1,
      20,
    );
    expect(page.total).toBe(21);
    expect(page.groups).toHaveLength(20);
    expect(page.groups[0].lines.map((line) => line.lot?.id ?? null)).toEqual([null, 'l']);
    expect(page.bands[0].category).toBe('Medicines');
    expect(inventoryPage(many, 'program', 99, 20)).toMatchObject({
      page: 2,
      groups: [expect.objectContaining({ orderable: expect.objectContaining({ id: '20' }) })],
    });
  });
  it('orders by the selected category order and case-insensitive names before paging whole products', () => {
    const make = (id: string, name: string, order: number | undefined, otherOrder: number) => ({
      ...counted,
      key: id,
      orderable: {
        ...product,
        id,
        productCode: id,
        fullProductName: name,
        programs: [
          {
            programId: 'other',
            orderableCategoryDisplayOrder: otherOrder,
            orderableCategoryDisplayName: 'Other',
          },
          {
            programId: 'program',
            orderableCategoryDisplayOrder: order,
            orderableCategoryDisplayName: order === 1 ? 'First' : 'Second',
          },
        ],
      },
    });
    const first = make('Z', 'alpha', 1, 9);
    const second = make('A', 'Beta', 1, 6);
    const third = make('B', 'aardvark', 2, 1);
    const unknown = make('C', 'Aardvark', undefined, 0);
    const batch = {
      ...first,
      key: 'first-batch',
      lot: { ...counted.lot, id: 'later', lotCode: 'Second' },
    };
    const catalog = [unknown, third, second, batch, first];
    const page = (number: number) => inventoryPage(catalog, 'program', number, 2).groups;
    expect(page(1).map(({ orderable }) => orderable.id)).toEqual(['Z', 'A']);
    expect(page(1)[0].lines.map((line) => line.lot?.id)).toEqual(['l', 'later']);
    expect(page(2).map(({ orderable }) => orderable.id)).toEqual(['B', 'C']);
  });
  it('counts a product only when every displayed line is counted, including zero', () => {
    expect(inventoryProgress([counted, { ...lines()[0], key: 'blank' }])).toEqual({
      count: 0,
      total: 1,
    });
    expect(
      inventoryProgress([counted, { ...lines()[0], key: 'zero', quantity: quantityValue('0') }]),
    ).toEqual({ count: 1, total: 1 });
  });
});

it('keeps a removed server row removed when the device copy is reopened', () => {
  const original = lines();
  const draft = { id: 'd', programId: 'program', facilityId: 'f', lineItems: server };
  const copy = inventoryLocalCopy(draft, [], original);
  expect(copy.removedKeys).toEqual(['p|none']);
  expect(buildInventoryLines([stock], server, copy.lines, copy.removedKeys)).toEqual([]);
});
it('does not format expiry dates while there is no keyword', () => {
  const format = () => {
    throw new Error('Unexpected date formatting');
  };
  const dated = { ...lines()[0], lot: { id: 'l', lotCode: 'L', expirationDate: '2026-01-01' } };
  expect(filterInventoryLines([dated], {}, format)).toEqual([dated]);
});
it('finds a line page in category-band order rather than input order', () => {
  const items = ['B', 'A'].map((id) => ({
    ...lines()[0],
    key: id,
    orderable: { ...product, id, productCode: id },
  }));
  expect(inventoryPageOf(items, items[1], 'program', 1)).toBe(1);
});

it('focuses the first invalid line in each page category-band order after clearing Keywords', () => {
  const items = ['A', 'B', 'C'].map((id, index) => ({
    ...lines()[0],
    key: id,
    orderable: {
      ...product,
      id,
      productCode: id,
      programs: [
        { programId: 'program', orderableCategoryDisplayName: index === 1 ? 'Second' : 'First' },
      ],
    },
  }));
  expect(inventoryFirstInvalid(items, [items[1], items[2]], 'program', false, 3)?.key).toBe('C');
  expect(inventoryFirstInvalid(items, [items[1], items[2]], 'program', false, 2)?.key).toBe('B');
});

it('keeps the whole modified device draft ahead of another user save while refreshing stock', () => {
  const cards = ['A', 'B'].map((id) => ({ ...stock, orderable: { ...product, id } }));
  const initial = buildInventoryLines(cards, [
    { orderableId: 'A', quantity: 5 },
    { orderableId: 'B', quantity: 8 },
  ]);
  const edited = [{ ...initial[0], quantity: quantityValue('6') }, initial[1]];
  const copy = inventoryLocalCopy({ id: 'd', facilityId: 'f', programId: 'p' }, edited, initial);
  expect(copy.lines).toHaveLength(2);
  const reopened = buildInventoryLines(
    cards.map((card) => ({ ...card, stockOnHand: 12, active: false, stockCardId: 'fresh' })),
    [
      { orderableId: 'A', quantity: 5 },
      { orderableId: 'B', quantity: 20 },
    ],
    copy.lines,
    copy.removedKeys,
  );
  expect(reopened.map((line) => line.quantity.doses)).toEqual(['6', '8']);
  expect(reopened[1]).toMatchObject({ stockOnHand: 12, stockCardId: 'fresh', active: false });
});
it('does not restore server draft state or stockless membership absent from a modified copy', () => {
  const stockless = { ...stock, stockCardId: null, stockOnHand: null };
  expect(buildInventoryLines([stockless], [{ orderableId: 'p', quantity: 20 }], [])).toEqual([]);
  expect(
    buildInventoryLines([stock], [{ orderableId: 'p', quantity: 20 }], [lines()[0]])[0],
  ).toMatchObject({ quantity: { doses: '' }, isAdded: true });
});

it('ignores editable values when comparing grid structure but catches membership and lot edits', () => {
  const original = lines();
  expect(
    inventoryStructureEqual(original, [
      {
        ...original[0],
        quantity: quantityValue('7'),
        vvmStatus: 'STAGE_1',
        stockAdjustments: [{ reason: { id: 'r' }, quantity: 2 }],
      },
    ]),
  ).toBe(true);
  expect(inventoryStructureEqual(original, [])).toBe(false);
  expect(inventoryStructureEqual(original, [{ ...original[0], active: false }])).toBe(false);
  expect(inventoryStructureEqual(original, [{ ...original[0], justAdded: true }])).toBe(false);
  expect(
    inventoryStructureEqual(original, [
      {
        ...original[0],
        newLot: {
          clientId: 'new',
          lotCode: 'changed',
          expirationDate: null,
          tradeItemId: 't',
        },
      },
    ]),
  ).toBe(false);
});

it('does not mark a saved inactive zero-stock line as displayed on opening', () => {
  const hidden = { ...stock, active: false, stockOnHand: 0 };
  expect(buildInventoryLines([hidden], server)[0].isAdded).toBe(false);
  expect(buildInventoryLines([hidden], [{ orderableId: 'p', quantity: 3 }])[0].isAdded).toBe(false);
});

it('preserves the stored offline baseline when removed lines are absent from the copy', () => {
  const current = lines();
  const baselineKeys = [current[0].key, 'removed|none'];
  const result = inventoryLocalCopy(
    { id: 'draft', programId: 'program', facilityId: 'home' },
    current,
    inventoryBaseline([stock], server, {
      draftId: 'draft',
      programId: 'program',
      facilityId: 'home',
      lines: current,
      baselineKeys,
      removedKeys: ['removed|none'],
      modified: true,
      savedAt: 123,
    }),
    true,
    { fetchedAt: 123, generation: 'offline' },
  );
  expect(result.baselineKeys).toEqual(baselineKeys);
  expect(result.removedKeys).toEqual(['removed|none']);
});

it('finds the first invalid line in category display order on a late page', () => {
  const items = Array.from({ length: 100 }, (_, index) => {
    const id = String(index).padStart(3, '0');
    return {
      ...lines()[0],
      key: id,
      orderable: {
        ...product,
        id,
        productCode: id,
        programs: [
          {
            programId: 'program',
            orderableCategoryDisplayName: index % 2 ? 'Second' : 'First',
          },
        ],
      },
    };
  });
  const invalid = [items[99], items[98], items[97]];
  const first = inventoryFirstInvalid([...items].reverse(), invalid, 'program', false, 20);
  expect(first).toBe(items[98]);
  expect(first && inventoryPageOf(items, first, 'program', 20)).toBe(5);
});
