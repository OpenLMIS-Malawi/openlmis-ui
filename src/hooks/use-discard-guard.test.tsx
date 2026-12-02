import {
  type AnyRouter,
  createBrowserHistory,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useNavigate,
} from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInstance } from 'i18next';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import en from '@/../public/locales/en.json';
import { DiscardChangesDialog } from '@/components/display/discard-changes-dialog';
import { useLoginData } from '@/features/auth/store/login-data';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { whenLeaveAllowed } from '@/hooks/use-leave-guard';

let guard: ReturnType<typeof useDiscardGuard>;

let showDialog = false;
let leaving = false;
let saving = false;
let flushBeforeLeave: (() => Promise<boolean>) | undefined;

function Draft({ dirty }: { dirty: boolean }) {
  const [allowed, setAllowed] = useState(false);
  guard = useDiscardGuard(dirty, {
    allowLeave: () => allowed || leaving,
    pending: saving,
    flushBeforeLeave,
  });
  const { open, signingOut } = guard.dialog;
  return (
    <>
      {showDialog && <DiscardChangesDialog {...guard.dialog} description="Unsaved edits" />}
      <p>{open ? `asking${signingOut ? ' to sign out' : ''}` : 'editing'}</p>
      <button type="button" onClick={() => setAllowed(true)}>
        Allow leaving
      </button>
    </>
  );
}

async function renderAt(
  dirty: boolean,
  pending = false,
  flush?: () => Promise<boolean>,
  dialog = false,
) {
  showDialog = dialog;
  flushBeforeLeave = flush;
  leaving = false;
  saving = pending;
  const root = createRootRoute({ component: Outlet });
  const routes = ['/profile', '/profile/roles', '/login'].map((path) =>
    createRoute({
      getParentRoute: () => root,
      path,
      component: () => (path === '/profile' ? <Draft dirty={dirty} /> : <p>{path}</p>),
    }),
  );
  const router = createRouter({
    routeTree: root.addChildren(routes),
    history: createMemoryHistory({ initialEntries: ['/profile'] }),
  });
  const language = createInstance();
  await language.init({
    lng: 'en',
    keySeparator: false,
    nsSeparator: false,
    resources: { en: { translation: en } },
  });
  render(
    <I18nextProvider i18n={language}>
      <RouterProvider router={router} />
    </I18nextProvider>,
  );
  await screen.findByText('editing');
  return router;
}

describe('useDiscardGuard', () => {
  it('lets the page go when nothing changed', async () => {
    const router = await renderAt(false);
    await act(() => router.navigate({ to: '/profile/roles' }));
    expect(await screen.findByText('/profile/roles')).toBeInTheDocument();
  });

  it('asks before leaving for another page, and stays on Keep Editing', async () => {
    const router = await renderAt(true);
    act(() => void router.navigate({ to: '/profile/roles' }));
    expect(await screen.findByText('asking')).toBeInTheDocument();
    act(() => guard.dialog.onKeepEditing());
    expect(await screen.findByText('editing')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/profile');
  });

  it('leaves once the changes are discarded', async () => {
    const router = await renderAt(true);
    act(() => void router.navigate({ to: '/profile/roles' }));
    await screen.findByText('asking');
    act(() => guard.dialog.onDiscard());
    expect(await screen.findByText('/profile/roles')).toBeInTheDocument();
  });

  it('never blocks a change on the same page, such as opening a dialog', async () => {
    const router = await renderAt(true);
    await act(() => router.navigate({ to: '/profile', search: { dialog: 'password' } }));
    expect(screen.getByText('editing')).toBeInTheDocument();
  });

  it('never blocks the way to sign in', async () => {
    const router = await renderAt(true);
    await act(() => router.navigate({ to: '/login' }));
    expect(await screen.findByText('/login')).toBeInTheDocument();
  });

  it('holds a sign out until the changes are discarded', async () => {
    await renderAt(true);
    const signOut = vi.fn();
    act(() => whenLeaveAllowed(signOut, 'sign-out'));
    expect(await screen.findByText('asking to sign out')).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
    act(() => guard.dialog.onDiscard());
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('lets the page go without asking once it allows it, e.g. right after a save', async () => {
    const router = await renderAt(true);
    leaving = true;
    await act(() => router.navigate({ to: '/profile/roles' }));
    expect(await screen.findByText('/profile/roles')).toBeInTheDocument();
  });

  it('runs a waiting sign out on request, e.g. once a save has kept the changes', async () => {
    await renderAt(true);
    const signOut = vi.fn();
    act(() => whenLeaveAllowed(signOut, 'sign-out'));
    await screen.findByText('asking to sign out');
    let ran = false;
    act(() => {
      ran = guard.leaveIfAsked();
    });
    expect(ran).toBe(true);
    expect(signOut).toHaveBeenCalledOnce();
    expect(await screen.findByText('editing')).toBeInTheDocument();
    expect(guard.leaveIfAsked()).toBe(false);
  });

  it.each([
    [true, true],
    [false, false],
  ])(
    'asks the browser before a reload or a closed tab only with changes (%s)',
    async (dirty, asks) => {
      const root = createRootRoute({ component: () => <Draft dirty={dirty} /> });
      const router = createRouter({ routeTree: root, history: createBrowserHistory() });
      render(<RouterProvider router={router} />);
      await screen.findByText('editing');

      const unload = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(unload);

      expect(unload.defaultPrevented).toBe(asks);
      router.history.destroy();
    },
  );
});

it('blocks navigation while saving without offering a discard dialog', async () => {
  const router = await renderAt(true, true);
  act(() => void router.navigate({ to: '/profile/roles' }));
  await act(async () => {});
  expect(router.state.location.pathname).toBe('/profile');
  expect(guard.dialog.open).toBe(false);
  act(() => guard.dialog.onDiscard());
  expect(router.state.location.pathname).toBe('/profile');
});
it('blocks sign out while saving without allowing discard', async () => {
  await renderAt(true, true);
  const signOut = vi.fn();
  act(() => whenLeaveAllowed(signOut, 'sign-out'));
  expect(guard.dialog.open).toBe(false);
  act(() => guard.dialog.onDiscard());
  expect(signOut).not.toHaveBeenCalled();
});

it('hides an already blocked dialog once leaving is allowed', async () => {
  const user = userEvent.setup();
  const router = await renderAt(true);
  act(() => void router.navigate({ to: '/profile/roles' }));
  await screen.findByText('asking');
  await user.click(screen.getByRole('button', { name: 'Allow leaving' }));
  expect(guard.dialog.open).toBe(false);
});
it('does not ask before unload once leaving is allowed', async () => {
  leaving = false;
  saving = false;
  const root = createRootRoute({ component: () => <Draft dirty /> });
  const router = createRouter({ routeTree: root, history: createBrowserHistory() });
  render(<RouterProvider router={router} />);
  await screen.findByText('editing');
  leaving = true;
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(false);
  router.history.destroy();
});

it.each(['navigation', 'sign-out'])(
  'flushes device edits before %s and proceeds without discarding',
  async (destination) => {
    let finish!: (saved: boolean) => void;
    const flush = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          finish = resolve;
        }),
    );
    const router = await renderAt(true, false, flush);
    const signOut = vi.fn();
    act(() => {
      if (destination === 'navigation') void router.navigate({ to: '/profile/roles' });
      else whenLeaveAllowed(signOut, 'sign-out');
    });
    await waitFor(() => expect(flush).toHaveBeenCalledOnce());
    expect(guard.dialog.open).toBe(false);
    expect(signOut).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/profile');
    await act(async () => finish(true));
    if (destination === 'navigation')
      expect(await screen.findByText('/profile/roles')).toBeInTheDocument();
    else expect(signOut).toHaveBeenCalledOnce();
  },
);
it('offers leaving after a failed device flush', async () => {
  await renderAt(true, false, async () => false);
  const signOut = vi.fn();
  act(() => whenLeaveAllowed(signOut, 'sign-out'));
  await screen.findByText('asking to sign out');
  expect(signOut).not.toHaveBeenCalled();
  act(() => guard.dialog.onDiscard());
  expect(signOut).toHaveBeenCalledOnce();
});

it.each(['leave', 'sign-out'] as const)('uses the discard label for %s intent', async (intent) => {
  await renderAt(true, false, undefined, true);
  const proceed = vi.fn();
  act(() => whenLeaveAllowed(proceed, intent));
  const label = intent === 'sign-out' ? 'Discard And Log Out' : 'Discard Changes';
  const discard = await screen.findByRole('button', { name: label });
  expect(guard.dialog.signingOut).toBe(intent === 'sign-out');
  expect(proceed).not.toHaveBeenCalled();
  await userEvent.click(discard);
  expect(proceed).toHaveBeenCalledOnce();
});

it('keeps comma and encoded-comma links on the same draft when switching tabs', async () => {
  showDialog = false;
  saving = false;
  leaving = false;
  flushBeforeLeave = undefined;
  const root = createRootRoute({ component: Outlet });
  const page = createRoute({
    getParentRoute: () => root,
    path: '/orders/$ids',
    component: () => <Draft dirty />,
  });
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/orders/a,b'] }),
  }) as AnyRouter;
  render(<RouterProvider router={router} />);
  await screen.findByText('editing');
  act(
    () =>
      void router.navigate({
        to: '/orders/$ids',
        params: { ids: 'a,b' },
        search: { tab: 'b' },
      } as never),
  );
  await waitFor(() => expect(router.state.location.searchStr).toBe('?tab=b'));
  expect(guard.dialog.open).toBe(false);
});

let asked = false;
let takenOnSave = false;

function SavingDraft({ changed, flush }: { changed: boolean; flush?: () => Promise<boolean> }) {
  const [dirty, setDirty] = useState(changed);
  const [saving, setSaving] = useState(true);
  const allowed = useRef(false);
  const navigate = useNavigate();
  guard = useDiscardGuard(dirty, {
    allowLeave: () => allowed.current,
    pending: saving,
    flushBeforeLeave: flush,
  });
  if (guard.dialog.open) asked = true;
  return (
    <>
      <p>{guard.dialog.open ? 'asking' : 'editing'}</p>
      <button type="button" onClick={() => [setSaving(false), setDirty(false)]}>
        Saved
      </button>
      <button
        type="button"
        onClick={() => {
          flushSync(() => [setSaving(false), setDirty(false)]);
          takenOnSave = guard.leaveIfAsked();
        }}
      >
        Saved and checked
      </button>
      <button type="button" onClick={() => setSaving(false)}>
        Save failed
      </button>
      <button type="button" onClick={() => setDirty(false)}>
        Changes cleared
      </button>
      <button
        type="button"
        onClick={() => {
          allowed.current = true;
          void navigate({ to: '/profile/list' } as never);
        }}
      >
        Back to list
      </button>
    </>
  );
}

async function renderSaving(
  history = createMemoryHistory({ initialEntries: ['/profile'] }),
  changed = true,
  flush?: () => Promise<boolean>,
) {
  asked = false;
  const root = createRootRoute({ component: Outlet });
  const routes = ['/', '/profile', '/profile/roles', '/profile/list'].map((path) =>
    createRoute({
      getParentRoute: () => root,
      path,
      component: () =>
        path === '/profile' ? <SavingDraft changed={changed} flush={flush} /> : <p>{path}</p>,
    }),
  );
  const router = createRouter({ routeTree: root.addChildren(routes), history });
  render(<RouterProvider router={router} />);
  await screen.findByText('editing');
  return { router, user: userEvent.setup() };
}

describe('leaving while saving', () => {
  it('opens a page clicked during the save once it is saved', async () => {
    const { router, user } = await renderSaving();
    act(() => void router.navigate({ to: '/profile/roles' }));
    await act(async () => {});
    expect(router.state.location.pathname).toBe('/profile');
    await user.click(screen.getByRole('button', { name: 'Saved' }));
    expect(await screen.findByText('/profile/roles')).toBeInTheDocument();
    expect(asked).toBe(false);
  });

  it('signs out once the save is done, without asking', async () => {
    const { user } = await renderSaving();
    const signOut = vi.fn();
    act(() => whenLeaveAllowed(signOut, 'sign-out'));
    await user.click(screen.getByRole('button', { name: 'Saved' }));
    await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
    expect(asked).toBe(false);
  });

  it('drops a page clicked during a failed save and asks before signing out', async () => {
    const { router, user } = await renderSaving();
    act(() => void router.navigate({ to: '/profile/roles' }));
    await act(async () => {});
    await user.click(screen.getByRole('button', { name: 'Save failed' }));
    await act(async () => {});
    expect(router.state.location.pathname).toBe('/profile');
    expect(asked).toBe(false);

    const signOut = vi.fn();
    act(() => whenLeaveAllowed(signOut, 'sign-out'));
    expect(await screen.findByText('asking')).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('signs out when the page leaves for its list before the save has settled', async () => {
    const { user } = await renderSaving();
    const signOut = vi.fn();
    act(() => whenLeaveAllowed(signOut, 'sign-out'));
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    expect(await screen.findByText('/profile/list')).toBeInTheDocument();
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('drops a held external exit when the identity changes before unmount', async () => {
    const { user } = await renderSaving();
    const leave = vi.fn();
    act(() => whenLeaveAllowed(leave, 'leave'));
    try {
      useLoginData.setState({ referenceDataUserId: 'new-user' });
      await user.click(screen.getByRole('button', { name: 'Back to list' }));
      await screen.findByText('/profile/list');
      expect(leave).not.toHaveBeenCalled();
    } finally {
      act(() => useLoginData.getState().clearLoginData());
    }
  });

  it('continues a blocked navigation when the changes clear while Discard is open', async () => {
    const { router, user } = await renderSaving();
    await user.click(screen.getByRole('button', { name: 'Save failed' }));
    act(() => void router.navigate({ to: '/profile/roles' }));
    await screen.findByText('asking');
    await user.click(screen.getByRole('button', { name: 'Changes cleared' }));
    expect(await screen.findByText('/profile/roles')).toBeInTheDocument();
  });

  it('leaves a failed device flush for the user to answer even if the draft becomes clean', async () => {
    const saved = Promise.withResolvers<boolean>();
    const flush = vi.fn().mockReturnValueOnce(saved.promise).mockResolvedValue(true);
    const { user } = await renderSaving(undefined, true, flush);
    const signOut = vi.fn();
    act(() => whenLeaveAllowed(signOut, 'sign-out'));
    await user.click(screen.getByRole('button', { name: 'Save failed' }));
    await act(() => saved.resolve(false));
    await screen.findByText('asking');

    await user.click(screen.getByRole('button', { name: 'Changes cleared' }));
    expect(flush).toHaveBeenCalledOnce();
    expect(signOut).not.toHaveBeenCalled();
    expect(screen.getByText('asking')).toBeInTheDocument();
    act(() => guard.dialog.onDiscard());
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('signs out once changes kept after the save are cleared', async () => {
    const { user } = await renderSaving();
    const signOut = vi.fn();
    act(() => whenLeaveAllowed(signOut, 'sign-out'));
    await user.click(screen.getByRole('button', { name: 'Save failed' }));
    await screen.findByText('asking');
    await user.click(screen.getByRole('button', { name: 'Changes cleared' }));
    await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
  });

  it('lets the page take a sign-out itself right after its save, so it runs once', async () => {
    const { user } = await renderSaving();
    const signOut = vi.fn();
    act(() => whenLeaveAllowed(signOut, 'sign-out'));
    await user.click(screen.getByRole('button', { name: 'Saved and checked' }));
    await act(async () => {});
    expect(takenOnSave).toBe(true);
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('runs a sign-out held while flushing device edits once, even if the page takes it', async () => {
    let finish!: (saved: boolean) => void;
    const flush = () =>
      new Promise<boolean>((resolve) => {
        finish = resolve;
      });
    await renderAt(true, false, flush);
    const signOut = vi.fn();
    act(() => whenLeaveAllowed(signOut, 'sign-out'));
    act(() => void guard.leaveIfAsked());
    await act(async () => finish(true));
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('undoes browser Back during the save rather than holding it', async () => {
    const history = createBrowserHistory();
    try {
      history.push('/');
      history.push('/profile');
      const { router, user } = await renderSaving(history);
      await act(async () => {
        history.back();
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      await user.click(screen.getByRole('button', { name: 'Saved' }));
      await act(async () => {});
      expect(router.state.location.pathname).toBe('/profile');
    } finally {
      history.destroy();
    }
  });

  it('keeps undoing a page clicked during a save on a page with device drafts', async () => {
    const { router, user } = await renderSaving(undefined, true, async () => true);
    act(() => void router.navigate({ to: '/profile/roles' }));
    await act(async () => {});
    await user.click(screen.getByRole('button', { name: 'Saved' }));
    await act(async () => {});
    expect(router.state.location.pathname).toBe('/profile');
  });

  it('drops a page clicked while an unchanged page runs an action that fails', async () => {
    const { router, user } = await renderSaving(undefined, false);
    act(() => void router.navigate({ to: '/profile/roles' }));
    await act(async () => {});
    await user.click(screen.getByRole('button', { name: 'Save failed' }));
    await act(async () => {});
    expect(router.state.location.pathname).toBe('/profile');
  });
});
