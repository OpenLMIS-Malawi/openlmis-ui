import { onlineManager, QueryClient } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import ICU from 'i18next-icu';
import { initReactI18next } from 'react-i18next';
import { toast } from 'sonner';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { TranslatedFormMessages } from '@/components/i18n/translated-form-messages';
import { useLoginData } from '@/features/auth/store/login-data';
import { importData } from '@/features/data-import/api/api';
import { DataImportForm } from '@/features/data-import/components/data-import-form';
import type { FileResult } from '@/features/data-import/lib/types';
import {
  facilityTypeApprovedOrderablesOptions,
  requisitionGroupOptions,
  supervisedFacilitiesOptions,
} from '@/features/reference-data/api/queries';
import { whenLeaveAllowed } from '@/hooks/use-leave-guard';
import { queryKeys, userRightsKey } from '@/lib/key-factory';
import { loadRuntimeConfig } from '@/lib/runtime-config';
import { httpError } from '@/test-utils/http-error';
import { renderPage } from '@/test-utils/render-page';
import en from '../../../../public/locales/en.json';

vi.mock('@/features/auth/api/api', () => ({
  fetchPermissionStrings: vi.fn(async () => ['REQUISITION_VIEW']),
}));
vi.mock('@/features/data-import/api/api', () => ({ importData: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));

beforeAll(async () => {
  await i18n
    .use(ICU)
    .use(initReactI18next)
    .init({
      lng: 'en',
      fallbackLng: 'en',
      keySeparator: false,
      nsSeparator: false,
      resources: { en: { translation: en } },
    });
});

beforeEach(() => {
  vi.mocked(importData).mockReset();
  vi.mocked(toast.success).mockReset();
  vi.mocked(toast.warning).mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const untranslatedReports = () =>
  vi
    .mocked(console.warn)
    .mock.calls.filter(([label]) => label === 'Untranslated import row error')
    .map(([, details]) => (details as { messageKey: string }).messageKey);

async function renderForm() {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const router = renderPage(
    <TranslatedFormMessages>
      <DataImportForm />
    </TranslatedFormMessages>,
    { queryClient },
  );
  await screen.findByRole('button', { name: 'Import' });
  return { user: userEvent.setup({ applyAccept: false }), queryClient, router };
}

const imported = (fileName: string, total: number): FileResult => ({
  fileName,
  totalEntriesCount: total,
  successfulEntriesCount: total,
  failedEntriesCount: 0,
  errors: [],
});

const importButton = () => screen.getByRole('button', { name: /^Import/ });
const fileInput = () => document.querySelector('input[type="file"]') as HTMLInputElement;
const zip = (name = 'users.zip', size = 10) => new File(['x'.repeat(size)], name);

async function pickType(user: ReturnType<typeof userEvent.setup>, type: string) {
  await user.click(screen.getByRole('combobox', { name: /^Type/ }));
  await user.click(await screen.findByRole('option', { name: type }));
}

it('keeps Import off until a type and a valid ZIP are chosen, checking the file on pick', async () => {
  const { user } = await renderForm();
  expect(screen.getByRole('button', { name: /^Zip File/ })).toBeDisabled();
  expect(importButton()).toHaveAccessibleDescription('Choose a type and a ZIP file to import.');

  await pickType(user, 'Users');
  expect(
    screen.getByText(
      'The ZIP can contain \u2068user.csv\u2069 and \u2068roleAssignment.csv\u2069.',
    ),
  ).toBeVisible();

  await user.upload(fileInput(), new File(['a,b'], 'users.csv'));
  expect(await screen.findByText('Choose a .zip file.')).toBeVisible();
  expect(importButton()).toHaveAttribute('aria-disabled', 'true');
  await user.click(importButton());
  expect(importData).not.toHaveBeenCalled();

  await user.upload(fileInput(), zip('users.zip', 0));
  expect(await screen.findByText('Selected file is empty')).toBeVisible();

  await user.upload(fileInput(), zip('users.zip', 1_024_001));
  expect(
    await screen.findByText('The ZIP is too large. Split it into smaller ZIP files.'),
  ).toBeVisible();

  await user.upload(fileInput(), zip('users.zip', 1_024_000));
  expect(importButton()).toHaveAttribute('aria-disabled', 'false');

  await user.upload(fileInput(), zip('USERS.ZIP'));
  expect(importButton()).toHaveAttribute('aria-disabled', 'false');

  act(() => onlineManager.setOnline(false));
  try {
    expect(importButton()).toHaveAttribute('aria-disabled', 'true');
    expect(importButton()).toHaveAccessibleDescription('Connect to use this action.');
  } finally {
    act(() => onlineManager.setOnline(true));
  }
});

it('imports once and shows a partial result with translated row errors', async () => {
  let finish: (results: FileResult[]) => void = () => {};
  vi.mocked(importData).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const { user } = await renderForm();
  await pickType(user, 'Users');
  const file = zip();
  await user.upload(fileInput(), file);
  await user.click(importButton());
  await user.click(screen.getByRole('button', { name: /^Importing/ }));

  expect(importData).toHaveBeenCalledTimes(1);
  expect(vi.mocked(importData).mock.calls[0]?.[0]).toBe(file);
  expect(screen.getByRole('combobox', { name: /^Type/ })).toBeDisabled();

  finish([
    {
      fileName: 'user.csv',
      totalEntriesCount: 2,
      successfulEntriesCount: 2,
      failedEntriesCount: 0,
      errors: [],
    },
    {
      fileName: 'roleAssignment.csv',
      totalEntriesCount: 3,
      successfulEntriesCount: 1,
      failedEntriesCount: 2,
      errors: [
        {
          username: 'nurse1',
          role: 'Store Manager',
          errors: ['referenceData.error.user.import.role.notFound'],
        },
        { username: 'nurse2', role: 'Clerk', errors: ['Home facility is missing'] },
        { username: 'nurse3', role: 'Clerk', errors: ['referenceData.error.user.import.xyz'] },
        { username: 'nurse4', role: 'Clerk', errors: ['referenceData.error.user.import.xyz'] },
        { username: 'nurse5', role: 'Clerk', errors: ['jane.doe@example.org'] },
      ],
    },
  ]);

  const heading = await screen.findByRole('heading', { name: 'Partly Imported' });
  await waitFor(() => expect(heading).toHaveFocus());
  const rowErrors = screen.getByRole('region', { name: 'Errors In roleAssignment.csv' });
  expect(within(rowErrors).getByText('No role has this name.')).toBeVisible();
  expect(within(rowErrors).getByText('Home facility is missing')).toBeVisible();
  expect(screen.getByText('2 failed')).toBeVisible();
  expect(untranslatedReports()).toEqual(['referenceData.error.user.import.xyz']);
  expect(importButton()).toHaveAttribute('aria-disabled', 'true');
});

it('keeps the file after a refusal, and clears it when data may be partly saved', async () => {
  vi.mocked(importData).mockRejectedValueOnce(
    httpError(400, {
      messageKey: 'referenceData.error.upload.file.name.invalid',
      message: 'Error occurred for: users/user.csv.',
    }),
  );
  const { user } = await renderForm();
  await pickType(user, 'Users');
  await user.upload(fileInput(), zip());
  await user.click(importButton());

  const refused = await screen.findByText('Nothing Was Imported');
  expect(refused).toBeVisible();
  expect(screen.getByText('Server message: Error occurred for: users/user.csv.')).toBeVisible();
  expect(screen.getAllByText('users.zip').length).toBeGreaterThan(0);

  vi.mocked(importData).mockRejectedValueOnce(
    httpError(400, {
      messageKey: 'referenceData.error.upload.header.missing',
      message: 'Header for column code is missing.',
    }),
  );
  await user.click(importButton());

  expect(await screen.findByText('Import Failed')).toBeVisible();
  expect(
    screen.getByText('Some files may already be imported. Check the data before importing again.'),
  ).toBeVisible();
  await waitFor(() => expect(screen.queryByText('users.zip')).not.toBeInTheDocument());
  expect(importData).toHaveBeenCalledTimes(2);
});

it('confirms a clean import and refreshes the imported data and rights', async () => {
  vi.mocked(importData).mockResolvedValue([imported('facility.csv', 3)]);
  const { user, queryClient } = await renderForm();
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const readers = [
    facilityTypeApprovedOrderablesOptions({ facilityTypeCodes: ['hc'], programCode: 'PRG' })
      .queryKey,
    requisitionGroupOptions('group').queryKey,
    supervisedFacilitiesOptions({ parentNodeId: 'node', programId: 'program' }).queryKey,
  ];
  for (const queryKey of readers) queryClient.setQueryData(queryKey, []);
  await pickType(user, 'Facilities');
  await user.upload(fileInput(), zip());
  await user.click(importButton());

  expect(await screen.findByRole('heading', { name: 'Imported' })).toBeVisible();
  expect(toast.success).toHaveBeenCalledWith('Data Imported', expect.anything());
  expect(toast.warning).not.toHaveBeenCalled();
  await waitFor(() =>
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.facilities.all }),
  );
  expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.roles.all });
  for (const queryKey of readers)
    expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true);
});

it.each([
  { during: 'imported-data refresh', uncertain: false },
  { during: 'rights refresh', uncertain: true },
])('stops refreshing when the identity changes during $during', async ({ during, uncertain }) => {
  if (uncertain) vi.mocked(importData).mockRejectedValue(httpError(500, {}));
  else vi.mocked(importData).mockResolvedValue([imported('user.csv', 1)]);

  useLoginData.setState({ referenceDataUserId: 'importer' });
  try {
    const { user, queryClient, router } = await renderForm();
    const blockedKey =
      during === 'rights refresh' ? userRightsKey('importer') : queryKeys.roles.all;
    const refreshed = Promise.withResolvers<void>();
    const invalidate = queryClient.invalidateQueries.bind(queryClient);
    const refreshQueries = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockImplementation((filters) =>
        filters?.queryKey?.join() === blockedKey.join() ? refreshed.promise : invalidate(filters),
      );
    const refreshRoute = vi.spyOn(router, 'invalidate');
    await pickType(user, 'Users');
    await user.upload(fileInput(), zip());
    await user.click(importButton());
    await waitFor(() => expect(refreshQueries).toHaveBeenCalledWith({ queryKey: blockedKey }));

    await act(async () => {
      useLoginData.setState({ referenceDataUserId: 'new-user' });
      refreshed.resolve();
    });
    expect(refreshQueries).not.toHaveBeenCalledWith({ queryKey: userRightsKey('new-user') });
    expect(refreshRoute).not.toHaveBeenCalled();
  } finally {
    await act(() => useLoginData.getState().clearLoginData());
  }
});

it('takes the archive size limit from the deployment configuration', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(JSON.stringify({ dataImportMaxBytes: '2050' }))),
  );
  await loadRuntimeConfig();
  try {
    const { user } = await renderForm();
    await pickType(user, 'Users');
    expect(screen.getByText('A .zip file of up to 2 kB.')).toBeVisible();

    await user.upload(fileInput(), zip('users.zip', 2051));
    expect(
      await screen.findByText('The ZIP is too large. Split it into smaller ZIP files.'),
    ).toBeVisible();
    expect(screen.getByText('2.1 kB')).toBeVisible();
    await user.upload(fileInput(), zip('users.zip', 2050));
    expect(importButton()).toHaveAttribute('aria-disabled', 'false');
    expect(screen.getByText('2 kB')).toBeVisible();
  } finally {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
    await loadRuntimeConfig();
    vi.unstubAllGlobals();
  }
});

it('signs out once an import that was running when asked has finished', async () => {
  let finish: (results: FileResult[]) => void = () => {};
  vi.mocked(importData).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const { user } = await renderForm();
  await pickType(user, 'Users');
  await user.upload(fileInput(), zip());
  await user.click(importButton());
  const signOut = vi.fn();
  act(() => whenLeaveAllowed(signOut, 'sign-out'));
  expect(signOut).not.toHaveBeenCalled();

  act(() => finish([imported('user.csv', 2)]));

  await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
});
