import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SessionEndedError } from '@/features/auth/lib/session';
import { useLoginData } from '@/features/auth/store/login-data';
import {
  mergeStockCardThresholds,
  readStockCardHistory,
  saveStockCardHistory,
} from '@/features/stock-card/lib/history-cache';
import type { StockCard } from '@/features/stock-card/lib/types';
import { getLocalDb, LOCAL_TABLES } from '@/integrations/local-db';
import { seedHomeStock } from '@/test-utils/home-stock';
import { offlineAccessFixture } from '@/test-utils/offline-access';

const card: StockCard = {
  id: 'card',
  facility: { id: 'home', code: 'H', name: 'Home' },
  program: { id: 'p', code: 'P', name: 'Program' },
  orderable: { id: 'o', productCode: 'MED', fullProductName: 'Medicine' },
  lot: null,
  stockOnHand: 12,
  active: true,
  lineItems: [{ id: 'l', occurredDate: '2026-01-01', quantity: 12, stockOnHand: 12 }],
};

beforeEach(async () => {
  useLoginData.setState({ referenceDataUserId: 'history-owner' });
  await getLocalDb().table(LOCAL_TABLES.stockCardHistory).clear();
  await seedHomeStock(card, 'history-owner');
});
afterEach(() => {
  useLoginData.setState({ referenceDataUserId: null });
  vi.restoreAllMocks();
});

it('isolates histories by owner and retains the original copy across sign-out', async () => {
  await saveStockCardHistory(card);
  useLoginData.setState({ referenceDataUserId: 'another-history-owner' });
  expect(await readStockCardHistory(card.id)).toBeUndefined();
  await seedHomeStock(card, 'another-history-owner');
  await saveStockCardHistory({ ...card, stockOnHand: 999 });
  useLoginData.setState({ referenceDataUserId: null });
  useLoginData.setState({ referenceDataUserId: 'history-owner' });
  expect(await readStockCardHistory(card.id)).toMatchObject({
    stockOnHand: 12,
    lineItems: card.lineItems,
  });
});

it('keeps every viewed home card and replaces its history on a newer view', async () => {
  let now = 1000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  for (let index = 0; index < 50; index++) {
    now += 1;
    await saveStockCardHistory({ ...card, id: `card-${index}` });
  }
  now += 1;
  await saveStockCardHistory({ ...card, id: 'card-0' });
  now += 1;
  await saveStockCardHistory({ ...card, id: 'card-50' });
  expect(await getLocalDb().table(LOCAL_TABLES.stockCardHistory).count()).toBe(51);
  expect(await readStockCardHistory('card-1')).toMatchObject({ id: 'card-1' });
  expect(await readStockCardHistory('card-0')).toMatchObject({ device: { fetchedAt: now - 1 } });
  expect(await readStockCardHistory('card-50')).toMatchObject({ device: { fetchedAt: now } });
});

it('rejects a pending save after the identity changes, without writing to either owner', async () => {
  const saving = saveStockCardHistory(card);
  const rejected = expect(saving).rejects.toBeInstanceOf(SessionEndedError);
  useLoginData.setState({ referenceDataUserId: 'late-history-owner' });
  await rejected;
  expect(await readStockCardHistory(card.id)).toBeUndefined();
  useLoginData.setState({ referenceDataUserId: 'history-owner' });
  expect(await readStockCardHistory(card.id)).toBeUndefined();
});

it('does not save supervised cards or home programs without viewing rights', async () => {
  await saveStockCardHistory({
    ...card,
    id: 'supervised',
    facility: { ...card.facility, id: 'other' },
  });
  await saveStockCardHistory({
    ...card,
    id: 'unsupported',
    program: { ...card.program, id: 'other' },
  });
  const table = getLocalDb().table(LOCAL_TABLES.offlineAccess);
  await table.update('history-owner', { permissionStrings: ['STOCK_ADJUST|home|p'] });
  await saveStockCardHistory(card);
  expect(await getLocalDb().table(LOCAL_TABLES.stockCardHistory).count()).toBe(0);
});

it('saves verified foreground home history before the first access download is published', async () => {
  const access = offlineAccessFixture({ userId: 'history-owner' });
  await getLocalDb().table(LOCAL_TABLES.offlineAccess).clear();
  await saveStockCardHistory(card, access);
  expect(await readStockCardHistory(card.id)).toMatchObject({ lineItems: card.lineItems });
});

it('merges optional stock periods only into the matching viewed history generation', async () => {
  const first = await saveStockCardHistory(card);
  const current = await saveStockCardHistory({ ...card, stockOnHand: 15 });
  if (!first || !current) throw new Error('Missing saved history');
  const snapshot = await readStockCardHistory(card.id);
  const thresholds = { minPeriodsOfStock: 2, maxPeriodsOfStock: 4 };
  await mergeStockCardThresholds(card.id, 'history-owner', first, thresholds);
  await mergeStockCardThresholds(card.id, 'other-owner', current, thresholds);
  expect(await readStockCardHistory(card.id)).toEqual(snapshot);
  await mergeStockCardThresholds(card.id, 'history-owner', current, thresholds);
  expect(await readStockCardHistory(card.id)).toEqual({ ...snapshot, stockPeriods: thresholds });
});
