import { infiniteQueryOptions, type QueryClient, queryOptions } from '@tanstack/react-query';
import {
  fetchActorsByIds,
  fetchConfiguration,
  fetchConfigurationChoices,
  fetchConfigurations,
  fetchExecution,
  fetchExecutions,
  fetchPeriodPage,
  fetchPeriodsByIds,
  fetchQueue,
  fetchSchedule,
  fetchSchedules,
} from '@/features/dhis2-integration/api/api';
import type { ListParams } from '@/features/dhis2-integration/lib/types';
import { queryKeys } from '@/lib/key-factory';

const keys = queryKeys.dhis2;
export const queueKey = [...keys.all, 'queue'] as const;
export const historyKey = [...keys.all, 'history'] as const;
export const configurationKey = [...keys.all, 'configuration'] as const;
export const scheduleKey = [...keys.all, 'schedule'] as const;

export const queueOptions = () =>
  queryOptions({ queryKey: queueKey, queryFn: ({ signal }) => fetchQueue(signal) });

export const historyOptions = (params: ListParams) =>
  queryOptions({
    queryKey: [...historyKey, 'page', params],
    queryFn: ({ signal }) => fetchExecutions(params, signal),
  });

export const executionOptions = (id: string) =>
  queryOptions({
    queryKey: [...historyKey, 'detail', id],
    queryFn: ({ signal }) => fetchExecution(id, signal),
  });

export const configurationsOptions = (params: ListParams) =>
  queryOptions({
    queryKey: [...configurationKey, 'page', params],
    queryFn: ({ signal }) => fetchConfigurations(params, signal),
  });

export const configurationOptions = (id: string, opening: number) =>
  queryOptions({
    queryKey: [...configurationKey, 'detail', id, opening],
    queryFn: ({ signal }) => fetchConfiguration(id, signal),
    gcTime: 0,
    retry: false,
  });

export const configurationChoicesOptions = () =>
  queryOptions({
    queryKey: [...configurationKey, 'choices'],
    queryFn: ({ signal }) => fetchConfigurationChoices(signal),
  });

export const schedulesOptions = (params: ListParams) =>
  queryOptions({
    queryKey: [...scheduleKey, 'page', params],
    queryFn: ({ signal }) => fetchSchedules(params, signal),
  });

export const scheduleOptions = (id: string, opening: number) =>
  queryOptions({
    queryKey: [...scheduleKey, 'detail', id, opening],
    queryFn: ({ signal }) => fetchSchedule(id, signal),
    gcTime: 0,
    retry: false,
  });

export const periodPickerOptions = () =>
  infiniteQueryOptions({
    queryKey: [...keys.all, 'period-picker'],
    queryFn: ({ pageParam, signal }) => fetchPeriodPage(pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: ({ number, totalPages }) =>
      number + 1 < totalPages ? number + 1 : undefined,
  });

export const displayedPeriodsOptions = (ids: string[]) =>
  queryOptions({
    queryKey: [...keys.all, 'period-labels', ids],
    queryFn: ({ signal }) => fetchPeriodsByIds(ids, signal),
    enabled: ids.length > 0,
  });

export const displayedActorsOptions = (ids: string[]) =>
  queryOptions({
    queryKey: [...keys.all, 'actor-labels', ids],
    queryFn: ({ signal }) => fetchActorsByIds(ids, signal),
    enabled: ids.length > 0,
    retry: false,
  });

export async function refreshLogs(client: QueryClient) {
  await Promise.all([
    client.invalidateQueries({ queryKey: queueKey }),
    client.invalidateQueries({ queryKey: historyKey }),
  ]);
}
