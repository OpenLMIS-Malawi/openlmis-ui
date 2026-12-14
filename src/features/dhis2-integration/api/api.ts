import { AxiosError, isAxiosError } from 'axios';
import {
  type ConfigurationValues,
  configurationBody,
  type ScheduleValues,
  scheduleBody,
} from '@/features/dhis2-integration/lib/forms';
import type {
  Configuration,
  ConfigurationDetail,
  Execution,
  ListParams,
  QueueEntry,
  Schedule,
} from '@/features/dhis2-integration/lib/types';
import type { ProcessingPeriod } from '@/features/reference-data/lib/types';
import { client } from '@/integrations/axios';
import { SessionEndedError } from '@/lib/session-scope';
import type { Page } from '@/lib/types';

const CONFIGURATIONS = '/integrationConfigurations';
const SCHEDULES = '/integrationProgramSchedules';
const EXECUTIONS = '/integrationExecutions';
const PERIODS = '/processingPeriods';
const PAGE_SIZE = 50;
const BATCH_SIZE = 100;

export const CONFIGURATION_FIELD_ERRORS = {
  'integration.dhis2.error.configuration.name.duplicated': {
    field: 'name',
    key: 'dhis2.validation.name-duplicate',
  },
  'integration.dhis2.error.configuration.targetUrl.duplicated': {
    field: 'targetUrl',
    key: 'dhis2.validation.url-duplicate',
  },
  'integration.dhis2.error.targetUrl.invalid': { field: 'targetUrl', key: 'dhis2.validation.url' },
} as const;

export const CONFIGURATION_IN_USE = 'integration.dhis2.error.configuration.used';
const SAFE_REFUSALS = new Set([
  CONFIGURATION_IN_USE,
  'integration.dhis2.error.configuration.notFound',
  'integration.dhis2.error.integration.notFound',
  'integration.dhis2.error.cronExpression.invalid',
]);

function sanitizedIntegrationError(error: unknown) {
  if (error instanceof SessionEndedError) return error;
  if (!isAxiosError(error)) return new Error('Integration request failed');
  const { status, code, response } = error;
  const safe = new AxiosError('Integration request failed', code);
  const messageKey: unknown = response?.data?.messageKey;
  const safeKey =
    typeof messageKey === 'string' &&
    (Object.hasOwn(CONFIGURATION_FIELD_ERRORS, messageKey) || SAFE_REFUSALS.has(messageKey))
      ? messageKey
      : undefined;
  if (response) {
    // Preserve status and allowlisted refusal keys without the Axios request or raw response.
    safe.response = {
      status: response.status,
      data: safeKey ? { messageKey: safeKey } : undefined,
    } as typeof response;
  }
  safe.status = status;
  return safe;
}

async function integrationRequest<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error) {
    throw sanitizedIntegrationError(error);
  }
}

function configurationSummary({
  id,
  name,
  targetUrl,
  authenticationDetails,
}: ConfigurationDetail): Configuration {
  const type = authenticationDetails?.type;
  const summary = { id, name, targetUrl: targetUrl.replace(/^(https?:\/\/)[^/?#]*@/i, '$1') };
  return type === 'BASIC' || type === 'BEARER'
    ? { ...summary, authenticationDetails: { type } }
    : summary;
}

export function fetchConfigurations(params: ListParams, signal?: AbortSignal) {
  return integrationRequest(async () => {
    const { data } = await client.get<Page<ConfigurationDetail>>(CONFIGURATIONS, {
      params,
      signal,
    });
    return { ...data, content: data.content.map(configurationSummary) };
  });
}

export function fetchConfigurationDetail(id: string, signal?: AbortSignal) {
  return integrationRequest(async () => {
    const { data } = await client.get<ConfigurationDetail>(`${CONFIGURATIONS}/${id}`, { signal });
    return data;
  });
}

export async function fetchConfiguration(id: string, signal?: AbortSignal) {
  return configurationSummary(await fetchConfigurationDetail(id, signal));
}

export function createConfiguration(values: ConfigurationValues) {
  return integrationRequest(async () => {
    const { data } = await client.post<ConfigurationDetail>(
      CONFIGURATIONS,
      configurationBody(values, true),
    );
    return configurationSummary(data);
  });
}

export function updateConfiguration(id: string, values: ConfigurationValues) {
  return integrationRequest(async () => {
    const { data } = await client.put<ConfigurationDetail>(
      `${CONFIGURATIONS}/${id}`,
      configurationBody(values, false),
    );
    return configurationSummary({ ...data, id });
  });
}

export function deleteConfiguration(id: string) {
  return integrationRequest(async () => {
    await client.delete(`${CONFIGURATIONS}/${id}`);
  });
}

type ScheduleDto = Omit<Schedule, 'configuration'> & { configuration: ConfigurationDetail };

function scheduleSummary(schedule: ScheduleDto): Schedule {
  const { id, programId, description, cronExpression, configuration } = schedule;
  return {
    id,
    programId,
    description,
    cronExpression,
    configuration: configurationSummary(configuration),
  };
}

export function fetchSchedules(params: ListParams, signal?: AbortSignal) {
  return integrationRequest(async () => {
    const { data } = await client.get<Page<ScheduleDto>>(SCHEDULES, { params, signal });
    return { ...data, content: data.content.map(scheduleSummary) };
  });
}

export function fetchSchedule(id: string, signal?: AbortSignal) {
  return integrationRequest(async () => {
    const { data } = await client.get<ScheduleDto>(`${SCHEDULES}/${id}`, { signal });
    return scheduleSummary(data);
  });
}

export function saveSchedule(id: string, values: ScheduleValues) {
  return integrationRequest(async () => {
    const body = scheduleBody(values);
    if (id === 'new') await client.post(SCHEDULES, body);
    else await client.put(`${SCHEDULES}/${id}`, body);
  });
}

export function deleteSchedule(id: string) {
  return integrationRequest(async () => {
    await client.delete(`${SCHEDULES}/${id}`);
  });
}

export function fetchQueue(signal?: AbortSignal) {
  return integrationRequest(async () => {
    const { data } = await client.get<QueueEntry[]>('/integrationExecutionQueue', { signal });
    return data.toSorted((a, b) => Date.parse(a.executionTime) - Date.parse(b.executionTime));
  });
}

export function fetchExecutions(params: ListParams, signal?: AbortSignal) {
  return integrationRequest(async () => {
    const { data } = await client.get<Page<Execution>>(EXECUTIONS, { params, signal });
    return data;
  });
}

export function fetchExecution(id: string, signal?: AbortSignal) {
  return integrationRequest(async () => {
    const { data } = await client.get<Execution>(`${EXECUTIONS}/${id}`, { signal });
    return data;
  });
}

export function fetchRequest(id: string) {
  return integrationRequest(async () => {
    const { data } = await client.get<Blob>(`${EXECUTIONS}/${id}/request`, {
      responseType: 'blob',
    });
    return data;
  });
}

export async function runIntegration(integrationId: string, periodId: string, description: string) {
  const text = description.trim();
  const { status } = await client.post(EXECUTIONS, {
    integrationId,
    periodId,
    ...(text && { description: text }),
  });
  if (status !== 202)
    throw new AxiosError('Integration acceptance was not confirmed', AxiosError.ERR_BAD_RESPONSE);
}

export async function fetchPeriodPage(page: number, signal?: AbortSignal) {
  const { data } = await client.get<Page<ProcessingPeriod>>(PERIODS, {
    params: { page, size: PAGE_SIZE, sort: 'startDate,desc' },
    signal,
  });
  return data;
}

async function fetchByIds<T>(url: string, ids: string[], signal: AbortSignal) {
  const batches = [];
  for (let start = 0; start < ids.length; start += BATCH_SIZE) {
    batches.push(ids.slice(start, start + BATCH_SIZE));
  }
  const pages = await Promise.all(
    batches.map(async (id) => {
      const rows: T[] = [];
      let page = 0;
      let totalPages: number;
      do {
        const { data } = await client.get<Page<T>>(url, {
          params: { id, page, size: BATCH_SIZE },
          paramsSerializer: { indexes: null },
          signal,
        });
        rows.push(...data.content);
        totalPages = data.totalPages;
        page += 1;
      } while (page < totalPages);
      return rows;
    }),
  );
  return pages.flat();
}

export type Actor = { id: string; firstName?: string; lastName?: string };

export const fetchPeriodsByIds = (ids: string[], signal: AbortSignal) =>
  fetchByIds<ProcessingPeriod>(PERIODS, ids, signal);

export const fetchActorsByIds = (ids: string[], signal: AbortSignal) =>
  fetchByIds<Actor>('/users', ids, signal);

export async function fetchConfigurationChoices(signal: AbortSignal) {
  const rows: Configuration[] = [];
  let page = 0;
  let totalPages: number;
  do {
    const result = await fetchConfigurations({ page, size: BATCH_SIZE, sort: 'name,asc' }, signal);
    rows.push(...result.content);
    totalPages = result.totalPages;
    page += 1;
  } while (page < totalPages);
  return rows.map(({ id, name }) => ({ value: id, label: name }));
}
