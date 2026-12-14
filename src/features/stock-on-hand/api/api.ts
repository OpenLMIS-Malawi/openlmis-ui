import type { StockCardSummariesQuery, StockCardSummary } from '@/features/stock-on-hand/lib/types';
import { client } from '@/integrations/axios';
import { fetchReport } from '@/lib/fetch-report';
import { MALAWI_REPORTS } from '@/lib/malawi-reports';
import type { Page } from '@/lib/types';

export async function fetchStockCardSummaries(
  query: StockCardSummariesQuery,
  signal?: AbortSignal,
) {
  const { data } = await client.get<Page<StockCardSummary>>('/v2/stockCardSummaries', {
    params: query,
    signal,
  });
  return data;
}

type ReportParams = { programId: string; facilityId: string };

export function fetchStockOnHandReport({ programId, facilityId }: ReportParams) {
  return fetchReport(MALAWI_REPORTS.stockOnHand.pdf, {
    program: programId,
    facility: facilityId,
  });
}
