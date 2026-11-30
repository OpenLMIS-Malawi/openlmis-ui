import { QueryClient } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CanceledError } from 'axios';
import i18n from 'i18next';
import ICU from 'i18next-icu';
import { initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { TranslatedFormMessages } from '@/components/i18n/translated-form-messages';
import { useLoginData } from '@/features/auth/store/login-data';
import { DataExportForm } from '@/features/data-export/components/data-export-form';
import { ExportLeaveGuard } from '@/features/data-export/components/export-leave-guard';
import {
  cancelExport,
  clearExportFailure,
  getExportJob,
} from '@/features/data-export/lib/export-job';
import { whenLeaveAllowed } from '@/hooks/use-leave-guard';
import { downloadFile } from '@/lib/download-file';
import { fetchReportFile } from '@/lib/fetch-report';
import { httpError } from '@/test-utils/http-error';
import { renderPage } from '@/test-utils/render-page';
import en from '../../../../public/locales/en.json';

vi.mock('@/lib/download-file', () => ({ downloadFile: vi.fn() }));
vi.mock('@/lib/fetch-report', () => ({ fetchReportFile: vi.fn() }));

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

afterEach(async () => {
  cancelExport();
  await waitFor(() => expect(getExportJob().status).not.toBe('running'));
  clearExportFailure();
});

beforeEach(() => {
  vi.mocked(downloadFile).mockReset();
  vi.mocked(fetchReportFile).mockReset();
});

async function renderForm() {
  renderPage(
    <TranslatedFormMessages>
      <DataExportForm />
    </TranslatedFormMessages>,
    { queryClient: new QueryClient({ defaultOptions: { mutations: { retry: false } } }) },
  );
  await screen.findByRole('button', { name: 'Export' });
  return { user: userEvent.setup() };
}

const exportButton = () => screen.getByRole('button', { name: 'Export' });
const chips = () =>
  screen
    .queryAllByRole('button', { name: /^Remove / })
    .map((button) => button.getAttribute('aria-label'));

async function pickType(user: ReturnType<typeof userEvent.setup>, type: string) {
  await user.click(screen.getByRole('combobox', { name: /^Type/ }));
  await user.click(await screen.findByRole('option', { name: type }));
}

it('ticks every file of the picked type and keeps Export off until both are chosen', async () => {
  const { user } = await renderForm();
  expect(screen.getByRole('combobox', { name: /^Data/ })).toBeDisabled();
  expect(exportButton()).toHaveAttribute('aria-disabled', 'true');
  expect(exportButton()).toHaveAccessibleDescription(
    'Choose a type and at least one file to export.',
  );

  await pickType(user, 'Products');
  expect(chips()).toEqual([
    'Remove orderable.csv',
    'Remove orderableIdentifier.csv',
    'Remove programOrderable.csv',
    'Remove tradeItem.csv',
  ]);
  expect(exportButton()).toHaveAttribute('aria-disabled', 'false');

  await pickType(user, 'Users');
  expect(chips()).toEqual(['Remove user.csv', 'Remove roleAssignment.csv']);

  await user.click(screen.getByRole('button', { name: 'Remove user.csv' }));
  await pickType(user, 'Users');
  expect(chips()).toEqual(['Remove roleAssignment.csv']);

  await user.click(screen.getByRole('button', { name: 'Remove roleAssignment.csv' }));
  expect(exportButton()).toHaveAttribute('aria-disabled', 'true');
  await user.click(exportButton());
  expect(fetchReportFile).not.toHaveBeenCalled();
});

it('exports the chosen files once and saves the file under the name the server gives', async () => {
  let finish: (file: { blob: Blob; filename: string }) => void = () => {};
  vi.mocked(fetchReportFile).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const { user } = await renderForm();
  await pickType(user, 'Facilities');
  await user.click(exportButton());

  expect(fetchReportFile).toHaveBeenCalledTimes(1);
  expect(vi.mocked(fetchReportFile).mock.calls[0]?.slice(0, 2)).toEqual([
    '/exportData',
    { format: 'csv', data: 'facility,supportedProgram' },
  ]);
  expect(screen.getByRole('button', { name: 'Exporting' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(screen.getByRole('combobox', { name: /^Type/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeVisible();

  const blob = new Blob(['zip']);
  finish({ blob, filename: 'configuration-2026.zip' });
  await waitFor(() => expect(downloadFile).toHaveBeenCalledWith(blob, 'configuration-2026.zip'));
  expect(chips()).toEqual(['Remove facility.csv', 'Remove supportedProgram.csv']);
});

it('keeps exporting after the user leaves the page, and asks before the tab closes', async () => {
  const signals: AbortSignal[] = [];
  let finish: (file: { blob: Blob; filename: string }) => void = () => {};
  vi.mocked(fetchReportFile).mockImplementation(
    (_path, _params, options) =>
      new Promise((resolve, reject) => {
        const signal = options?.signal as AbortSignal;
        signals.push(signal);
        finish = resolve;
        signal.addEventListener('abort', () => reject(new CanceledError()));
      }),
  );
  const { user } = await renderForm();
  await pickType(user, 'Population');
  await user.click(exportButton());
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(signals[0]?.aborted).toBe(true);
  await waitFor(() => expect(exportButton()).toHaveAttribute('aria-disabled', 'false'));
  expect(exportButton()).toHaveFocus();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();

  await user.click(exportButton());
  cleanup();
  expect(signals[1]?.aborted).toBe(false);
  const closing = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(closing);
  expect(closing.defaultPrevented).toBe(true);
  render(<ExportLeaveGuard />);
  const leave = vi.fn();
  act(() => whenLeaveAllowed(leave, 'leave'));
  expect(await screen.findByText('Stop The Export?')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Keep Exporting' }));
  expect(leave).not.toHaveBeenCalled();
  expect(signals[1]?.aborted).toBe(false);

  const blob = new Blob(['zip']);
  finish({ blob, filename: 'population.zip' });
  await waitFor(() => expect(downloadFile).toHaveBeenCalledWith(blob, 'population.zip'));
  const afterwards = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(afterwards);
  expect(afterwards.defaultPrevented).toBe(false);
  whenLeaveAllowed(leave, 'leave');
  expect(leave).toHaveBeenCalledOnce();
});

it('shows the export still running when the user comes back to the page', async () => {
  let finish: (file: { blob: Blob; filename: string }) => void = () => {};
  vi.mocked(fetchReportFile).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const { user } = await renderForm();
  await pickType(user, 'Users');
  await user.click(exportButton());
  cleanup();

  renderPage(<DataExportForm />);
  expect(await screen.findByRole('button', { name: 'Exporting' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(chips()).toEqual(['Remove user.csv', 'Remove roleAssignment.csv']);
  finish({ blob: new Blob(['zip']), filename: 'users.zip' });
  await waitFor(() => expect(exportButton()).toHaveAttribute('aria-disabled', 'false'));
});

it('shows a refused export on the page and clears it when the choice changes', async () => {
  vi.mocked(fetchReportFile).mockRejectedValue(
    httpError(403, {
      messageKey: 'referenceData.error.authorization',
      message: 'You do not have the following right to perform this action: DATA_EXPORT',
    }),
  );
  const { user } = await renderForm();
  await pickType(user, 'Population');
  await user.click(exportButton());

  expect(await screen.findByText('Export Failed')).toBeVisible();
  expect(
    screen.getByText('You do not have the following right to perform this action: DATA_EXPORT'),
  ).toBeVisible();
  await pickType(user, 'Users');
  expect(screen.queryByText('Export Failed')).not.toBeInTheDocument();
});

it('says a gateway timeout is a slow export, not a lost connection', async () => {
  vi.mocked(fetchReportFile).mockRejectedValue(httpError(504));
  const { user } = await renderForm();
  await pickType(user, 'Products');
  await user.click(exportButton());

  expect(await screen.findByText('The export took too long. Try fewer files.')).toBeVisible();
});

it("shows another user nothing of the previous user's failed export", async () => {
  vi.mocked(fetchReportFile).mockRejectedValue(httpError(500, { message: 'Export broke' }));
  const owner = { referenceDataUserId: 'owner', username: 'Owner', accessToken: 'first' };
  useLoginData.getState().setLoginData(owner);
  const { user } = await renderForm();
  await pickType(user, 'Products');
  await user.click(exportButton());
  expect(await screen.findByText('Export Failed')).toBeVisible();
  cleanup();

  useLoginData.getState().setLoginData({ ...owner, referenceDataUserId: 'other' });
  await renderForm();
  expect(screen.queryByText('Export Failed')).not.toBeInTheDocument();
  expect(chips()).toEqual([]);
  useLoginData.getState().clearLoginData();
});

it('stops the export when the user agrees to leave the app', async () => {
  const signals: AbortSignal[] = [];
  vi.mocked(fetchReportFile).mockImplementation(
    (_path, _params, options) =>
      new Promise((_resolve, reject) => {
        const signal = options?.signal as AbortSignal;
        signals.push(signal);
        signal.addEventListener('abort', () => reject(new CanceledError()));
      }),
  );
  const { user } = await renderForm();
  await pickType(user, 'Users');
  await user.click(exportButton());
  cleanup();

  render(<ExportLeaveGuard />);
  const signOut = vi.fn();
  act(() => whenLeaveAllowed(signOut, 'sign-out'));
  expect(
    await screen.findByText('An export is still running. Logging out stops it.'),
  ).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Stop And Log Out' }));
  expect(signals[0]?.aborted).toBe(true);
  expect(signOut).toHaveBeenCalledOnce();
});
