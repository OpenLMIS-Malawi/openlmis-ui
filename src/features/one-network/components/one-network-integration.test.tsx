import { QueryClient } from '@tanstack/react-query';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { toast } from 'sonner';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { useLoginData } from '@/features/auth/store/login-data';
import { oneNetworkStatusOptions } from '@/features/one-network/api/queries';
import { OneNetworkIntegration } from '@/features/one-network/components/one-network-integration';
import { client } from '@/integrations/axios';
import { httpError } from '@/test-utils/http-error';
import { renderPage } from '@/test-utils/render-page';
import en from '../../../../public/locales/en.json';

const originalAdapter = client.defaults.adapter;
const owner = { referenceDataUserId: 'owner', username: 'Owner', accessToken: 'token' };
const statusPath = '/api/integration/status';
const enablePath = '/api/integration/enable';
const button = (name: string) => screen.getByRole('button', { name });
const enabledMessage = 'Integration is enabled. Click the button below to disable it.';
const disabledMessage = 'Integration is disabled. Click the button below to enable it.';

beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'en',
    keySeparator: false,
    resources: { en: { translation: en } },
  });
});

beforeEach(() => {
  useLoginData.getState().setLoginData(owner);
});

afterEach(() => {
  cleanup();
  useLoginData.getState().clearLoginData();
  client.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

async function renderIntegration(initial: { enabled?: boolean | null } | null) {
  const put = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const read = vi
    .fn<() => Promise<{ enabled?: boolean | null } | null>>()
    .mockResolvedValue(initial);
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    const path = client.getUri(config);
    let data: unknown;
    if (config.method === 'get' && path === statusPath) {
      data = await read();
    } else if (config.method === 'put' && [enablePath, '/api/integration/disable'].includes(path)) {
      await put();
    } else if (config.method === 'get' && path === '/api/users/owner/permissionStrings') {
      data = ['SYSTEM_SETTINGS_MANAGE'];
    } else {
      throw new Error(`Unexpected request ${config.method} ${path}`);
    }
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  });
  client.defaults.adapter = adapter;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  renderPage(<OneNetworkIntegration />, { queryClient });
  await screen.findByText(initial?.enabled ? enabledMessage : disabledMessage);
  return { adapter, put, read, queryClient, user: userEvent.setup() };
}

it.each([
  [false, 'Enable Integration', enablePath, enabledMessage],
  [true, 'Disable Integration', '/api/integration/disable', disabledMessage],
] as const)(
  'switches the current state when enabled is %s',
  async (enabled, action, path, nextMessage) => {
    const { adapter, read, user } = await renderIntegration({ enabled });
    expect(screen.getByText(enabled ? enabledMessage : disabledMessage)).toHaveAttribute(
      'aria-live',
      'polite',
    );
    read.mockResolvedValue({ enabled: !enabled });
    await user.click(button(action));

    expect(await screen.findByText(nextMessage)).toBeVisible();
    const integrationRequests = adapter.mock.calls
      .map(([config]) => config)
      .filter((config) => client.getUri(config).startsWith('/api/integration/'));
    const requests = integrationRequests.map((config) => [config.method, client.getUri(config)]);
    expect(requests).toEqual([
      ['get', statusPath],
      ['put', path],
      ['get', statusPath],
    ]);
    expect(integrationRequests[1]).toMatchObject({ timeout: 300_000 });
    expect(integrationRequests[1].data).toBeUndefined();
  },
);

it('treats a missing enabled flag or a null response as disabled', async () => {
  const { user, read } = await renderIntegration({});
  read.mockResolvedValue(null);
  await user.click(button('Enable Integration'));
  await waitFor(() => expect(button('Enable Integration')).toBeEnabled());
  expect(screen.getByText(disabledMessage)).toBeVisible();
  expect(read).toHaveBeenCalledTimes(2);
});

it('allows just one PUT and stays busy until the status read finishes', async () => {
  const write = Promise.withResolvers<void>();
  const reread = Promise.withResolvers<{ enabled: boolean }>();
  const { user, put, read } = await renderIntegration({ enabled: false });
  put.mockReturnValue(write.promise);
  read.mockReturnValue(reread.promise);
  await user.dblClick(button('Enable Integration'));
  expect(put).toHaveBeenCalledOnce();
  expect(button('Enabling Integration')).toBeDisabled();

  write.resolve();
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  expect(button('Enabling Integration')).toBeDisabled();
  await user.click(button('Enabling Integration'));
  expect(put).toHaveBeenCalledOnce();

  reread.resolve({ enabled: true });
  expect(await screen.findByRole('button', { name: 'Disable Integration' })).toBeEnabled();
});

it('blocks another switch after remount during the PUT and status read', async () => {
  const write = Promise.withResolvers<void>();
  const reread = Promise.withResolvers<{ enabled: boolean }>();
  const { user, put, read, queryClient } = await renderIntegration({ enabled: false });
  put.mockReturnValue(write.promise);
  read.mockReturnValue(reread.promise);
  await user.click(button('Enable Integration'));

  cleanup();
  renderPage(<OneNetworkIntegration />, { queryClient });
  expect(await screen.findByRole('button', { name: 'Enable Integration' })).toBeDisabled();
  await user.click(button('Enable Integration'));
  expect(put).toHaveBeenCalledOnce();

  write.resolve();
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  cleanup();
  renderPage(<OneNetworkIntegration />, { queryClient });
  expect(await screen.findByRole('button', { name: 'Enable Integration' })).toBeDisabled();
  await user.click(button('Enable Integration'));
  expect(put).toHaveBeenCalledOnce();

  reread.resolve({ enabled: true });
  await waitFor(() => expect(button('Disable Integration')).toBeEnabled());
});

it('starts a new status read after the PUT even if a status read is in flight', async () => {
  const write = Promise.withResolvers<void>();
  const olderRead = Promise.withResolvers<{ enabled: boolean }>();
  const { put, read, queryClient, user } = await renderIntegration({ enabled: false });
  put.mockReturnValue(write.promise);
  read.mockReturnValueOnce(olderRead.promise).mockResolvedValue({ enabled: true });
  await user.click(button('Enable Integration'));

  const options = oneNetworkStatusOptions();
  await act(async () => {
    void queryClient.prefetchQuery({ ...options, staleTime: 0 });
  });
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));

  write.resolve();
  await waitFor(() => expect(read).toHaveBeenCalledTimes(3));
  expect(await screen.findByText(enabledMessage)).toBeVisible();

  await act(async () => olderRead.resolve({ enabled: false }));
  expect(screen.getByText(enabledMessage)).toBeVisible();
});

it.each([new AxiosError('timeout', AxiosError.ECONNABORTED), httpError(504)])(
  'requires Check Again after a timed-out PUT even if the status read succeeds',
  async (error) => {
    const { user, put, read, queryClient } = await renderIntegration({ enabled: false });
    put.mockRejectedValueOnce(error);
    read.mockResolvedValueOnce({ enabled: false }).mockResolvedValue({ enabled: true });
    await user.click(button('Enable Integration'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The change could not be confirmed.',
    );
    expect(button('Enable Integration')).toBeDisabled();
    expect(read).toHaveBeenCalledTimes(2);

    cleanup();
    renderPage(<OneNetworkIntegration />, { queryClient });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The change could not be confirmed.',
    );
    expect(button('Enable Integration')).toBeDisabled();

    await user.click(button('Check Again'));
    await waitFor(() => expect(button('Disable Integration')).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(put).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledTimes(3);
  },
);

it.each([
  [
    new AxiosError('timeout', AxiosError.ECONNABORTED),
    'It may still be running. Check again in a few minutes.',
  ],
  [httpError(504), 'It may still be running. Check again in a few minutes.'],
  [httpError(403), 'You are not allowed to change this integration.'],
] as const)(
  'reports a failed write and shows the state from the server',
  async (error, description) => {
    const notify = vi.spyOn(toast, 'error');
    const { user, put, read } = await renderIntegration({ enabled: true });
    put.mockRejectedValue(error);
    read.mockResolvedValue({ enabled: false });
    await user.click(button('Disable Integration'));

    expect(await screen.findByText(disabledMessage)).toBeVisible();
    expect(notify).toHaveBeenCalledWith('Integration Change Failed', { description });
  },
);

it('holds the switch after a failed read and Check Again only reads', async () => {
  const { user, put, read } = await renderIntegration({ enabled: true });
  read.mockRejectedValueOnce(httpError(500)).mockResolvedValue({ enabled: false });
  await user.click(button('Disable Integration'));
  expect(await screen.findByRole('alert')).toHaveTextContent('The change could not be confirmed.');
  expect(button('Disable Integration')).toBeDisabled();

  await user.click(button('Check Again'));
  expect(await screen.findByRole('button', { name: 'Enable Integration' })).toBeEnabled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(read).toHaveBeenCalledTimes(3);
  expect(put).toHaveBeenCalledOnce();
});

it('keeps Check Again blocked after remount while its status read runs', async () => {
  const check = Promise.withResolvers<{ enabled: boolean }>();
  const { user, read, queryClient } = await renderIntegration({ enabled: true });
  read.mockRejectedValueOnce(httpError(500)).mockReturnValueOnce(check.promise);
  await user.click(button('Disable Integration'));
  await user.click(await screen.findByRole('button', { name: 'Check Again' }));

  cleanup();
  renderPage(<OneNetworkIntegration />, { queryClient });
  expect(await screen.findByRole('button', { name: 'Check Again' })).toBeDisabled();
  await user.click(button('Check Again'));
  expect(read).toHaveBeenCalledTimes(3);

  check.resolve({ enabled: false });
  expect(await screen.findByRole('button', { name: 'Enable Integration' })).toBeEnabled();
  expect(read).toHaveBeenCalledTimes(3);
});

it('drops a status response after the signed-in user changes', async () => {
  const reread = Promise.withResolvers<{ enabled: boolean }>();
  const { user, read, queryClient } = await renderIntegration({ enabled: false });
  read.mockReturnValue(reread.promise);
  await user.click(button('Enable Integration'));
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));

  await act(async () => {
    useLoginData.getState().setLoginData({ ...owner, referenceDataUserId: 'other' });
    reread.resolve({ enabled: true });
  });
  const key = oneNetworkStatusOptions().queryKey;
  await waitFor(() => expect(queryClient.getQueryState(key)?.fetchStatus).toBe('idle'));
  expect(queryClient.getQueryData(key)).toEqual({ enabled: false });
  expect(screen.queryByText(enabledMessage)).not.toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
