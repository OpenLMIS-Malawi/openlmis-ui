import { onlineManager, QueryClient } from '@tanstack/react-query';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommandPalette } from '@/components/app-shell/command-palette';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { permissionsOptions } from '@/features/auth/api/queries';
import { useLoginData } from '@/features/auth/store/login-data';
import { parsePermissions } from '@/lib/permissions';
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

function renderPalette(rights: string[], children?: ReactNode) {
  useLoginData.setState({ referenceDataUserId: 'u1', username: 'admin' });
  const queryClient = new QueryClient();
  queryClient.setQueryData(permissionsOptions('u1').queryKey, parsePermissions(rights));
  renderPage(
    <>
      <CommandPalette />
      {children}
    </>,
    {
      queryClient,
      routeStaticData: {
        '/settings': { rights: ['SYSTEM_SETTINGS_MANAGE'] },
        '/stock-management/transaction-history': { rights: ['STOCK_CARDS_VIEW'] },
      },
    },
  );
}

function OtherDialog() {
  const [open, setOpen] = useState(true);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogTitle>Unsaved form</DialogTitle>
        <DialogDescription>Keep this workflow active.</DialogDescription>
        <button type="button" onClick={() => setOpen(false)}>
          Finish
        </button>
      </DialogContent>
    </Dialog>
  );
}

afterEach(() => {
  cleanup();
  useLoginData.setState({ referenceDataUserId: null, username: null });
});

describe('CommandPalette', () => {
  it('ignores its shortcut during another dialog and still toggles its own palette', async () => {
    renderPalette([], <OtherDialog />);
    await screen.findByRole('dialog', { name: 'Unsaved form' });
    const shortcut = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true });
    fireEvent(document, shortcut);
    expect(shortcut.defaultPrevented).toBe(true);
    expect(screen.queryByRole('option', { name: 'nav-user.account' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Unsaved form' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    await userEvent.keyboard('{Control>}k{/Control}');
    expect(await screen.findByRole('option', { name: 'nav-user.account' })).toBeInTheDocument();
    await userEvent.keyboard('{Control>}k{/Control}');
    expect(screen.queryByRole('option', { name: 'nav-user.account' })).not.toBeInTheDocument();
  });
  it('opens over a nonmodal popover instead of treating it as a blocking modal', async () => {
    renderPalette(
      [],
      <Popover defaultOpen>
        <PopoverTrigger>Help</PopoverTrigger>
        <PopoverContent aria-label="Help content">Helpful information</PopoverContent>
      </Popover>,
    );
    expect(await screen.findByRole('dialog', { name: 'Help content' })).toBeInTheDocument();
    await userEvent.keyboard('{Control>}k{/Control}');
    expect(await screen.findByRole('option', { name: 'nav-user.account' })).toBeInTheDocument();
  });
  it('offers Account and, with the right, Settings', async () => {
    renderPalette(['SYSTEM_SETTINGS_MANAGE']);

    await userEvent.keyboard('{Control>}k{/Control}');

    expect(await screen.findByRole('option', { name: 'nav-user.account' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'nav-user.settings' })).toBeInTheDocument();
  });

  it('leaves Settings out for someone without the right', async () => {
    renderPalette(['USERS_MANAGE']);

    await userEvent.keyboard('{Control>}k{/Control}');

    expect(await screen.findByRole('option', { name: 'nav-user.account' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'nav-user.settings' })).not.toBeInTheDocument();
  });
});

it('searches and opens Contact Support in a new tab without route rights or a connection', async () => {
  onlineManager.setOnline(false);
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  try {
    renderPalette([]);
    await userEvent.keyboard('{Control>}k{/Control}');
    const input = await screen.findByRole('combobox');
    await userEvent.type(input, 'contact-support');
    const support = screen.getByRole('option', {
      name: 'nav.contact-support nav.contact-support.new-tab',
    });
    expect(support).not.toHaveAttribute('data-unavailable');
    await userEvent.click(support);

    expect(open).toHaveBeenCalledWith(
      'https://openlmis.atlassian.net/servicedesk/customer/portal/2',
      '_blank',
      'noopener,noreferrer',
    );
    await waitFor(() => expect(input).not.toBeVisible());
  } finally {
    open.mockRestore();
  }
});

it('lets keyboard users reach an offline item and hear its reason without leaving the palette', async () => {
  onlineManager.setOnline(false);
  renderPalette(['STOCK_CARDS_VIEW']);
  await userEvent.keyboard('{Control>}k{/Control}');
  const input = await screen.findByRole('combobox');
  await userEvent.type(input, 'nav.stock-management.transaction-history');
  await userEvent.keyboard('{ArrowDown}');
  const history = screen.getByRole('option', { name: /nav.stock-management.transaction-history/ });
  expect(history).toHaveTextContent('offline.connection-required');
  expect(history).toHaveAccessibleName('nav.stock-management.transaction-history');
  expect(history).toHaveAccessibleDescription('offline.connection-required');
  expect(history).toHaveAttribute('data-unavailable');
  expect(history).not.toHaveAttribute('aria-disabled', 'true');
  await waitFor(() => expect(history).toHaveAttribute('data-selected', 'true'));
  await userEvent.keyboard('{Enter}');
  expect(history).toHaveAttribute('aria-describedby');
  expect(await screen.findByRole('alertdialog')).toHaveTextContent(
    'offline.navigation-unavailable',
  );
  await userEvent.click(screen.getByRole('button', { name: 'dialog.close' }));
  await waitFor(() => expect(input).toHaveFocus());
  expect(history).toHaveAttribute('data-selected', 'true');
});
