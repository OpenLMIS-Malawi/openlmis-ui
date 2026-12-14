import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  type AnyRouter,
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { createInstance } from 'i18next';
import ICU from 'i18next-icu';
import { I18nextProvider } from 'react-i18next';
import { toast } from 'sonner';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TranslatedFormMessages } from '@/components/i18n/translated-form-messages';
import { permissionsOptions } from '@/features/auth/api/queries';
import { useLoginData } from '@/features/auth/store/login-data';
import { CONFIGURATION_IN_USE } from '@/features/dhis2-integration/api/api';
import { historyOptions, queueOptions } from '@/features/dhis2-integration/api/queries';
import { deploymentTimeZoneOptions } from '@/features/reference-data/api/queries';
import { client } from '@/integrations/axios';
import { parsePermissions } from '@/lib/permissions';
import { RIGHTS } from '@/lib/rights';
import { Route } from '@/routes/(protected)/_protected.administration.dhis2-integration';
import en from '../../../public/locales/en.json';

const id = (number: number) => `0a3bea24-cc29-4df7-a9b2-${String(number).padStart(12, '0')}`;
const CONFIG = '/integrationConfigurations';
const SCHEDULE = '/integrationProgramSchedules';
const EXECUTION = '/integrationExecutions';
const QUEUE = '/integrationExecutionQueue';
const CONFIG_ID = id(1);
const SCHEDULE_ID = id(2);
const PERIOD_ID = id(3);
const manualId = id(5);
const scheduledId = id(6);
const config = {
  id: CONFIG_ID,
  name: 'Monthly Reporting',
  targetUrl: 'https://dhis2.example.invalid',
  authenticationDetails: { type: 'BASIC', username: 'operator', password: 'stored-secret' },
};
const schedule = {
  id: SCHEDULE_ID,
  description: 'Monthly report',
  cronExpression: '0 30 23 31 * *',
  configuration: config,
};
const manual = {
  id: manualId,
  userId: manualId,
  manualExecution: true,
  description: 'Manual import',
  endDate: '2026-09-10T09:00:00Z',
  status: 'SUCCESS',
  response: { statusCode: 202, body: '' },
};
const scheduled = {
  id: scheduledId,
  manualExecution: false,
  description: 'Scheduled import',
  status: 'STARTED',
};
const page = <Row,>(content: Row[], number = 0, totalPages = 1) => ({
  content,
  number,
  totalPages,
  totalElements: content.length,
  size: 10,
});
const history = historyOptions({ page: 0, size: 10, sort: 'startDate,desc' });

let queue: { executionTime: string; description: string }[] = [];
let configuration: typeof config | Omit<typeof config, 'authenticationDetails'>;
let get: ReturnType<typeof mockReads>;

function mockReads() {
  return vi.spyOn(client, 'get').mockImplementation(async (path, request) => {
    switch (path) {
      case CONFIG:
        return { data: page([configuration]) };
      case `${CONFIG}/${CONFIG_ID}`:
        return { data: configuration };
      case SCHEDULE:
        return { data: page([schedule]) };
      case `${SCHEDULE}/${SCHEDULE_ID}`:
        return { data: schedule };
      case EXECUTION:
        return { data: page([manual, scheduled]) };
      case `${EXECUTION}/${manualId}`:
        return { data: { ...manual, userId: id(7), startDate: '2026-09-10T08:30:00Z' } };
      case `${EXECUTION}/${scheduledId}`:
        return { data: scheduled };
      case QUEUE:
        return { data: queue };
      case '/programs':
        return { data: [] };
      case '/processingPeriods':
        return {
          data:
            (request?.params as { page?: number } | undefined)?.page === 0
              ? page(
                  [{ id: id(4), name: 'October', startDate: '2026-10-01', endDate: '2026-10-31' }],
                  0,
                  2,
                )
              : page(
                  [
                    {
                      id: PERIOD_ID,
                      name: 'September',
                      startDate: '2026-09-01',
                      endDate: '2026-09-30',
                    },
                  ],
                  1,
                  2,
                ),
        };
      default:
        throw new Error(`Unexpected fixture read for ${path}`);
    }
  });
}

function failure(status: number, messageKey?: string) {
  return Object.assign(new AxiosError('Refused'), {
    response: { status, data: { messageKey, message: 'echoed-secret' } },
  });
}

beforeEach(() => {
  HTMLElement.prototype.getAnimations ??= () => [];
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  useLoginData.getState().setLoginData({
    referenceDataUserId: 'admin',
    username: 'admin',
    accessToken: 'fixture-token',
  });
  queue = [];
  configuration = config;
  get = mockReads();
  vi.spyOn(client, 'post').mockRejectedValue(new Error('Unexpected fixture POST'));
  vi.spyOn(client, 'put').mockRejectedValue(new Error('Unexpected fixture PUT'));
  vi.spyOn(client, 'delete').mockRejectedValue(new Error('Unexpected fixture DELETE'));
});

afterEach(() => {
  cleanup();
  useLoginData.getState().clearLoginData();
});

async function renderDhis2(search = '', rights: string[] = [RIGHTS.dhis2Management]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  queryClient.setQueryData(permissionsOptions('admin').queryKey, parsePermissions(rights));
  queryClient.setQueryData(deploymentTimeZoneOptions().queryKey, { zone: 'UTC', read: true });
  const root = createRootRouteWithContext<{ queryClient: QueryClient }>()();
  const group = createRoute({ getParentRoute: () => root, id: '(protected)' });
  const layout = createRoute({ getParentRoute: () => group, id: '_protected' });
  const route = createRoute({
    getParentRoute: () => layout,
    path: 'administration/dhis2-integration',
    staticData: Route.options.staticData,
    validateSearch: Route.options.validateSearch,
    loader: Route.options.loader as never,
    loaderDeps: Route.options.loaderDeps as never,
    component: Route.options.component,
    errorComponent: () => <p>Access Denied</p>,
  });
  const router = createRouter({
    routeTree: root.addChildren([
      group.addChildren([layout.addChildren([route] as never)] as never),
    ] as never),
    context: { queryClient },
    history: createMemoryHistory({
      initialEntries: [`/administration/dhis2-integration${search}`],
    }),
  } as never) as AnyRouter;
  const i18n = createInstance();
  await i18n.use(ICU).init({
    lng: 'en',
    resources: { en: { translation: en } },
    keySeparator: false,
    nsSeparator: false,
  });
  const prefetch = vi.spyOn(queryClient, 'prefetchQuery');
  await router.load();
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <TranslatedFormMessages>
          <RouterProvider router={router} />
        </TranslatedFormMessages>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return { router, queryClient, prefetch };
}

it('shows empty values on queued execution cards', async () => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(480);
  queue = [{ executionTime: '2026-09-10T09:00:00Z', description: '' }];
  const { prefetch } = await renderDhis2();
  expect(prefetch).toHaveBeenCalledWith(
    expect.objectContaining({ queryKey: deploymentTimeZoneOptions().queryKey }),
  );
  const section = await screen.findByRole('region', { name: 'Execution Queue' });
  await within(section).findByText('System');
  const item = await within(section).findByRole('listitem');
  expect(within(item).getAllByText('-')).toHaveLength(2);
});

it('denies a direct link before making a DHIS2 read when the user lacks the right', async () => {
  await renderDhis2('?tab=configuration', [RIGHTS.usersManage]);
  expect(await screen.findByText('Access Denied')).toBeVisible();
  expect(get).not.toHaveBeenCalled();
});

it('closes a refused delete and shows the configuration-in-use toast', async () => {
  const errorToast = vi.spyOn(toast, 'error');
  vi.mocked(client.delete).mockRejectedValueOnce(failure(400, CONFIGURATION_IN_USE));
  await renderDhis2(`?tab=configuration&delete=${CONFIG_ID}`);
  const dialog = within(await screen.findByRole('alertdialog', { name: 'Delete Configuration?' }));
  await dialog.findByText(/Delete Monthly Reporting/);
  await userEvent.click(dialog.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(errorToast).toHaveBeenCalledWith('Configuration In Use', {
    description: 'Delete or change the schedules that use this configuration first.',
  });
  expect(get.mock.calls.map(([url]) => url)).not.toContain(QUEUE);
});

it('flags a stored URL login on opening and blocks saving until it is removed', async () => {
  const user = userEvent.setup();
  const targetUrl = 'https://operator:secret@example.invalid';
  configuration = { ...config, targetUrl };
  await renderDhis2(`?tab=configuration&edit=${CONFIG_ID}`);
  const input = await screen.findByDisplayValue(targetUrl);
  expect(
    screen.getByText('Remove the login from the URL and use the authentication fields instead.'),
  ).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(input).toHaveValue(targetUrl);
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(client.put).not.toHaveBeenCalled();

  vi.mocked(client.put).mockResolvedValueOnce({ data: config });
  await user.clear(input);
  await user.paste(config.targetUrl);
  expect(input).not.toHaveAttribute('aria-invalid', 'true');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(client.put).toHaveBeenCalledWith(
      `${CONFIG}/${CONFIG_ID}`,
      expect.objectContaining({ targetUrl: config.targetUrl }),
    ),
  );
});

it('explains how to recover when the saved password is missing and skips the write', async () => {
  await renderDhis2(`?tab=configuration&edit=${CONFIG_ID}`);
  await screen.findByLabelText('Password', { exact: false, selector: 'input' });
  configuration = {
    ...config,
    authenticationDetails: { ...config.authenticationDetails, password: '' },
  };
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(
    await screen.findByText('Enter the password again because the saved password is unavailable.'),
  ).toBeVisible();
  expect(client.put).not.toHaveBeenCalled();
});

it('leaves the password empty and uses the latest password only when saving', async () => {
  const { queryClient } = await renderDhis2(`?tab=configuration&edit=${CONFIG_ID}`);
  const password = await screen.findByLabelText('Password', { exact: false, selector: 'input' });
  expect(password).toHaveValue('');
  const authenticationDetails = { ...config.authenticationDetails, password: 'rotated-secret' };
  configuration = { ...config, authenticationDetails };
  vi.mocked(client.put).mockResolvedValueOnce({ data: configuration });
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(client.put).toHaveBeenCalledWith(`${CONFIG}/${CONFIG_ID}`, {
    name: config.name,
    targetUrl: config.targetUrl,
    authenticationDetails,
  });
  expect(
    JSON.stringify(
      queryClient
        .getMutationCache()
        .getAll()
        .map((m) => m.state),
    ),
  ).not.toContain('rotated-secret');
});

it('keeps entered and echoed credentials out of caches, then reopens and saves a no-auth record', async () => {
  const { router, queryClient } = await renderDhis2(`?tab=configuration&edit=${CONFIG_ID}`);
  const user = userEvent.setup();
  const password = await screen.findByLabelText('Password', { exact: false, selector: 'input' });
  const dialog = within(screen.getByRole('dialog', { name: 'Edit Configuration' }));
  expect(password).toHaveValue('');
  await user.type(password, 'replacement-secret');
  vi.mocked(client.put).mockRejectedValueOnce(failure(400));
  await user.click(dialog.getByRole('button', { name: 'Save' }));
  await dialog.findByText('Could Not Save Changes');
  const snapshot = () =>
    JSON.stringify({
      mutations: queryClient
        .getMutationCache()
        .getAll()
        .map(({ state }) => state),
      queries: queryClient
        .getQueryCache()
        .getAll()
        .map(({ state }) => state),
      search: router.state.location.search,
    });
  expect(snapshot()).not.toMatch(/stored-secret|replacement-secret|new-token|echoed-secret/);

  expect(dialog.queryByRole('radio', { name: 'None' })).toBeNull();
  await user.click(dialog.getByRole('radio', { name: 'Bearer' }));
  await user.click(dialog.getByRole('button', { name: 'Save' }));
  await dialog.findByText('Enter a token.');
  expect(client.put).toHaveBeenCalledTimes(1);
  await user.type(dialog.getByLabelText('Token', { exact: false, selector: 'input' }), 'new-token');
  vi.mocked(client.put).mockResolvedValueOnce({ data: config });
  await user.click(dialog.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Edit Configuration' })).toBeNull(),
  );
  expect(client.put).toHaveBeenCalledTimes(2);
  expect(snapshot()).not.toMatch(/stored-secret|replacement-secret|new-token|echoed-secret/);

  const noAuthBody = { name: config.name, targetUrl: config.targetUrl };
  configuration = { ...noAuthBody, id: CONFIG_ID };
  vi.mocked(client.put).mockResolvedValueOnce({ data: configuration });
  await waitFor(() => expect(router.state.location.search.edit).toBeUndefined());
  await act(async () => {
    await router.navigate({ to: '.', search: { tab: 'configuration', edit: CONFIG_ID } });
  });
  expect(await screen.findByRole('radio', { name: 'None' })).toBeChecked();
  const reopened = within(screen.getByRole('dialog', { name: 'Edit Configuration' }));
  await user.click(reopened.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(client.put).toHaveBeenCalledTimes(3));
});

it('queues the chosen older period once, then switches to Logs and refreshes both lists', async () => {
  const success = vi.spyOn(toast, 'success');
  vi.mocked(client.post).mockResolvedValueOnce({ status: 202 });
  const { router, queryClient } = await renderDhis2(`?tab=schedule&run=${SCHEDULE_ID}`);
  queryClient.setQueryData(queueOptions().queryKey, []);
  queryClient.setQueryData(history.queryKey, page([]));
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Load More Periods' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Run Integration' }));
  const field = dialog.getByRole('combobox', { name: /Period/ });
  await user.type(field, 'September');
  await user.click(await screen.findByRole('option', { name: /September/ }));
  await user.click(dialog.getByRole('button', { name: 'Run' }));
  await screen.findByRole('heading', { name: 'Execution History' });
  expect(router.state.location.search.tab).toBeUndefined();
  expect(router.state.location.search.run).toBeUndefined();
  expect(client.post).toHaveBeenCalledExactlyOnceWith(EXECUTION, {
    integrationId: SCHEDULE_ID,
    periodId: PERIOD_ID,
  });
  expect(success).toHaveBeenCalledWith('Integration Queued', {
    description: 'The integration run was queued. Its progress appears in Logs.',
  });
  await waitFor(() => {
    expect(get.mock.calls.map(([url]) => url)).toEqual(expect.arrayContaining([QUEUE, EXECUTION]));
  });
});

it('keeps a missing history start date blank and gates request and response actions', async () => {
  const { router } = await renderDhis2();
  const manualRow = within(await screen.findByRole('row', { name: /Manual import/ }));
  expect(manualRow.getAllByRole('cell')[0]).toBeEmptyDOMElement();
  expect(manualRow.getByText('Manual Execution')).toBeVisible();
  expect(manualRow.getByRole('button', { name: 'Download Request' })).toBeEnabled();
  const scheduledRow = within(screen.getByRole('row', { name: /Scheduled import/ }));
  expect(scheduledRow.getByText('System')).toBeVisible();
  expect(scheduledRow.queryByRole('button', { name: 'Download Request' })).toBeNull();
  expect(scheduledRow.queryByRole('button', { name: 'Show Response' })).toBeNull();
  await userEvent.click(manualRow.getByRole('button', { name: 'Show Response' }));
  expect(await screen.findByText('The response body is empty.')).toBeVisible();
  expect(screen.getByText('202 Accepted')).toBeVisible();
  expect(get.mock.calls.map(([url]) => url)).not.toContain('/users');

  await act(async () => {
    await router.navigate({ to: '.', search: { response: scheduledId } });
  });
  expect(await screen.findByText('No response is available for this execution.')).toBeVisible();
});
