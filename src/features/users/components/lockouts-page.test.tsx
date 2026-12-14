import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInstance } from 'i18next';
import ICU from 'i18next-icu';
import { type SetStateAction, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { expect, it, vi } from 'vitest';
import { deploymentTimeZoneOptions } from '@/features/reference-data/api/queries';
import { LockoutsPage } from '@/features/users/components/lockouts-page';
import type { LockoutsSearch } from '@/features/users/lib/lockouts-search';
import { client } from '@/integrations/axios';
import en from '../../../../public/locales/en.json';

vi.mock('@/integrations/axios', () => ({ client: { get: vi.fn(), post: vi.fn() } }));

it('unlocks a cross-page selection and shows mixed results before clearing it', async () => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(390);
  const people = [
    { id: 'a', username: 'ada', firstName: 'Ada', lastName: 'Lovelace', lockedOut: true },
    { id: 'b', username: 'alan', firstName: 'Alan', lastName: 'Turing', lockedOut: true },
  ];
  let requestsAfterUnlock = 0;
  let unlocked = false;
  vi.mocked(client.get).mockImplementation(async (path, config) => {
    if (path === '/userContactDetails') return { data: { content: [] } };
    expect(path).toBe('/users');
    const params = config?.params as { lockedOut: boolean; page: number };
    expect(params.lockedOut).toBe(true);
    if (unlocked) requestsAfterUnlock += 1;
    const visible = unlocked ? people.slice(1) : people;
    const page = params.page;
    return {
      data: {
        content: visible.slice(page, page + 1),
        totalElements: visible.length,
        totalPages: visible.length,
        number: page,
        size: 1,
      },
    };
  });
  vi.mocked(client.post).mockImplementation(async () => {
    unlocked = true;
    return { data: { unlocked: ['a'], notFound: [], failed: ['b'] } };
  });
  const i18n = createInstance();
  await i18n
    .use(ICU)
    .init({ lng: 'ar-EG', resources: { 'ar-EG': { translation: en } }, keySeparator: false });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  queryClient.setQueryData(deploymentTimeZoneOptions().queryKey, { zone: 'UTC', read: true });
  function Page() {
    const [search, setSearch] = useState<LockoutsSearch>({ size: 1 });
    const onSearchChange = (
      update: Partial<LockoutsSearch> | ((previous: LockoutsSearch) => Partial<LockoutsSearch>),
    ) => {
      const apply: SetStateAction<LockoutsSearch> = (previous) => ({
        ...previous,
        ...(typeof update === 'function' ? update(previous) : update),
      });
      setSearch(apply);
    };
    return <LockoutsPage search={search} onSearchChange={onSearchChange} />;
  }
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <Page />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  const user = userEvent.setup();
  await screen.findByRole('checkbox', { name: 'Select ada' });
  await user.click(screen.getByRole('button', { name: /view/i }));
  await user.click(await screen.findByRole('menuitemradio', { name: 'First Name' }));
  await waitFor(() =>
    expect(client.get).toHaveBeenCalledWith(
      '/users',
      expect.objectContaining({ params: expect.objectContaining({ sort: 'firstName,asc' }) }),
    ),
  );
  await user.click(await screen.findByRole('checkbox', { name: 'Select ada' }));
  await user.click(screen.getByRole('button', { name: 'Page 2' }));
  await user.click(await screen.findByRole('checkbox', { name: 'Select alan' }));
  await user.click(screen.getByRole('button', { name: 'Unlock Selected Users' }));
  const confirm = await screen.findByRole('alertdialog');
  expect(within(confirm).getByText('ada')).toBeVisible();
  expect(within(confirm).getByText('alan')).toBeVisible();
  await user.click(within(confirm).getByRole('button', { name: 'Unlock' }));

  const results = await screen.findByRole('dialog', { name: 'Unlock Results' });
  expect(client.post).toHaveBeenCalledExactlyOnceWith('/users/auth/unlock', ['a', 'b']);
  expect(within(results).queryByRole('button', { name: /Not Found/ })).toBeNull();
  expect(within(results).getByRole('button', { name: /Successfully Unlocked/ })).toHaveTextContent(
    new Intl.NumberFormat('ar-EG').format(1),
  );
  await user.click(within(results).getByRole('button', { name: /Successfully Unlocked/ }));
  expect(within(results).getByText('ada')).toBeVisible();
  await user.click(within(results).getByRole('button', { name: /Failed/ }));
  expect(within(results).getByText('alan')).toBeVisible();
  await user.click(within(results).getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.getByRole('region', { name: 'Lockouts' })).toHaveFocus());
  await waitFor(() => expect(requestsAfterUnlock).toBeGreaterThan(0));
  expect(await screen.findByRole('checkbox', { name: 'Select alan' })).not.toBeChecked();
});
