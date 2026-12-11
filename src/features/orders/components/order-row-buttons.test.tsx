import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, expect, it, vi } from 'vitest';
import { InCardContext } from '@/components/display/card-actions';
import { Toaster } from '@/components/ui/sonner';
import { retryOrderTransfer } from '@/features/orders/api/api';
import { OrderRowButtons } from '@/features/orders/components/order-row-buttons';
import { queryKeys } from '@/lib/key-factory';
import { orderSummary } from '@/test-utils/order-fixtures';
import { renderPage } from '@/test-utils/render-page';

vi.mock('@/features/orders/api/api', () => ({
  retryOrderTransfer: vi.fn(),
  fetchOrderPdf: vi.fn(),
  fetchOrderCsv: vi.fn(),
}));
const i18n = createInstance();
await i18n.init({
  lng: 'en',
  keySeparator: false,
  resources: { en: { translation: { 'orders.action-for': '{{action}}: Order {{order}}' } } },
});
beforeEach(() => vi.resetAllMocks());

it.each(['false', 'true', 'rejected'] as const)(
  'reports Retry outcome %s and invalidates only after success',
  async (outcome) => {
    const response = Promise.withResolvers<{ result: boolean }>();
    vi.mocked(retryOrderTransfer).mockReturnValue(response.promise);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const orders = queryKeys.orders.list({});
    const home = [...queryKeys.home.all, 'counts'];
    client.setQueryData(orders, {});
    client.setQueryData(home, {});
    const user = userEvent.setup();
    renderPage(
      <I18nextProvider i18n={i18n}>
        <OrderRowButtons
          order={{ ...orderSummary('a'), status: 'TRANSFER_FAILED' }}
          search={{}}
          access={{ canEdit: false, canReport: true, retrySupplierIds: ['supplier'] }}
          disabled={false}
        />
        <Toaster />
      </I18nextProvider>,
      { queryClient: client },
    );
    await user.click(await screen.findByRole('button', { name: 'orders.retry: Order ORDER-A' }));
    await waitFor(() => expect(retryOrderTransfer).toHaveBeenCalledWith('a'));
    const pendingRetry = screen.getByRole('button', { name: 'orders.retry: Order ORDER-A' });
    await waitFor(() => expect(pendingRetry).toBeDisabled());
    await user.click(pendingRetry);
    expect(retryOrderTransfer).toHaveBeenCalledOnce();
    if (outcome === 'rejected')
      response.reject(
        new AxiosError('Denied', undefined, undefined, undefined, {
          status: 400,
          data: {
            messageKey: 'fulfillment.error.orderRetry.invalidStatus',
            message: 'Cannot transfer this order',
          },
        } as never),
      );
    else response.resolve({ result: outcome === 'true' });
    const description = await screen.findByText(
      outcome === 'rejected'
        ? 'Cannot transfer this order'
        : outcome === 'true'
          ? 'orders.retry-success-description'
          : 'error.description',
    );
    await waitFor(() => expect(description).toBeVisible());
    expect(description.closest('[data-sonner-toast]')).toHaveTextContent(
      outcome === 'true' ? 'orders.retry-success-title' : 'orders.retry-error-title',
    );
    await waitFor(() => {
      expect(client.getQueryState(orders)?.isInvalidated).toBe(outcome === 'true');
      expect(client.getQueryState(home)?.isInvalidated).toBe(outcome === 'true');
    });
  },
);

it.each([false, true])(
  'keeps Print before Download with named actions (cards: %s)',
  async (cards) => {
    renderPage(
      <I18nextProvider i18n={i18n}>
        <InCardContext value={cards}>
          <OrderRowButtons
            order={orderSummary('b')}
            search={{}}
            access={{ canEdit: false, canReport: true, retrySupplierIds: [] }}
            disabled={false}
          />
        </InCardContext>
      </I18nextProvider>,
    );
    expect(
      await screen.findByRole('button', { name: 'orders.print: Order ORDER-B' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'orders.download: Order ORDER-B' })).toBeVisible();
    expect(
      within(screen.getByRole('group', { name: 'card-actions.actions-for' }))
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['orders.print: Order ORDER-B', 'orders.download: Order ORDER-B']);
  },
);
