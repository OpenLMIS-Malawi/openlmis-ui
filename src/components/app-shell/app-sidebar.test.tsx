import '@/routes/-offline-pages';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppSidebar } from '@/components/app-shell/app-sidebar';
import { DeviceWorkContext } from '@/components/app-shell/device-work';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { permissionsOptions } from '@/features/auth/api/queries';
import { useLoginData } from '@/features/auth/store/login-data';
import * as mobile from '@/hooks/use-mobile';
import { parsePermissions } from '@/lib/permissions';
import * as serviceWorker from '@/lib/service-worker';
import { renderPage } from '@/test-utils/render-page';

vi.mock('@/lib/feature-flags', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/feature-flags')>();
  return {
    ...actual,
    useFlag: (key: string) => {
      const value = actual.useFlag(key as never);
      return key === 'SYSTEM_SETTINGS' || value;
    },
  };
});

function renderSidebar(
  rights: string[],
  { path = '/', defaultOpen = true, pending = 0, refused = 0, uncertain = 0 } = {},
) {
  useLoginData.setState({ referenceDataUserId: 'u1', username: 'admin' });
  const queryClient = new QueryClient();
  queryClient.setQueryData(permissionsOptions('u1').queryKey, parsePermissions(rights));
  return renderPage(
    <TooltipProvider>
      <SidebarProvider defaultOpen={defaultOpen}>
        <DeviceWorkContext
          value={{
            hasDeviceEvents: pending > 0,
            pending,
            waiting: 0,
            uncertain,
            refused,
            sending: false,
            retained: false,
            pauses: [],
            countUnsyncedWork: async () => pending,
            refreshOfflineDownload: () => {},
          }}
        >
          <AppSidebar />
        </DeviceWorkContext>
        <SidebarTrigger />
      </SidebarProvider>
    </TooltipProvider>,
    {
      path,
      queryClient,
      routeStaticData: {
        '/administration/users': { rights: ['USERS_MANAGE'] },
        '/settings': { rights: ['SYSTEM_SETTINGS_MANAGE'] },
        '/stock-management/adjustments': { rights: ['STOCK_ADJUST'] },
        '/stock-management/issue': { rights: ['STOCK_ADJUST'] },
        '/stock-management/transaction-history': { rights: ['STOCK_CARDS_VIEW'] },
      },
    },
  );
}

afterEach(() => {
  localStorage.removeItem('sidebar.open-sections.u1');
  act(() => useLoginData.setState({ referenceDataUserId: null, username: null }));
  vi.restoreAllMocks();
});

describe('AppSidebar account links', () => {
  it('places Account and permitted Settings immediately below Home', async () => {
    renderSidebar(['SYSTEM_SETTINGS_MANAGE']);

    const home = await screen.findByRole('link', { name: 'home.title' });
    const menu = home.closest('ul');
    expect(menu).not.toBeNull();
    expect(Array.from(menu?.querySelectorAll('a') ?? []).map((link) => link.textContent)).toEqual([
      'home.title',
      'nav-user.account',
      'nav-user.settings',
    ]);
    expect(screen.getByRole('link', { name: 'nav-user.account' })).toHaveAttribute(
      'href',
      '/profile',
    );
    expect(screen.getByRole('link', { name: 'nav-user.settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('offers Account but hides Settings without its right', async () => {
    renderSidebar(['USERS_MANAGE']);

    expect(await screen.findByRole('link', { name: 'nav-user.account' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'nav-user.settings' })).not.toBeInTheDocument();
  });

  it.each([
    ['/profile/roles', 'nav-user.account'],
    ['/settings/theme', 'nav-user.settings'],
  ])('highlights the account link on %s', async (path, label) => {
    renderSidebar(['SYSTEM_SETTINGS_MANAGE'], { path });

    await waitFor(() => {
      expect(screen.getByRole('link', { name: label })).toHaveAttribute('data-active');
    });
    expect(screen.getByRole('link', { name: 'home.title' })).not.toHaveAttribute('data-active');
  });

  it('keeps account destinations and update controls on the collapsed sidebar', async () => {
    vi.spyOn(serviceWorker, 'useUpdateReady').mockReturnValue(true);
    renderSidebar(['SYSTEM_SETTINGS_MANAGE'], { defaultOpen: false });

    expect(await screen.findByRole('link', { name: 'nav-user.account' })).toHaveAttribute(
      'href',
      '/profile',
    );
    expect(screen.getByRole('link', { name: 'nav-user.settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
    expect(screen.getByRole('button', { name: 'sidebar.theme' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'sidebar.change-language' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'update.reload-to-update' })).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('closes the mobile sidebar when Account is opened', async () => {
    vi.spyOn(mobile, 'useIsMobile').mockReturnValue(true);
    renderSidebar(['SYSTEM_SETTINGS_MANAGE']);

    fireEvent.click(await screen.findByRole('button', { name: 'Toggle Sidebar' }));
    expect(await screen.findByRole('link', { name: 'nav-user.settings' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'nav-user.account' }));

    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'nav-user.account' })).not.toBeInTheDocument();
    });
  });
});

it('offers a new-tab support link in the main menu without route rights or a connection', async () => {
  onlineManager.setOnline(false);
  renderSidebar([]);

  const link = await screen.findByRole('link', {
    name: 'nav.contact-support nav.contact-support.new-tab',
  });
  expect(link).toHaveAttribute(
    'href',
    'https://openlmis.atlassian.net/servicedesk/customer/portal/2',
  );
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(link).not.toHaveAttribute('data-unavailable');
  expect(link.closest('[data-sidebar="group"]')).toHaveTextContent('nav.menu');
  const item = link.closest('li');
  expect(item?.parentElement?.lastElementChild).toBe(item);
});

describe('AppSidebar sections', () => {
  const rights = ['STOCK_ADJUST', 'USERS_MANAGE'];
  const stock = 'nav.stock-management';
  const administration = 'nav.administration';
  const section = (name: string) => screen.getByRole('button', { name });

  it('opens sections independently with the keyboard and pointer', async () => {
    renderSidebar(rights);

    const stockTrigger = await screen.findByRole('button', { name: stock });
    stockTrigger.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.click(section(administration));

    expect(stockTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(section(administration)).toHaveAttribute('aria-expanded', 'true');

    await userEvent.click(stockTrigger);
    expect(stockTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(section(administration)).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens the active section on navigation and keeps other sections open', async () => {
    const router = renderSidebar(rights, { path: '/stock-management/adjustments' });

    expect(await screen.findByRole('button', { name: stock })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(section(administration)).toHaveAttribute('aria-expanded', 'false');

    await act(() => router.navigate({ to: '/administration/users' }));

    expect(section(stock)).toHaveAttribute('aria-expanded', 'true');
    expect(section(administration)).toHaveAttribute('aria-expanded', 'true');

    await userEvent.click(section(stock));
    await act(() => router.navigate({ to: '/stock-management/adjustments' }));
    await userEvent.click(section(stock));
    await act(() => router.navigate({ to: '/stock-management/issue' }));

    expect(section(stock)).toHaveAttribute('aria-expanded', 'true');
    expect(section(administration)).toHaveAttribute('aria-expanded', 'true');
  });

  it('expands and collapses every visible section and disables redundant actions', async () => {
    renderSidebar(rights, { path: '/stock-management/adjustments' });

    const expand = await screen.findByRole('button', { name: 'sidebar.expand-all' });
    const collapse = section('sidebar.collapse-all');
    expect(expand).not.toHaveAttribute('aria-disabled', 'true');
    expect(collapse).not.toHaveAttribute('aria-disabled', 'true');

    await userEvent.click(expand);
    expect(section(stock)).toHaveAttribute('aria-expanded', 'true');
    expect(section(administration)).toHaveAttribute('aria-expanded', 'true');
    expect(expand).toHaveAttribute('aria-disabled', 'true');

    await userEvent.click(collapse);
    expect(section(stock)).toHaveAttribute('aria-expanded', 'false');
    expect(section(administration)).toHaveAttribute('aria-expanded', 'false');
    expect(collapse).toHaveAttribute('aria-disabled', 'true');
    expect(expand).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('hides bulk actions when sections render as rail flyouts', async () => {
    renderSidebar(rights, { defaultOpen: false });

    expect(await screen.findByRole('button', { name: stock })).toHaveAttribute(
      'aria-haspopup',
      'menu',
    );
    expect(screen.queryByRole('button', { name: 'sidebar.expand-all' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'sidebar.collapse-all' })).not.toBeInTheDocument();
  });

  it('restores the expanded sections on remount', async () => {
    renderSidebar(rights);
    await userEvent.click(await screen.findByRole('button', { name: administration }));
    cleanup();

    renderSidebar(rights);
    expect(await screen.findByRole('button', { name: administration })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(section(stock)).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('offline navigation', () => {
  it('opens the offline dialog from an expanded sidebar item and returns focus', async () => {
    onlineManager.setOnline(false);
    renderSidebar(['STOCK_ADJUST', 'STOCK_CARDS_VIEW'], { path: '/stock-management/adjustments' });
    const history = await screen.findByRole('button', {
      name: 'nav.stock-management.transaction-history',
    });
    expect(history).not.toHaveAttribute('aria-disabled', 'true');
    expect(history).toHaveAttribute('data-unavailable');
    expect(history).not.toHaveAttribute('disabled');
    expect(history).not.toHaveAttribute('href');
    expect(history).toHaveAccessibleDescription('offline.connection-required');
    history.focus();
    await userEvent.keyboard(' ');
    expect(
      await screen.findByRole('alertdialog', { name: 'offline.navigation-title' }),
    ).toHaveTextContent('offline.navigation-unavailable');
    await userEvent.click(screen.getByRole('button', { name: 'dialog.close' }));
    await waitFor(() => expect(history).toHaveFocus());
    expect(screen.getByRole('link', { name: 'nav.stock-management.adjustments' })).toHaveAttribute(
      'data-active',
    );
  });

  it('opens the offline dialog from the collapsed rail flyout and returns focus', async () => {
    onlineManager.setOnline(false);
    renderSidebar(['STOCK_CARDS_VIEW'], { defaultOpen: false });
    await userEvent.click(await screen.findByRole('button', { name: 'nav.stock-management' }));
    const history = await screen.findByRole('menuitem', {
      name: 'nav.stock-management.transaction-history',
    });
    expect(history).toHaveAttribute('data-unavailable');
    history.focus();
    await userEvent.keyboard('{Enter}');
    expect(
      await screen.findByRole('alertdialog', { name: 'offline.navigation-title' }),
    ).toHaveTextContent('offline.navigation-unavailable');
    await userEvent.click(screen.getByRole('button', { name: 'dialog.close' }));
    await waitFor(() => expect(history).toHaveFocus());
  });
});

it('puts counted Offline Events directly below Home and keeps its link available offline', async () => {
  onlineManager.setOnline(false);
  renderSidebar([], { pending: 4 });
  const events = await screen.findByRole('link', { name: 'offline-events.nav-count' });
  expect(events).toHaveAttribute('href', '/offline-events');
  expect(events).not.toHaveAttribute('aria-disabled', 'true');
  const items = [...(events.closest('ul')?.children ?? [])];
  expect(items[0]).toHaveTextContent('home.title');
  expect(items[1]).toHaveTextContent('nav.offline-events');
  expect(items[1].querySelector('[data-slot=sidebar-menu-badge]')).toHaveTextContent('4');
});

it.each(['refused', 'uncertain'] as const)(
  'keeps the normal Offline Events badge and names action needed when %s events need action',
  async (status) => {
    renderSidebar([], { pending: 4, [status]: 1 });
    const events = await screen.findByRole('link', {
      name: 'offline-events.nav-count. offline-events.action-needed-count',
    });
    expect(events.closest('li')?.querySelector('[data-slot=sidebar-menu-badge]')).toHaveAttribute(
      'data-variant',
      'default',
    );
  },
);
