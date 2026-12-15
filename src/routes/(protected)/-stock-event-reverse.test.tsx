import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  type AnyRouter,
  createBrowserHistory,
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import {
  act,
  cleanup,
  type RenderOptions,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchPermissionStrings } from '@/features/auth/api/api';
import { ForbiddenError } from '@/features/auth/lib/access';
import { useLoginData } from '@/features/auth/store/login-data';
import { fetchReasons } from '@/features/reference-data/api/api';
import {
  cancelStockEvent,
  fetchAllStockEventLines,
  fetchEventStockOnHand,
  fetchStockEvent,
} from '@/features/stock-events/api/api';
import type { StockEventLine, StockEventSummary } from '@/features/stock-events/lib/types';
import { whenLeaveAllowed } from '@/hooks/use-leave-guard';
import { queryKeys } from '@/lib/key-factory';
import { Route } from '@/routes/(protected)/_protected.stock-management.transaction-history_.$eventId_.reverse';
import { expectRouteWarning } from '@/test-utils/expect-route-warning';
import { httpError, networkError } from '@/test-utils/http-error';

vi.mock('@/features/auth/api/api', () => ({ fetchPermissionStrings: vi.fn() }));
vi.mock('@/features/stock-events/api/api', () => ({
  fetchStockEvent: vi.fn(),
  fetchAllStockEventLines: vi.fn(),
  fetchEventStockOnHand: vi.fn(),
  cancelStockEvent: vi.fn(),
}));
vi.mock('@/lib/locale-settings-api', () => ({
  fetchCurrencySettings: vi.fn(async () => ({ timeZoneId: 'UTC' })),
}));

vi.mock('@/features/reference-data/api/api', () => ({
  fetchReasons: vi.fn(),
  storedTimeZone: vi.fn(() => null),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/app-shell/nav-access', () => ({ useCanOpen: () => () => true }));
const REVERSE_MATCH_ID =
  '/(protected)/_protected/stock-management/transaction-history/$eventId/reverse/stock-management/transaction-history/event1/reverse';

const event: StockEventSummary = {
  id: 'event1',
  facilityId: 'facility',
  programId: 'program',
  documentNumber: 'DOC-1',
  type: 'ISSUE',
  processedDate: '2026-10-08T14:35:00Z',
  username: 'recorder',
  signature: 'Signed',
  reversible: false,
};
const line: StockEventLine = {
  stockEventLineItemId: 'line1',
  orderable: { id: 'o1', productCode: 'C1', fullProductName: 'Vaccine', netContent: 5 },
  lot: { id: 'lot1', lotCode: 'LOT-A', expirationDate: null },
  destination: { name: 'Clinic' },
  occurredDate: '2026-10-01',
  quantity: 20,
  stockOnHand: 40,
};
const reason = {
  id: 'cancel',
  name: 'Cancelled issue',
  tags: ['cancelMovement'],
  reasonCategory: 'ADJUSTMENT' as const,
  reasonType: 'CREDIT' as const,
  isFreeTextAllowed: true,
};
function renderRoute(
  extra = '',
  browserHistory = false,
  renderOptions: Pick<RenderOptions, 'onCaughtError'> = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const root = createRootRouteWithContext<{ queryClient: QueryClient }>()();
  const group = createRoute({ getParentRoute: () => root, id: '(protected)' });
  const layout = createRoute({ getParentRoute: () => group, id: '_protected' });
  const page = createRoute({
    ...Route.options,
    getParentRoute: () => layout,
    path: 'stock-management/transaction-history/$eventId/reverse',
  } as never);
  const detail = createRoute({
    getParentRoute: () => layout,
    path: 'stock-management/transaction-history/$eventId',
    component: () => <p>Detail destination</p>,
  });
  const router = createRouter({
    routeTree: root.addChildren([
      group.addChildren([layout.addChildren([page, detail] as never)] as never),
    ] as never),
    context: { queryClient },
    history: browserHistory
      ? createBrowserHistory()
      : createMemoryHistory({
          initialEntries: [`/stock-management/transaction-history/event1/reverse${extra}`],
        }),
  } as never) as AnyRouter;
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
    renderOptions,
  );
  return { router, queryClient };
}
async function tick() {
  await screen.findByText('stock-event-reverse.title');
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'stock-events.submit' })).toBeEnabled(),
  );
  await userEvent.click((await screen.findAllByRole('checkbox'))[0]);
}
async function choose() {
  await userEvent.click(screen.getByRole('combobox', { name: 'stock-events.field-of' }));
  await userEvent.click(await screen.findByRole('option', { name: 'Cancelled issue' }));
}
async function signing() {
  await tick();
  await choose();
  await userEvent.click(screen.getByRole('button', { name: 'stock-events.submit' }));
  const confirm = await screen.findByRole('dialog', { name: 'stock-event-reverse.confirm-title' });
  await userEvent.click(within(confirm).getByRole('button', { name: 'stock-events.confirm' }));
  return screen.findByRole('dialog', { name: 'stock-events.signature-title' });
}
beforeEach(() => {
  vi.clearAllMocks();
  useLoginData.setState({ referenceDataUserId: 'user1', username: 'user1' });
  vi.mocked(fetchPermissionStrings).mockResolvedValue(['STOCK_EVENTS_CANCEL|elsewhere|other']);
  vi.mocked(fetchStockEvent).mockResolvedValue(event);
  vi.mocked(fetchAllStockEventLines).mockImplementation(async (id) =>
    id === 'new-event'
      ? [{ ...line, reason, reasonFreeText: 'Saved comment', stockOnHand: 80 }]
      : [line],
  );
  vi.mocked(fetchReasons).mockResolvedValue([reason]);
  vi.mocked(fetchEventStockOnHand).mockResolvedValue({ 'o1/lot1': 60 });
  vi.mocked(cancelStockEvent).mockResolvedValue('new-event');
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 2000, 800),
  );
});
afterEach(() => {
  cleanup();
  useLoginData.setState({ referenceDataUserId: null });
  localStorage.clear();
  vi.restoreAllMocks();
});
describe('reverse transaction', () => {
  it('keeps the heading and toolbar visible while the lines load', async () => {
    vi.mocked(fetchAllStockEventLines).mockReturnValue(new Promise(() => {}));
    renderRoute();
    await screen.findByText('DOC-1');
    expect(screen.getByRole('button', { name: 'View' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'stock-events.submit' })).toBeDisabled();
  });
  it('requires the cancel right before rendering the editor', async () => {
    const assertRouteWarning = expectRouteWarning(REVERSE_MATCH_ID);
    const onCaughtError = vi.fn((caught: unknown) => {
      expect(caught).toBeInstanceOf(ForbiddenError);
      expect(caught).toHaveProperty('message', 'Missing right STOCK_EVENTS_CANCEL');
    });
    vi.mocked(fetchPermissionStrings).mockResolvedValue([]);
    renderRoute('', false, { onCaughtError });
    await screen.findByRole('heading', { name: 'no-access.title' });
    expect(fetchAllStockEventLines).not.toHaveBeenCalled();
    expect(fetchReasons).not.toHaveBeenCalled();
    expect(onCaughtError).toHaveBeenCalled();
    assertRouteWarning();
  });
  it('renders one breadcrumb trail when the event request is forbidden', async () => {
    const assertRouteWarning = expectRouteWarning(REVERSE_MATCH_ID);
    const failure = httpError(403);
    const onCaughtError = vi.fn((caught: unknown) => expect(caught).toBe(failure));
    vi.mocked(fetchStockEvent).mockRejectedValue(failure);
    renderRoute('', false, { onCaughtError });
    await screen.findByRole('heading', { name: 'no-access.title' });
    expect(screen.getAllByRole('navigation', { name: 'breadcrumbs.label' })).toHaveLength(1);
    expect(onCaughtError).toHaveBeenCalled();
    assertRouteWarning();
  });
  it('opens a non-reversible event with a right anywhere and omits signature', async () => {
    renderRoute();
    await screen.findByRole('heading', { name: 'stock-event-reverse.title' });
    await screen.findByText('Vaccine');
    expect(screen.queryByText('Signed')).not.toBeInTheDocument();
    expect(screen.queryByText('stock-event.signature')).not.toBeInTheDocument();
    expect(screen.getAllByRole('columnheader')).toHaveLength(14);
    const cells = within(screen.getAllByRole('row')[1]).getAllByRole('cell');
    expect(cells[5]?.textContent).toBe('');
    expect(cells[7]?.textContent).toBe('');
  });
  it('ticks with an empty reason and unticks without keeping a draft', async () => {
    renderRoute();
    await tick();
    expect(screen.getByRole('combobox', { name: 'stock-events.field-of' })).toHaveTextContent(
      'stock-event-reverse.select-option',
    );
    expect(screen.getByText('80')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('checkbox')[0]);
    expect(
      screen.queryByRole('combobox', { name: 'stock-events.field-of' }),
    ).not.toBeInTheDocument();
    await tick();
    expect(screen.getByRole('combobox', { name: 'stock-events.field-of' })).toHaveTextContent(
      'stock-event-reverse.select-option',
    );
  });
  it('reports an empty selection', async () => {
    renderRoute();
    await screen.findByText('Vaccine');
    await userEvent.click(screen.getByRole('button', { name: 'stock-events.submit' }));
    await screen.findByText('stock-event-reverse.none-selected');
    expect(cancelStockEvent).not.toHaveBeenCalled();
  });
  it('sets both marks with the reason message first and keeps the stock mark after choosing', async () => {
    vi.mocked(fetchAllStockEventLines).mockResolvedValue([
      { ...line, destination: undefined, source: { name: 'Warehouse' } },
    ]);
    vi.mocked(fetchReasons).mockResolvedValue([{ ...reason, reasonType: 'DEBIT' }]);
    vi.mocked(fetchEventStockOnHand).mockResolvedValue({ 'o1/lot1': 0 });
    renderRoute();
    await tick();
    await userEvent.click(screen.getByRole('button', { name: 'stock-events.submit' }));
    await screen.findByRole('alertdialog');
    await userEvent.click(screen.getByRole('button', { name: 'stock-event-reverse.close' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.getByRole('combobox', { name: 'stock-events.field-of' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByText('stock-event-reverse.negative-stock')).toBeInTheDocument();
    await choose();
    expect(screen.queryByText('stock-events.required')).not.toBeInTheDocument();
    expect(screen.getByText('stock-event-reverse.negative-stock')).toBeInTheDocument();
  });
  it('opens and focuses an invalid row on another page and flags that page', async () => {
    vi.mocked(fetchAllStockEventLines).mockResolvedValue(
      Array.from({ length: 11 }, (_, i) => ({
        ...line,
        stockEventLineItemId: `line${i}`,
        orderable: { ...line.orderable, fullProductName: `Product ${i}` },
      })),
    );
    const { router } = renderRoute('?reversePage=2');
    await tick();
    await act(() => router.navigate({ search: (() => ({})) as never }));
    await screen.findByText('Product 0');
    await userEvent.click(screen.getByRole('button', { name: 'stock-events.submit' }));
    await screen.findByRole('alertdialog');
    await userEvent.click(screen.getByRole('button', { name: 'stock-event-reverse.close' }));
    await screen.findByText('Product 10');
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'stock-events.field-of' })).toHaveFocus(),
    );
    expect(router.state.location.search.reversePage).toBe(2);
    expect(screen.getByRole('button', { name: /2.*invalid/i })).toBeInTheDocument();
  });
  it('keeps ticks when confirmation or signature is cancelled', async () => {
    renderRoute();
    await tick();
    await choose();
    await userEvent.click(screen.getByRole('button', { name: 'stock-events.submit' }));
    let dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'stock-events.submit' }));
    dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.confirm' }));
    dialog = await screen.findByRole('dialog', { name: 'stock-events.signature-title' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
  });
  it('submits, reads the saved summary, invalidates and returns with search', async () => {
    const { router, queryClient } = renderRoute(
      '?page=3&detailPage=2&detailSize=20&documentNumber=DOC',
    );
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const dialog = await signing();
    await userEvent.type(within(dialog).getByRole('textbox'), 'Signer');
    await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.confirm' }));
    const summary = await screen.findByRole('dialog', {
      name: 'stock-event-reverse.summary-title',
    });
    expect(within(summary).getByText('Cancelled issue: Saved comment')).toBeInTheDocument();
    expect(within(summary).getByRole('cell', { name: 'Vaccine (C1)' })).toBeInTheDocument();
    expect(within(summary).getByRole('cell', { name: '80' })).toBeInTheDocument();
    expect(cancelStockEvent).toHaveBeenCalledWith('event1', {
      signature: 'Signer',
      lineItems: [{ stockEventLineItemId: 'line1', reasonId: 'cancel' }],
    });
    for (const queryKey of [
      queryKeys.stockEvents.all,
      queryKeys.stockCards.all,
      queryKeys.stockCardSummaries.all,
    ])
      expect(invalidate).toHaveBeenCalledWith({ queryKey });
    await userEvent.click(
      within(summary).getByRole('button', { name: 'stock-event-reverse.close' }),
    );
    await screen.findByText('Detail destination');
    expect(router.state.location.search).toMatchObject({
      page: 3,
      detailPage: 2,
      detailSize: 20,
      documentNumber: 'DOC',
    });
    expect(toast.success).toHaveBeenCalledWith('stock-event-reverse.done-title', {
      description: 'stock-event-reverse.done-description',
    });
  });
  it('shows the failed summary read after saving', async () => {
    vi.mocked(fetchAllStockEventLines).mockImplementation(async (id) => {
      if (id === 'new-event') throw networkError();
      return [line];
    });
    renderRoute();
    const dialog = await signing();
    await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.confirm' }));
    await screen.findByText('stock-event-reverse.summary-unavailable');
  });
  it.each([
    httpError(500, { messageKey: 'stockmanagement.error.test', message: 'Server refuses' }),
    networkError(),
  ])('shows a plain failure and keeps ticks for retry', async (error) => {
    vi.mocked(cancelStockEvent).mockRejectedValue(error);
    renderRoute();
    const dialog = await signing();
    await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.confirm' }));
    await screen.findByText(error.response ? 'Server refuses' : 'error.check-connection');
    await userEvent.click(screen.getByRole('button', { name: 'stock-event-reverse.close' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'stock-events.submit' })).toBeEnabled();
  });
  it('puts line errors on the Reverse cell and clears them on reason change', async () => {
    vi.mocked(cancelStockEvent).mockRejectedValue(
      httpError(400, {
        lineErrors: [{ stockEventLineItemId: 'line1', message: 'Already reversed' }],
      }),
    );
    renderRoute();
    const dialog = await signing();
    await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.confirm' }));
    await screen.findByText('stock-event-reverse.line-errors');
    await userEvent.click(screen.getByRole('button', { name: 'stock-event-reverse.close' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(within(screen.getAllByRole('row')[1]).getAllByRole('cell')[0]).toHaveTextContent(
      'Already reversed',
    );
    await choose();
    expect(screen.queryByText('Already reversed')).not.toBeInTheDocument();
  });
  it('ignores a user change during the summary read', async () => {
    const assertRouteWarning = expectRouteWarning(REVERSE_MATCH_ID);
    const onCaughtError = vi.fn((caught: unknown) => {
      expect(caught).toBeInstanceOf(ForbiddenError);
      expect(caught).toHaveProperty('message', 'Missing right STOCK_EVENTS_CANCEL');
    });
    let release = () => {};
    vi.mocked(fetchAllStockEventLines).mockImplementation((id) =>
      id === 'new-event'
        ? new Promise((resolve) => {
            release = () => resolve([line]);
          })
        : Promise.resolve([line]),
    );
    const { router } = renderRoute('', false, { onCaughtError });
    const dialog = await signing();
    await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.confirm' }));
    await waitFor(() => expect(fetchAllStockEventLines).toHaveBeenCalledWith('new-event'));
    vi.mocked(fetchPermissionStrings).mockResolvedValue([]);
    act(() => useLoginData.setState({ referenceDataUserId: 'other' }));
    await act(async () => release());
    expect(toast.success).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toContain('/reverse');
    expect(onCaughtError).toHaveBeenCalled();
    assertRouteWarning();
  });
  it('Cancel preserves detail search and asks before discarding ticks', async () => {
    const { router } = renderRoute('?page=4&detailPage=2');
    await tick();
    await userEvent.click(screen.getByRole('button', { name: 'stock-events.cancel' }));
    await screen.findByRole('alertdialog', { name: 'discard-changes.title' });
    expect(router.state.location.pathname).toContain('/reverse');
    await userEvent.click(screen.getByRole('button', { name: 'discard-changes.discard' }));
    await screen.findByText('Detail destination');
    expect(router.state.location.search).toMatchObject({ page: 4, detailPage: 2 });
    expect(cancelStockEvent).not.toHaveBeenCalled();
  });
  it('renders Reversed as plain text and disables its checkbox', async () => {
    vi.mocked(fetchAllStockEventLines).mockResolvedValue([
      { ...line, cancellationEventId: 'reversal', cancellationEventDocumentNumber: 'REV-1' },
    ]);
    renderRoute();
    await screen.findByText('REV-1');
    expect(screen.queryByRole('link', { name: 'REV-1' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')[0]).toHaveAttribute('aria-disabled', 'true');
  });
  it('falls back to the line balance when current stock fails', async () => {
    vi.mocked(fetchEventStockOnHand).mockRejectedValue(networkError());
    renderRoute();
    await tick();
    expect(screen.getByText('60')).toBeInTheDocument();
  });
  it('disables Submit with no lines', async () => {
    vi.mocked(fetchAllStockEventLines).mockResolvedValue([]);
    renderRoute();
    await screen.findByText('stock-event-reverse.no-lines');
    expect(screen.getByRole('button', { name: 'stock-events.submit' })).toBeDisabled();
  });
});

it('prefetches lines and reasons while the event is still loading', async () => {
  vi.mocked(fetchStockEvent).mockReturnValue(new Promise(() => {}));
  renderRoute();
  await waitFor(() => expect(fetchAllStockEventLines).toHaveBeenCalledWith('event1'));
  expect(fetchReasons).toHaveBeenCalled();
});
it('keeps Reversed and Lot Code visible at phone content width', async () => {
  vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockReturnValue(
    new DOMRect(0, 0, 350, 800),
  );
  vi.mocked(fetchAllStockEventLines).mockResolvedValue([
    { ...line, cancellationEventId: 'cancelled', cancellationEventDocumentNumber: 'REV-1' },
  ]);
  renderRoute();
  await screen.findByText('Vaccine (C1)');
  expect(screen.getByText('REV-1')).toBeInTheDocument();
  expect(screen.getByText('LOT-A')).toBeInTheDocument();
});

it('holds navigation and sign out during cancel POST and still delivers the summary', async () => {
  let resolveCancel!: (id: string) => void;
  vi.mocked(cancelStockEvent).mockReturnValue(
    new Promise((resolve) => {
      resolveCancel = resolve;
    }),
  );
  const { router } = renderRoute();
  const dialog = await signing();
  await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.confirm' }));
  await waitFor(() => expect(cancelStockEvent).toHaveBeenCalledOnce());
  act(
    () =>
      void router.navigate({
        to: '/stock-management/transaction-history/$eventId',
        params: { eventId: 'event1' },
      }),
  );
  const signOut = vi.fn();
  act(() => whenLeaveAllowed(signOut, 'sign-out'));
  expect(
    screen.queryByRole('alertdialog', { name: 'discard-changes.title' }),
  ).not.toBeInTheDocument();
  expect(router.state.location.pathname).toContain('/reverse');
  expect(signOut).not.toHaveBeenCalled();
  await act(async () => resolveCancel('new-event'));
  const summary = await screen.findByRole('dialog', { name: 'stock-event-reverse.summary-title' });
  expect(within(summary).getByText('Cancelled issue: Saved comment')).toBeInTheDocument();
  await userEvent.click(within(summary).getByRole('button', { name: 'stock-event-reverse.close' }));
  expect(toast.success).toHaveBeenCalledOnce();
  expect(signOut).toHaveBeenCalledOnce();
});
it('opens the first server-error page and focuses its Reverse checkbox', async () => {
  vi.mocked(fetchAllStockEventLines).mockResolvedValue(
    Array.from({ length: 11 }, (_, i) => ({
      ...line,
      stockEventLineItemId: `line${i}`,
      orderable: { ...line.orderable, fullProductName: `Product ${i}` },
    })),
  );
  vi.mocked(cancelStockEvent).mockRejectedValue(
    httpError(400, {
      lineErrors: [{ stockEventLineItemId: 'line10', message: 'Server line error' }],
    }),
  );
  const { router } = renderRoute('?reversePage=2');
  await tick();
  await choose();
  await act(() => router.navigate({ search: (() => ({})) as never }));
  await screen.findByText('Product 0');
  await userEvent.click(screen.getByRole('button', { name: 'stock-events.submit' }));
  await userEvent.click(screen.getByRole('button', { name: 'stock-events.confirm' }));
  await userEvent.click(screen.getByRole('button', { name: 'stock-events.confirm' }));
  await screen.findByRole('alertdialog');
  await userEvent.click(screen.getByRole('button', { name: 'stock-event-reverse.close' }));
  const error = await screen.findByText('Server line error');
  const checkbox = screen.getAllByRole('checkbox')[0];
  expect(
    document.getElementById(checkbox.getAttribute('aria-describedby') ?? ''),
  ).toHaveTextContent('Server line error');
  expect(error).toBeVisible();
  expect(router.state.location.search.reversePage).toBe(2);
  await waitFor(() => expect(screen.getAllByRole('checkbox')[0]).toHaveFocus());
});

it('cancels Back during the POST and never asks to discard on summary close', async () => {
  const reversePath = '/stock-management/transaction-history/event1/reverse';
  window.history.replaceState(
    { __TSR_index: 0, __TSR_key: 'detail' },
    '',
    '/stock-management/transaction-history/event1',
  );
  window.history.pushState({ __TSR_index: 1, __TSR_key: 'reverse' }, '', reversePath);
  let resolveCancel!: (id: string) => void;
  vi.mocked(cancelStockEvent).mockReturnValue(
    new Promise((resolve) => {
      resolveCancel = resolve;
    }),
  );
  const { router } = renderRoute('', true);
  const seenDiscard = vi.fn();
  const observer = new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes) {
        if (
          node instanceof Element &&
          (node.matches('[role="alertdialog"]') || node.querySelector('[role="alertdialog"]'))
        )
          seenDiscard();
      }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  try {
    const dialog = await signing();
    await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.confirm' }));
    await waitFor(() => expect(cancelStockEvent).toHaveBeenCalledOnce());
    act(() => router.history.back());
    await waitFor(() => expect(window.location.pathname).toBe(reversePath));
    expect(router.state.location.pathname).toBe(reversePath);
    await act(async () => resolveCancel('new-event'));
    const summary = await screen.findByRole('dialog', {
      name: 'stock-event-reverse.summary-title',
    });
    await userEvent.click(
      within(summary).getByRole('button', { name: 'stock-event-reverse.close' }),
    );
    await screen.findByText('Detail destination');
    expect(seenDiscard).not.toHaveBeenCalled();
  } finally {
    observer.disconnect();
    router.history.destroy();
    window.history.replaceState(null, '', '/');
  }
});
it('asks again on Cancel after a navigation attempt during a POST that returns 400', async () => {
  let rejectCancel!: (error: unknown) => void;
  vi.mocked(cancelStockEvent).mockReturnValue(
    new Promise((_, reject) => {
      rejectCancel = reject;
    }),
  );
  const { router } = renderRoute();
  const dialog = await signing();
  await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.confirm' }));
  act(
    () =>
      void router.navigate({
        to: '/stock-management/transaction-history/$eventId',
        params: { eventId: 'event1' },
      }),
  );
  await act(async () =>
    rejectCancel(httpError(400, { messageKey: 'stockmanagement.error.test', message: 'Refused' })),
  );
  expect(await screen.findByRole('alertdialog')).toHaveTextContent('Refused');
  await userEvent.click(screen.getByRole('button', { name: 'stock-event-reverse.close' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  await userEvent.click(screen.getByRole('button', { name: 'stock-events.cancel' }));
  await screen.findByRole('alertdialog', { name: 'discard-changes.title' });
});

it('does not prompt before reload while the saved summary is open', async () => {
  window.history.replaceState(null, '', '/stock-management/transaction-history/event1/reverse');
  const { router } = renderRoute('', true);
  try {
    const dialog = await signing();
    await userEvent.click(within(dialog).getByRole('button', { name: 'stock-events.confirm' }));
    await screen.findByRole('dialog', { name: 'stock-event-reverse.summary-title' });
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
  } finally {
    router.history.destroy();
    window.history.replaceState(null, '', '/');
  }
});
