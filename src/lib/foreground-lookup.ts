import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { AxiosRequestConfig } from 'axios';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';

// Lookups that rarely change, so one fetch serves every screen for a while.
export const LOOKUP_STALE_TIME = 10 * 60 * 1000;

export async function seedForegroundLookup<T>(
  client: QueryClient,
  key: QueryKey,
  read: () => Promise<T>,
  config?: AxiosRequestConfig,
) {
  const scope = getSessionScope();
  const data = await read();
  assertSessionScope(scope);
  if (
    config?.backgroundDownload &&
    !config.signal?.aborted &&
    client.getQueryData<T>(key) === undefined
  )
    client.setQueryData<T>(key, data);
  return data;
}
