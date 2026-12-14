import { fetchLotsByIds, fetchOrderablesByIds } from '@/features/reference-data/api/api';
import { fetchStockCardSummaries } from '@/features/stock-on-hand/api/api';
import { summaryIds } from '@/features/stock-on-hand/lib/stock-groups';
import type {
  DeviceStockOnHandReader,
  StockCardSummary,
  StockOnHandSource,
  StockSummaryScope,
} from '@/features/stock-on-hand/lib/types';
import { deviceQuery } from '@/lib/device-query';
import { queryKeys } from '@/lib/key-factory';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';

const STOCK_SUMMARY_PAGE_SIZE = 100;

async function fetchCompleteStockOnHand(
  scope: StockSummaryScope,
  signal: AbortSignal,
): Promise<StockOnHandSource> {
  const session = getSessionScope();
  const content: StockCardSummary[] = [];
  const checkCurrent = () => {
    signal.throwIfAborted();
    assertSessionScope(session);
  };
  for (let page = 0; ; page += 1) {
    checkCurrent();
    const result = await fetchStockCardSummaries(
      { ...scope, nonEmptyOnly: true, page, size: STOCK_SUMMARY_PAGE_SIZE },
      signal,
    );
    checkCurrent();
    if (result.number !== page || !Number.isInteger(result.totalPages) || result.totalPages < 0)
      throw new Error('Invalid stock summary page');
    content.push(...result.content);
    if (page + 1 >= result.totalPages) {
      if (content.length !== result.totalElements) throw new Error('Incomplete stock summaries');
      break;
    }
    if (!result.content.length) throw new Error('Incomplete stock summaries');
  }
  const { orderableIds, lotIds } = summaryIds(content);
  const [products, lots] = await Promise.all([
    fetchOrderablesByIds(orderableIds, { signal }),
    fetchLotsByIds(lotIds, { signal }),
  ]);
  checkCurrent();
  return { content, products, lots };
}

export const stockCardSummariesOptions = (
  { facilityId, programId }: StockSummaryScope,
  device: DeviceStockOnHandReader | undefined,
  online: boolean,
) => {
  const scope = { facilityId, programId };
  return deviceQuery({
    queryKey: queryKeys.stockCardSummaries.list(scope),
    online,
    server: ({ signal }) => fetchCompleteStockOnHand(scope, signal),
    device: device ? () => device(scope) : undefined,
    staleTime: 30_000,
  });
};
