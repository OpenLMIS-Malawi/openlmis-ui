import { beforeEach, expect, it, vi } from 'vitest';
import { fetchOrderCsv, fetchOrderPdf, fetchOrderStockOnHand } from '@/features/orders/api/api';
import { client } from '@/integrations/axios';

vi.mock('@/integrations/axios', () => ({ client: { get: vi.fn() } }));
beforeEach(() => vi.resetAllMocks());
it('uses each summary balance across every page and defaults absent products to zero', async () => {
  vi.mocked(client.get)
    .mockResolvedValueOnce({
      data: {
        content: [
          {
            orderable: { id: 'a' },
            stockOnHand: -13,
            canFulfillForMe: [{ orderable: { id: 'a' }, stockOnHand: 999 }],
          },
        ],
        totalPages: 2,
      },
    })
    .mockResolvedValueOnce({
      data: {
        content: [{ orderable: { id: 'b' }, stockOnHand: 20, canFulfillForMe: [] }],
        totalPages: 2,
      },
    });
  await expect(
    fetchOrderStockOnHand({ programId: 'p', facilityId: 'f', orderableIds: ['a', 'b', 'c'] }),
  ).resolves.toEqual([
    { orderable: { id: 'a' }, stockOnHand: -13 },
    { orderable: { id: 'b' }, stockOnHand: 20 },
    { orderable: { id: 'c' }, stockOnHand: 0 },
  ]);
  expect(client.get).toHaveBeenCalledTimes(2);
  expect(vi.mocked(client.get).mock.calls[1][1]).toMatchObject({
    params: { orderableId: ['a', 'b', 'c'], page: 1 },
  });
});
it('does not turn a refused stock request into zero balances', async () => {
  const error = new Error('Refused');
  vi.mocked(client.get).mockRejectedValue(error);
  await expect(
    fetchOrderStockOnHand({ programId: 'p', facilityId: 'f', orderableIds: ['a'] }),
  ).rejects.toBe(error);
});

it('uses the Malawi order template for PDF and CSV with only the order ID', async () => {
  const report = new Blob(['pdf'], { type: 'application/pdf' });
  const csv = new Blob(['order'], { type: 'text/csv' });
  vi.mocked(client.get)
    .mockResolvedValueOnce({ data: report })
    .mockResolvedValueOnce({
      data: csv,
      headers: { 'content-disposition': 'attachment; filename="order.csv"' },
    });

  expect(await fetchOrderPdf('order-uuid')).toBe(report);
  expect(await fetchOrderCsv('order-uuid')).toEqual({ blob: csv, filename: 'order.csv' });
  expect(client.get).toHaveBeenNthCalledWith(
    1,
    '/reports/templates/malawi/3c9d1e80-1e45-4adb-97d9-208b6fdceeec/pdf',
    { params: { order: 'order-uuid' }, responseType: 'blob' },
  );
  expect(client.get).toHaveBeenNthCalledWith(
    2,
    '/reports/templates/malawi/3c9d1e80-1e45-4adb-97d9-208b6fdceeec/csv',
    { params: { order: 'order-uuid' }, responseType: 'blob' },
  );
});
