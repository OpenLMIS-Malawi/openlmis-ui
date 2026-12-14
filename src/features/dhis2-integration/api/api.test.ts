import { AxiosError } from 'axios';
import { beforeEach, expect, it, vi } from 'vitest';
import {
  createConfiguration,
  fetchConfigurations,
  fetchExecution,
  fetchExecutions,
  fetchQueue,
  fetchRequest,
  fetchSchedules,
  runIntegration,
  saveSchedule,
  updateConfiguration,
} from '@/features/dhis2-integration/api/api';
import { EMPTY_CONFIGURATION } from '@/features/dhis2-integration/lib/forms';
import { client } from '@/integrations/axios';

vi.mock('@/integrations/axios', () => ({
  client: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

const basic = {
  id: 'configuration',
  name: 'Monthly Reporting',
  targetUrl: 'https://dhis2.example.invalid',
  authenticationDetails: { type: 'BASIC', username: 'operator', password: 'stored-secret' },
};
const draft = { ...EMPTY_CONFIGURATION, name: basic.name, targetUrl: basic.targetUrl };
const page = { page: 0, size: 10, sort: 'name,asc' };

beforeEach(() => {
  vi.resetAllMocks();
});

it('projects direct and nested configuration records before lists reach the query cache', async () => {
  const stored = { ...basic, targetUrl: '  https://operator:private@dhis2.example.invalid/api' };
  vi.mocked(client.get)
    .mockResolvedValueOnce({ data: { content: [stored] } })
    .mockResolvedValueOnce({
      data: { content: [{ id: 'schedule', configuration: stored }] },
    });
  const clean = {
    ...basic,
    targetUrl: 'https://dhis2.example.invalid/api',
    authenticationDetails: { type: 'BASIC' },
  };
  expect((await fetchConfigurations(page)).content).toEqual([clean]);
  expect((await fetchSchedules(page)).content[0].configuration).toEqual(clean);
});

it('creates unauthenticated configurations with empty details and omits details on update', async () => {
  vi.mocked(client.post).mockResolvedValue({ data: { ...basic, authenticationDetails: {} } });
  vi.mocked(client.put).mockResolvedValue({ data: { ...basic, authenticationDetails: null } });
  const body = { name: basic.name, targetUrl: basic.targetUrl };
  await expect(createConfiguration(draft)).resolves.toEqual({ id: basic.id, ...body });
  await updateConfiguration(basic.id, draft);
  expect(client.post).toHaveBeenCalledWith('/integrationConfigurations', {
    ...body,
    authenticationDetails: {},
  });
  expect(client.put).toHaveBeenCalledWith('/integrationConfigurations/configuration', body);
});

it('creates a Basic configuration without the inactive Bearer token', async () => {
  vi.mocked(client.post).mockResolvedValueOnce({ data: basic });
  await createConfiguration({
    ...draft,
    auth: 'BASIC',
    username: 'operator',
    password: 'new-secret',
    token: 'old-token',
  });
  expect(client.post).toHaveBeenCalledExactlyOnceWith('/integrationConfigurations', {
    name: basic.name,
    targetUrl: basic.targetUrl,
    authenticationDetails: { type: 'BASIC', username: 'operator', password: 'new-secret' },
  });
});

it('sends only active credentials and discards echoed secrets on both success and failure', async () => {
  vi.mocked(client.put).mockResolvedValueOnce({ data: basic });
  const bearer = { ...draft, auth: 'BEARER' as const, token: 'new-secret', password: 'old-secret' };
  const clean = await updateConfiguration(basic.id, bearer);
  expect(JSON.stringify(clean)).not.toContain('stored-secret');
  expect(client.put).toHaveBeenCalledWith('/integrationConfigurations/configuration', {
    name: basic.name,
    targetUrl: basic.targetUrl,
    authenticationDetails: { type: 'BEARER', token: 'new-secret' },
  });
  const failure = new AxiosError('new-secret');
  Object.assign(failure, {
    config: { data: bearer },
    request: { body: bearer },
    response: { status: 400, data: { message: 'new-secret', token: 'new-secret' } },
  });
  vi.mocked(client.put).mockRejectedValueOnce(failure);
  const error = await updateConfiguration(basic.id, bearer).catch((error: AxiosError) => error);
  expect(error).toBeInstanceOf(AxiosError);
  expect(error).not.toHaveProperty('config');
  expect(error).not.toHaveProperty('request');
  expect(error).toMatchObject({ response: { status: 400, data: undefined } });
});

it('strips request and response data from log read failures while retaining status', async () => {
  const failure = Object.assign(new AxiosError('private response'), {
    config: { headers: { Authorization: 'private token' } },
    request: { body: 'private body' },
    response: { status: 403, data: { message: 'private response' } },
  });
  vi.mocked(client.get).mockRejectedValue(failure);
  for (const read of [
    () => fetchQueue(),
    () => fetchExecutions(page),
    () => fetchExecution('id'),
    () => fetchRequest('id'),
  ]) {
    const request: Promise<unknown> = read();
    const error = await request.catch((error: AxiosError) => error);
    expect(error).toBeInstanceOf(AxiosError);
    expect(error).not.toHaveProperty('config');
    expect(error).not.toHaveProperty('request');
    expect(error).toMatchObject({ response: { status: 403, data: undefined } });
    expect(String(error)).not.toContain('private');
  }
});

it('posts only the schedule configuration ID and enqueues with period and optional description', async () => {
  vi.mocked(client.post).mockResolvedValue({ status: 202 });
  await saveSchedule('new', {
    configurationId: 'configuration',
    programId: '',
    description: '   ',
    schedule: { frequency: 'monthly', time: '23:30', dayOfMonth: '31', weekday: '0', cron: '' },
  });
  await runIntegration('schedule', 'period', ' Test run ');
  await runIntegration('schedule', 'period', '');
  expect(client.post).toHaveBeenNthCalledWith(1, '/integrationProgramSchedules', {
    configuration: { id: 'configuration' },
    cronExpression: '0 30 23 31 * *',
    description: null,
    programId: null,
  });
  expect(client.post).toHaveBeenNthCalledWith(2, '/integrationExecutions', {
    integrationId: 'schedule',
    periodId: 'period',
    description: 'Test run',
  });
  expect(client.post).toHaveBeenNthCalledWith(3, '/integrationExecutions', {
    integrationId: 'schedule',
    periodId: 'period',
  });
});

it('removes URL logins from execution history and response detail', async () => {
  const execution = {
    id: 'log',
    targetUrl: '  https://operator:private@dhis2.example.invalid/api',
  };
  vi.mocked(client.get)
    .mockResolvedValueOnce({ data: { content: [execution] } })
    .mockResolvedValueOnce({ data: execution });
  const clean = { ...execution, targetUrl: 'https://dhis2.example.invalid/api' };
  expect([(await fetchExecutions(page)).content[0], await fetchExecution('log')]).toEqual([
    clean,
    clean,
  ]);
});
