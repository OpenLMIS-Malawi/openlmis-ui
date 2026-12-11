import type { LotSummary, Orderable } from '@/features/reference-data/lib/types';
import type { DeviceSnapshot } from '@/lib/local-data';

/** One stock card that can fill the product: the product itself, a lot of it, or a substitute. */
export type StockCardSummaryEntry = {
  stockCard: { id: string } | null;
  orderable: { id: string };
  lot: { id: string } | null;
  stockOnHand: number | null;
  occurredDate: string | null;
  active: boolean;
};

export type StockCardSummary = {
  orderable: { id: string };
  stockOnHand: number | null;
  canFulfillForMe: StockCardSummaryEntry[];
};

export type StockSummaryScope = { facilityId: string; programId: string };

export type StockSummaryProjection = {
  includeInactive?: boolean;
  page: number;
  size: number;
  orderableCode?: string;
  orderableName?: string;
  lotCode?: string;
};

export type StockCardSummariesQuery = StockSummaryScope & {
  nonEmptyOnly: true;
  page: number;
  size: number;
};

/** A card's product or lot is `undefined` while unnamed, when its lookup did not list it. */
export type StockCardRow = {
  id: string;
  stockCardId: string | null;
  product: Orderable | undefined;
  lot: LotSummary | undefined | null;
  stockOnHand: number | null;
  occurredDate: string | null;
};

export type StockProductGroup = {
  id: string;
  product: Orderable | undefined;
  stockOnHand: number | null;
  cards: StockCardRow[];
};

export type StockOnHandSource = {
  content: StockCardSummary[];
  products: Orderable[];
  lots: LotSummary[];
  device?: DeviceSnapshot;
};

export type DeviceStockOnHandReader = (scope: StockSummaryScope) => Promise<StockOnHandSource>;
