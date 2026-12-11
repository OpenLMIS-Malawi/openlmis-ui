import type { StockPeriodThresholds } from '@/features/reference-data/lib/types';
import type { StockCard } from '@/features/stock-card/lib/types';
import { getLocalDb, getLocalDbUserId, LOCAL_TABLES, localTable } from '@/integrations/local-db';
import { LocalDataUnavailableError } from '@/lib/local-data';
import { putOwnedRecord, readOwnedRecord } from '@/lib/local-records';
import { readOfflineAccess } from '@/lib/offline-access';
import { randomId } from '@/lib/random-id';
import { assertSessionScope, getSessionScope, getSessionUserId } from '@/lib/session-scope';
import { type HomeStockAccess, isHomeStockScope } from '@/lib/stock-programs';

type SavedStockCard = {
  id: string;
  userId: string;
  card: StockCard;
  fetchedAt: number;
  generation?: string;
  formatVersion: 1;
};

export async function saveStockCardHistory(card: StockCard, verifiedAccess?: HomeStockAccess) {
  const scope = getSessionScope();
  let access: HomeStockAccess;
  try {
    access = verifiedAccess ?? (await readOfflineAccess());
  } catch (error) {
    if (error instanceof LocalDataUnavailableError) return;
    throw error;
  }
  assertSessionScope(scope);
  if (!isHomeStockScope(access, card.facility.id, card.program.id)) return;
  const generation = randomId();
  await putOwnedRecord(LOCAL_TABLES.stockCardHistory, {
    id: card.id,
    userId: getLocalDbUserId(),
    card,
    fetchedAt: Date.now(),
    generation,
    formatVersion: 1,
  });
  assertSessionScope(scope);
  return generation;
}

export async function mergeStockCardThresholds(
  id: string,
  userId: string,
  generation: string,
  stockPeriods: StockPeriodThresholds,
) {
  const scope = getSessionScope();
  if (getSessionUserId() !== userId) return;
  const table = localTable<SavedStockCard>(LOCAL_TABLES.stockCardHistory);
  await getLocalDb().transaction('rw', table, async () => {
    assertSessionScope(scope);
    const record = await table.get(id);
    assertSessionScope(scope);
    if (record?.userId !== userId || record.card.id !== id || record.generation !== generation)
      return;
    await table.put({ ...record, card: { ...record.card, stockPeriods } });
    assertSessionScope(scope);
  });
}

export async function readStockCardHistory(id: string): Promise<StockCard | undefined> {
  const saved = await readOwnedRecord<SavedStockCard>(LOCAL_TABLES.stockCardHistory, id, {
    formats: [1],
    accept: (record) => record.card.id === id,
  });
  if (!saved) return undefined;
  return {
    ...saved.card,
    summaryOnly: false,
    device: { fetchedAt: saved.fetchedAt, generation: `history:${saved.fetchedAt}` },
  };
}
