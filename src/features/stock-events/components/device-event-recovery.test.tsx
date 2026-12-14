import { onlineManager, QueryClient } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { toast } from 'sonner';
import { beforeEach, expect, it, vi } from 'vitest';
import { InCardContext } from '@/components/display/card-actions';
import { useLoginData } from '@/features/auth/store/login-data';
import { deploymentTimeZoneOptions } from '@/features/reference-data/api/queries';
import { DeviceEventActions } from '@/features/stock-events/components/device-event-actions';
import { DeviceEventRecovery } from '@/features/stock-events/components/device-event-recovery';
import { OfflineEventsPage } from '@/features/stock-events/components/offline-events';
import { useOfflineEvents } from '@/features/stock-events/hooks/use-offline-events';
import { wakeStockEventSync } from '@/features/stock-events/lib/device-event-status';
import { announceDeviceSave } from '@/features/stock-events/lib/device-save-announcement';
import { newEventLine } from '@/features/stock-events/lib/event-form';
import type { ConfiguredEventKind } from '@/features/stock-events/lib/event-kinds';
import {
  createStockEventContext,
  saveStockEventDraft,
} from '@/features/stock-events/lib/stock-event-local';
import { enqueueStockEvent } from '@/features/stock-events/lib/stock-event-queue';
import {
  type DeviceEvent,
  recoverSending,
  syncStockEvents,
} from '@/features/stock-events/lib/stock-event-sync';
import { countUnsyncedDeviceWork } from '@/features/stock-events/lib/unsynced-device-work';
import { client } from '@/integrations/axios';
import { getLocalDb, LOCAL_TABLES } from '@/integrations/local-db';
import { parsePermissions } from '@/lib/permissions';
import { renderPage } from '@/test-utils/render-page';

vi.mock('@/features/stock-events/lib/device-save-announcement', async (original) => ({
  ...(await original<typeof import('@/features/stock-events/lib/device-save-announcement')>()),
  announceDeviceSave: vi.fn(),
}));
const navigation = vi.hoisted(() => vi.fn());
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<typeof import('@tanstack/react-router')>()),
  useNavigate: () => navigation,
}));
vi.mock('@/components/app-shell/nav-access', () => ({ useCanOpen: () => () => true }));
const layout = vi.hoisted(() => ({ cards: false }));
vi.mock('@/hooks/use-card-view', async (original) => ({
  ...(await original<typeof import('@/hooks/use-card-view')>()),
  useDialogCardLayout: () => ({ measure: () => {}, width: undefined, cards: layout.cards }),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/features/stock-events/lib/device-event-status', () => ({
  wakeStockEventSync: vi.fn(),
  announceQueuedEvents: vi.fn(),
}));
const line = newEventLine(
  {
    orderable: { id: 'p', productCode: 'P', fullProductName: 'Product' },
    lot: null,
    stockOnHand: 20,
  },
  undefined,
  '2026-10-14',
  { kind: 'adjustment', productHasLots: false },
);
beforeEach(async () => {
  layout.cards = false;
  useLoginData
    .getState()
    .setLoginData({ referenceDataUserId: 'recovery', username: 'Ada', accessToken: 'token' });
  for (const table of [
    LOCAL_TABLES.stockEventDrafts,
    LOCAL_TABLES.stockEventQueue,
    LOCAL_TABLES.stockEventReceipts,
    LOCAL_TABLES.stockEventSyncErrors,
  ])
    await getLocalDb().table(table).clear();
});
async function open(
  canSend = true,
  status: 'queued' | 'uncertain' | 'refused' | 'accepted' = 'uncertain',
  kind: ConfiguredEventKind = 'adjustment',
  renderDialog = true,
) {
  const context = createStockEventContext({
    kind,
    facilityId: 'home',
    programId: 'one',
  });
  const draft = await saveStockEventDraft(context, undefined, [line]);
  if (!draft) throw new Error('Missing draft');
  const event = await enqueueStockEvent(
    context,
    draft,
    { facilityId: 'home', programId: 'one', lineItems: [] },
    {
      facility: { id: 'home', code: 'H', name: 'Home' },
      program: { id: 'one', code: 'one', name: 'One' },
    },
  );
  let uncertain: DeviceEvent;
  if (status === 'queued') uncertain = event;
  else if (status === 'uncertain') {
    await getLocalDb()
      .table(LOCAL_TABLES.stockEventQueue)
      .update(event.sequence, { status: 'sending', attemptId: 'a' });
    await recoverSending(getLocalDb(), event.userId, () => {});
    uncertain = await getLocalDb().table(LOCAL_TABLES.stockEventQueue).get(event.sequence);
  } else {
    await syncStockEvents(getLocalDb(), event.userId, {
      check: () => {},
      canSend: () => true,
      permitted: () => true,
      send: async () =>
        status === 'refused'
          ? {
              status: 400,
              data: { messageKey: 'bad', message: 'Human refusal', internal: 'secret-debug-value' },
            }
          : {
              status: 201,
              data: { id: '11111111-1111-4111-8111-111111111111', documentNumber: 'DOC-42' },
            },
      retryReceipt: async () => {},
      accepted: () => {},
    });
    const error = await getLocalDb()
      .table(LOCAL_TABLES.stockEventSyncErrors)
      .get(event.localEventId);
    const receipt = await getLocalDb()
      .table(LOCAL_TABLES.stockEventReceipts)
      .get([event.draftId, event.revision]);
    uncertain = { ...event, status, error, receipt };
  }
  const onClose = vi.fn();
  if (!renderDialog) return { uncertain, onClose };
  vi.spyOn(client, 'get');
  vi.spyOn(client, 'post');
  renderPage(
    <DeviceEventRecovery
      event={uncertain}
      canView={status === 'accepted'}
      canSend={canSend}
      onClose={onClose}
    />,
    { queryClient: new QueryClient() },
  );
  await screen.findByRole('dialog');
  return { uncertain, onClose };
}
it('shows a past Unpack refusal without offering to copy it into an editor', async () => {
  await open(true, 'refused', 'unpack');

  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveTextContent('Human refusal');
  expect(dialog).not.toHaveTextContent('offline-events.copy');
  expect(
    within(dialog).getByRole('button', { name: 'offline-events.retry-refused' }),
  ).toBeEnabled();
});

it('keeps a lone extra action as a phone button instead of a More Actions menu', async () => {
  layout.cards = true;
  await open(true, 'queued');
  expect(
    screen.queryByRole('button', { name: 'offline-events.more-actions' }),
  ).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'offline-events.remove' }));
  expect(screen.getByRole('alertdialog')).toHaveTextContent('offline-events.remove-warning');
});
it('no-view recovery calls no history, cancel keeps uncertainty, only confirmed Send Again releases it', async () => {
  const { uncertain, onClose } = await open();
  expect(screen.getByText('offline-events.no-view')).toBeVisible();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'offline-events.send-again' }));
  const warning = screen.getByRole('alertdialog');
  expect(warning).toHaveTextContent('offline-events.duplicate-warning');
  await userEvent.click(within(warning).getByRole('button', { name: 'offline-events.cancel' }));
  expect(
    (await getLocalDb().table(LOCAL_TABLES.stockEventQueue).get(uncertain.sequence)).status,
  ).toBe('uncertain');
  expect(wakeStockEventSync).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'offline-events.send-again' }));
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'offline-events.send-again',
    }),
  );
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(
    (await getLocalDb().table(LOCAL_TABLES.stockEventQueue).get(uncertain.sequence)).status,
  ).toBe('queued');
  expect(client.get).not.toHaveBeenCalled();
  expect(client.post).not.toHaveBeenCalled();
});
it('It Was Recorded preserves uncertainty on cancel and records only after confirmation', async () => {
  const { uncertain, onClose } = await open();
  await userEvent.click(screen.getByRole('button', { name: 'offline-events.recorded' }));
  const warning = await screen.findByRole('alertdialog');
  expect(warning).toHaveTextContent('offline-events.recorded-warning');
  expect(await getLocalDb().table(LOCAL_TABLES.stockEventReceipts).count()).toBe(0);
  await userEvent.click(within(warning).getByRole('button', { name: 'offline-events.cancel' }));
  expect(
    (await getLocalDb().table(LOCAL_TABLES.stockEventQueue).get(uncertain.sequence)).status,
  ).toBe('uncertain');
  expect(onClose).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'offline-events.recorded' }));
  await userEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'offline-events.recorded',
    }),
  );
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(
    (
      await getLocalDb()
        .table(LOCAL_TABLES.stockEventReceipts)
        .get([uncertain.draftId, uncertain.revision])
    ).source,
  ).toBe('user');
  expect(await getLocalDb().table(LOCAL_TABLES.stockEventQueue).count()).toBe(0);
  expect(client.get).not.toHaveBeenCalled();
  expect(client.post).not.toHaveBeenCalled();
});

it('a stale recovery choice explains that the event changed without repeating it', async () => {
  const { uncertain, onClose } = await open();
  await getLocalDb()
    .table(LOCAL_TABLES.stockEventQueue)
    .update(uncertain.sequence, { attemptId: 'new-attempt' });
  await userEvent.click(screen.getByRole('button', { name: 'offline-events.recorded' }));
  await userEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'offline-events.recorded',
    }),
  );
  await waitFor(() =>
    expect(toast.warning).toHaveBeenCalledWith('offline-events.changed-title', {
      description: 'offline-events.changed-description',
    }),
  );
  expect(onClose).toHaveBeenCalledOnce();
  expect(await getLocalDb().table(LOCAL_TABLES.stockEventReceipts).count()).toBe(0);
  expect(
    (await getLocalDb().table(LOCAL_TABLES.stockEventQueue).get(uncertain.sequence)).attemptId,
  ).toBe('new-attempt');
});

it('closes a confirmation when another tab replaces the displayed attempt', async () => {
  const { uncertain, onClose } = await open(true, 'uncertain', 'adjustment', false);
  let replaceEvent: (event: DeviceEvent) => void = () => {};
  function Recovery() {
    const [event, setEvent] = useState(uncertain);
    replaceEvent = setEvent;
    return <DeviceEventRecovery event={event} canView={false} canSend onClose={onClose} />;
  }
  renderPage(<Recovery />, { queryClient: new QueryClient() });
  await userEvent.click(await screen.findByRole('button', { name: 'offline-events.recorded' }));
  await screen.findByRole('alertdialog');
  await getLocalDb()
    .table(LOCAL_TABLES.stockEventQueue)
    .update(uncertain.sequence, { attemptId: 'new-attempt' });
  act(() => replaceEvent({ ...uncertain, attemptId: 'new-attempt' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
});

it.each(['details', 'menu', 'cards'] as const)(
  'closes stale Dismiss in %s without dismissing a newer refusal',
  async (source) => {
    const { uncertain, onClose } = await open(true, 'refused', 'adjustment', false);
    if (!uncertain.error) throw new Error('Missing refusal');
    const refused = { ...uncertain, attemptId: uncertain.error.event.attemptId };
    const onRemoved = vi.fn();
    let replaceEvent: (event: DeviceEvent) => void = () => {};
    function Recovery() {
      const [event, setEvent] = useState<DeviceEvent>(refused);
      replaceEvent = setEvent;
      return source === 'details' ? (
        <DeviceEventRecovery event={event} canView={false} canSend onClose={onClose} />
      ) : (
        <InCardContext value={source === 'cards'}>
          <DeviceEventActions
            event={event}
            canSend
            label="View event"
            removeLabel="Dismiss event"
            onOpen={vi.fn()}
            onRemoved={onRemoved}
          />
        </InCardContext>
      );
    }
    renderPage(<Recovery />, { queryClient: new QueryClient() });
    if (source === 'menu')
      await userEvent.click(
        await screen.findByRole('button', { name: 'offline-events.actions-label' }),
      );
    await userEvent.click(
      await screen.findByRole(source === 'menu' ? 'menuitem' : 'button', {
        name: source === 'cards' ? 'Dismiss event' : 'offline-events.dismiss',
      }),
    );
    const confirm = within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'offline-events.dismiss',
    });
    const error = {
      ...uncertain.error,
      event: { ...uncertain.error.event, attemptId: 'new-attempt' },
    };
    await getLocalDb().table(LOCAL_TABLES.stockEventSyncErrors).put(error);
    act(() => replaceEvent({ ...refused, attemptId: 'new-attempt', error }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await userEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(
      (await getLocalDb().table(LOCAL_TABLES.stockEventSyncErrors).get(refused.localEventId))
        .dismissedAt,
    ).toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
    expect(onRemoved).not.toHaveBeenCalled();
    expect(announceDeviceSave).not.toHaveBeenCalled();
  },
);

it.each(['accepted', 'refused'] as const)(
  'closes queued row Remove when another tab syncs it as %s',
  async (status) => {
    const { uncertain: queued } = await open(true, 'queued', 'adjustment', false);
    const onRemoved = vi.fn();
    let replaceEvent: (event: DeviceEvent) => void = () => {};
    function Actions() {
      const [event, setEvent] = useState(queued);
      replaceEvent = setEvent;
      return (
        <DeviceEventActions
          event={event}
          canSend
          label="View event"
          removeLabel="Remove event"
          onOpen={vi.fn()}
          onRemoved={onRemoved}
        />
      );
    }
    renderPage(<Actions />, { queryClient: new QueryClient() });
    await userEvent.click(
      await screen.findByRole('button', { name: 'offline-events.actions-label' }),
    );
    await userEvent.click(await screen.findByRole('menuitem', { name: 'offline-events.remove' }));
    const confirm = within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'offline-events.remove',
    });
    await syncStockEvents(getLocalDb(), queued.userId, {
      check: () => {},
      canSend: () => true,
      permitted: () => true,
      send: async () =>
        status === 'accepted'
          ? { status: 201, data: { id: '11111111-1111-4111-8111-111111111111' } }
          : { status: 400, data: { messageKey: 'bad', message: 'Human refusal' } },
      retryReceipt: async () => {},
      accepted: () => {},
    });
    const error = await getLocalDb()
      .table(LOCAL_TABLES.stockEventSyncErrors)
      .get(queued.localEventId);
    const receipt = await getLocalDb()
      .table(LOCAL_TABLES.stockEventReceipts)
      .get([queued.draftId, queued.revision]);
    act(() => replaceEvent({ ...queued, status, error, receipt }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await userEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    if (status === 'accepted')
      expect(
        (
          await getLocalDb()
            .table(LOCAL_TABLES.stockEventReceipts)
            .get([queued.draftId, queued.revision])
        ).hiddenAt,
      ).toBeUndefined();
    else
      expect(
        (await getLocalDb().table(LOCAL_TABLES.stockEventSyncErrors).get(queued.localEventId))
          .dismissedAt,
      ).toBeUndefined();
    expect(onRemoved).not.toHaveBeenCalled();
    expect(announceDeviceSave).not.toHaveBeenCalled();
  },
);

it('keeps recorded recovery available after losing adjustment grants but blocks Send Again', async () => {
  const { onClose } = await open(false);
  expect(screen.getByRole('button', { name: 'offline-events.send-again' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(
    screen.getByRole('button', { name: 'offline-events.send-again' }),
  ).toHaveAccessibleDescription('offline-events.no-send');
  await userEvent.click(screen.getByRole('button', { name: 'offline-events.recorded' }));
  await userEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'offline-events.recorded',
    }),
  );
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(client.post).not.toHaveBeenCalled();
});

it('dismisses a refusal after confirmation and shows only a human message in details', async () => {
  const { uncertain, onClose } = await open(false, 'refused');
  expect(screen.getByRole('dialog')).toHaveTextContent('Human refusal');
  expect(screen.queryByText(/secret-debug-value/)).not.toBeInTheDocument();
  expect(screen.queryByText('offline-events.revision')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'offline-events.dismiss' }));
  const warning = screen.getByRole('alertdialog');
  expect(warning).toHaveTextContent('offline-events.dismiss-warning');
  await userEvent.click(within(warning).getByRole('button', { name: 'offline-events.dismiss' }));
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(
    (await getLocalDb().table(LOCAL_TABLES.stockEventSyncErrors).get(uncertain.localEventId))
      .dismissedAt,
  ).toBeDefined();
  expect(client.post).not.toHaveBeenCalled();
  expect(announceDeviceSave).toHaveBeenCalledWith('offline-events.refused-dismissed');
  const local = renderHook(() => useOfflineEvents());
  await waitFor(() => expect(local.result.current.events).toEqual([]));
  expect(await countUnsyncedDeviceWork()).toBe(0);
});
it('shows a synced server reference and links straight to its transaction history event', async () => {
  await open(true, 'accepted');
  expect(screen.getByRole('dialog')).toHaveTextContent('11111111-1111-4111-8111-111111111111');
  expect(screen.getByRole('dialog')).toHaveTextContent('DOC-42');
  expect(screen.getByText('offline-events.status-accepted')).toHaveAttribute(
    'data-variant',
    'success',
  );
  expect(screen.getByRole('link', { name: 'offline-events.history' })).toHaveAttribute(
    'href',
    '/stock-management/transaction-history/11111111-1111-4111-8111-111111111111',
  );
  const history = screen.getByRole('link', { name: 'offline-events.history' });
  const close = screen.getByRole('button', { name: 'offline-events.close' });
  const footer = history.closest('[data-slot=dialog-footer]');
  expect(footer?.lastElementChild).toBe(close);
  await waitFor(() => expect(close).toHaveFocus());
  try {
    act(() => onlineManager.setOnline(false));
    await userEvent.click(history);
    const connection = await screen.findByRole('alertdialog');
    expect(connection).toHaveTextContent('offline.navigation-unavailable');
    await userEvent.click(within(connection).getByRole('button', { name: 'dialog.close' }));
    await waitFor(() => expect(history).toHaveFocus());
    expect(navigation).not.toHaveBeenCalled();
    expect(client.get).not.toHaveBeenCalled();
  } finally {
    act(() => onlineManager.setOnline(true));
  }
});

it('opens the correction in the refused event kind editor', async () => {
  const { onClose } = await open(true, 'refused', 'issue');
  await userEvent.click(screen.getByRole('button', { name: 'offline-events.copy' }));
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'offline-events.copy' }),
  );
  await waitFor(() =>
    expect(navigation).toHaveBeenCalledWith({
      to: '/stock-management/issue/$programId',
      params: { programId: 'one' },
      replace: true,
    }),
  );
  expect(onClose).not.toHaveBeenCalled();
});

it.each([
  ['queued', 'card'],
  ['accepted', 'card'],
  ['accepted', 'details'],
] as const)(
  'removes %s work from %s after confirmation and focuses the empty list',
  async (status, source) => {
    await open(true, status, 'adjustment', false);
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    queryClient.setQueryData(deploymentTimeZoneOptions().queryKey, { zone: 'UTC', read: true });
    function Page() {
      const [event, setEvent] = useState<string>();
      return (
        <OfflineEventsPage
          search={{ event, tab: status === 'accepted' ? 'synced' : undefined }}
          onSearchChange={() => {}}
          onOpenEvent={setEvent}
          onCloseEvent={() => setEvent(undefined)}
          permissions={parsePermissions([])}
          permissionsUpdatedAt={1}
        />
      );
    }
    renderPage(<Page />, { queryClient });
    if (source === 'details') {
      await userEvent.click(
        await screen.findByRole('button', { name: 'offline-events.review-event-label' }),
      );
      await userEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: 'offline-events.remove',
        }),
      );
    } else
      await userEvent.click(
        await screen.findByRole('button', { name: 'offline-events.remove-event-label' }),
      );
    const confirm = await screen.findByRole('alertdialog');
    await userEvent.click(within(confirm).getByRole('button', { name: 'offline-events.remove' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(document.activeElement).toHaveTextContent(
        status === 'accepted' ? 'offline-events.no-synced-title' : 'offline-events.no-events-title',
      ),
    );
    expect(await getLocalDb().table(LOCAL_TABLES.stockEventQueue).count()).toBe(0);
    expect(announceDeviceSave).toHaveBeenCalledWith(
      status === 'accepted' ? 'offline-events.synced-removed' : 'offline-events.removed',
    );
    if (status === 'accepted') {
      const receipt = await getLocalDb()
        .table(LOCAL_TABLES.stockEventReceipts)
        .toCollection()
        .first();
      expect(receipt.hiddenAt).toBeDefined();
      expect(receipt.event).toBeUndefined();
    }
  },
);

it('explains why a refusal already copied for correction cannot be copied again', async () => {
  const { uncertain } = await open(false, 'refused', 'adjustment', false);
  if (!uncertain.error) throw new Error('Missing refusal');
  renderPage(
    <DeviceEventRecovery
      event={{ ...uncertain, error: { ...uncertain.error, resolvedAt: Date.now() } }}
      canView={false}
      canSend={false}
      onClose={vi.fn()}
    />,
    { queryClient: new QueryClient() },
  );
  const copy = await screen.findByRole('button', { name: 'offline-events.copy' });
  expect(copy).toHaveAttribute('aria-disabled', 'true');
  expect(copy).toHaveAccessibleDescription('offline-events.copy-resolved');
  await userEvent.click(copy);
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});

it('Retry requeues a refusal without confirmation, retains one visible event and announces it', async () => {
  const { uncertain: refused, onClose } = await open(true, 'refused');
  const events = renderHook(() => useOfflineEvents()).result;
  await waitFor(() => expect(events.current.events).toHaveLength(1));
  await userEvent.click(screen.getByRole('button', { name: 'offline-events.retry-refused' }));
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(
    (await getLocalDb().table(LOCAL_TABLES.stockEventQueue).get(refused.sequence)).postBody,
  ).toBe(refused.postBody);
  await waitFor(() =>
    expect(events.current.events?.map((event) => event.status)).toEqual(['queued']),
  );
  expect(announceDeviceSave).toHaveBeenCalledWith('offline-events.status-queued');
  expect(client.post).not.toHaveBeenCalled();
  await syncStockEvents(getLocalDb(), refused.userId, {
    check: () => {},
    canSend: () => true,
    permitted: () => true,
    send: async () => ({ status: 201, data: '11111111-1111-4111-8111-111111111111' }),
    retryReceipt: async () => {},
    accepted: () => {},
  });
  await waitFor(() =>
    expect(events.current.events?.map((event) => event.status)).toEqual(['accepted']),
  );
});
it('stale Retry leaves row focus alone and still closes the recovery dialog', async () => {
  const { uncertain: event } = await open(true, 'refused', 'adjustment', false);
  const onRemoved = vi.fn();
  const onClose = vi.fn();
  await getLocalDb()
    .table(LOCAL_TABLES.stockEventSyncErrors)
    .update(event.localEventId, { resolvedAt: Date.now() });
  renderPage(
    <DeviceEventActions
      event={event}
      canSend
      label="View event"
      removeLabel="Dismiss event"
      onOpen={vi.fn()}
      onRemoved={onRemoved}
    />,
    { queryClient: new QueryClient() },
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'offline-events.actions-label' }),
  );
  await userEvent.click(
    await screen.findByRole('menuitem', { name: 'offline-events.retry-refused' }),
  );
  await waitFor(() =>
    expect(toast.warning).toHaveBeenCalledWith('offline-events.changed-title', {
      description: 'offline-events.changed-description',
    }),
  );
  expect(onRemoved).not.toHaveBeenCalled();
  renderPage(
    <DeviceEventRecovery
      event={event}
      canView={false}
      canSend
      onClose={onClose}
      onRemoved={onRemoved}
    />,
    { queryClient: new QueryClient() },
  );
  await userEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'offline-events.retry-refused',
    }),
  );
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(onRemoved).not.toHaveBeenCalled();
  expect(announceDeviceSave).not.toHaveBeenCalled();
  expect(await getLocalDb().table(LOCAL_TABLES.stockEventQueue).count()).toBe(0);
});

it.each(['uncertain', 'accepted', 'queued'] as const)(
  'does not offer Retry for %s events',
  async (status) => {
    await open(true, status);
    expect(
      screen.queryByRole('button', { name: 'offline-events.retry-refused' }),
    ).not.toBeInTheDocument();
  },
);
it('keeps refused Retry disabled without sending rights and retains correction/dismissal', async () => {
  await open(false, 'refused');
  const retry = screen.getByRole('button', { name: 'offline-events.retry-refused' });
  expect(retry).toHaveAttribute('aria-disabled', 'true');
  expect(retry).toHaveAccessibleDescription('offline-events.no-send');
  await userEvent.click(retry);
  expect(await getLocalDb().table(LOCAL_TABLES.stockEventQueue).count()).toBe(0);
  expect(screen.getByRole('button', { name: 'offline-events.copy' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'offline-events.dismiss' })).toBeEnabled();
});

it.each(['menu', 'cards'] as const)(
  'offers explicit Retry first in refused %s actions',
  async (layout) => {
    const { uncertain: event } = await open(true, 'refused', 'adjustment', false);
    renderPage(
      <InCardContext value={layout === 'cards'}>
        <DeviceEventActions
          event={event}
          canSend
          label="View event"
          removeLabel="Dismiss event"
          onOpen={vi.fn()}
          onRemoved={vi.fn()}
        />
      </InCardContext>,
    );
    if (layout === 'menu')
      await userEvent.click(
        await screen.findByRole('button', { name: 'offline-events.actions-label' }),
      );
    const retry = await screen.findByRole(layout === 'menu' ? 'menuitem' : 'button', {
      name: 'offline-events.retry-refused',
    });
    if (layout === 'menu') expect(screen.getAllByRole('menuitem')[0]).toBe(retry);
    await userEvent.click(retry);
    await waitFor(async () =>
      expect(await getLocalDb().table(LOCAL_TABLES.stockEventQueue).count()).toBe(1),
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  },
);
