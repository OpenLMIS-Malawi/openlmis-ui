import { QueryClient } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
import { useLoginData } from '@/features/auth/store/login-data';
import { fetchLotsByIds, fetchOrderablesByIds } from '@/features/reference-data/api/api';
import { fetchStockCardSummaries } from '@/features/stock-on-hand/api/api';
import { stockCardSummariesOptions } from '@/features/stock-on-hand/api/queries';
import { queryKeys } from '@/lib/key-factory';
import { SessionEndedError } from '@/lib/session-scope';

vi.mock('@/features/reference-data/api/api', () => ({
  fetchOrderablesByIds: vi.fn(),
  fetchLotsByIds: vi.fn(),
}));
vi.mock('@/features/stock-on-hand/api/api', () => ({ fetchStockCardSummaries: vi.fn() }));

const facility = { facilityId: 'f1', programId: 'p1' };
const options = stockCardSummariesOptions(facility, undefined, true);
const stockPage = (page: number) => ({
  content: [
    {
      orderable: { id: `product-${page}` },
      stockOnHand: 1,
      canFulfillForMe: [
        {
          stockCard: { id: `card-${page}` },
          orderable: { id: `product-${page}` },
          lot: { id: `lot-${page}` },
          stockOnHand: 1,
          occurredDate: null,
          active: true,
        },
      ],
    },
  ],
  totalElements: 2,
  totalPages: 2,
  number: page,
  size: 100,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchOrderablesByIds).mockResolvedValue([]);
  vi.mocked(fetchLotsByIds).mockResolvedValue([]);
  vi.mocked(fetchStockCardSummaries).mockImplementation(async ({ page }) => stockPage(page));
});

it('loads bounded pages and hydrates their merged lookups once per scope', async () => {
  const client = new QueryClient();
  const first = await client.fetchQuery(options);
  expect(await client.fetchQuery(options)).toBe(first);
  expect(first.content).toEqual([...stockPage(0).content, ...stockPage(1).content]);
  expect(vi.mocked(fetchStockCardSummaries).mock.calls.map(([params]) => params)).toEqual([
    { ...facility, nonEmptyOnly: true, page: 0, size: 100 },
    { ...facility, nonEmptyOnly: true, page: 1, size: 100 },
  ]);
  expect(fetchOrderablesByIds).toHaveBeenCalledExactlyOnceWith(['product-0', 'product-1'], {
    signal: expect.any(AbortSignal),
  });
  expect(fetchLotsByIds).toHaveBeenCalledExactlyOnceWith(['lot-0', 'lot-1'], {
    signal: expect.any(AbortSignal),
  });
  await client.invalidateQueries({ queryKey: queryKeys.stockCardSummaries.all });
  await client.fetchQuery(options);
  expect(fetchStockCardSummaries).toHaveBeenCalledTimes(4);
});

it('fails the whole generation when a later page fails', async () => {
  const client = new QueryClient();
  const error = new Error('Second page failed');
  vi.mocked(fetchStockCardSummaries)
    .mockResolvedValueOnce(stockPage(0))
    .mockRejectedValueOnce(error);
  await expect(client.fetchQuery(options)).rejects.toBe(error);
  expect(client.getQueryData(options.queryKey)).toBeUndefined();
  expect(fetchOrderablesByIds).not.toHaveBeenCalled();
});

it.each(['cancellation', 'owner change'] as const)(
  'does not replace complete stock after %s',
  async (interruption) => {
    const client = new QueryClient();
    const prior = await client.fetchQuery(options);
    const started = Promise.withResolvers<void>();
    const pending = Promise.withResolvers<ReturnType<typeof stockPage>>();
    vi.mocked(fetchStockCardSummaries).mockImplementationOnce(() => {
      started.resolve();
      return pending.promise;
    });
    const result = client.fetchQuery({ ...options, staleTime: 0 }).catch((error: unknown) => error);
    await started.promise;
    if (interruption === 'cancellation') {
      await client.cancelQueries({ queryKey: options.queryKey });
    } else {
      useLoginData.getState().setLoginData({
        referenceDataUserId: 'changed-owner',
        username: 'other',
        accessToken: 'token',
      });
    }
    pending.resolve(stockPage(0));
    const error = await result;
    if (interruption === 'owner change') expect(error).toBeInstanceOf(SessionEndedError);
    expect(client.getQueryData(options.queryKey)).toBe(prior);
    expect(fetchStockCardSummaries).toHaveBeenCalledTimes(3);
    expect(fetchOrderablesByIds).toHaveBeenCalledTimes(1);
  },
);
