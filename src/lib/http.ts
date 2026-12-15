import { AxiosError, isAxiosError } from 'axios';
import { client } from '@/integrations/axios';
import { isChunkLoadError } from '@/lib/chunk-load';
import { LocalDataUnavailableError } from '@/lib/local-data-unavailable-error';
import { isOnline } from '@/lib/online';

export const isNotFound = (error: unknown) => isAxiosError(error) && error.response?.status === 404;

export const isRefused = (error: unknown) => isAxiosError(error) && error.response?.status === 403;

export const isConflict = (error: unknown) => isAxiosError(error) && error.response?.status === 409;

export const isOfflineError = (error: unknown) =>
  error instanceof LocalDataUnavailableError ||
  (isChunkLoadError(error) && !isOnline()) ||
  (isAxiosError(error) && !error.response && error.code !== AxiosError.ECONNABORTED);

export function isAccessFallbackError(error: unknown) {
  if (!isAxiosError(error)) return false;
  if (!error.response) return error.code !== AxiosError.ERR_CANCELED;
  const { status, data } = error.response;
  const serviceError = typeof data === 'object' && data !== null;
  return [502, 503, 504].includes(status) && !serviceError;
}

export const isUnauthorized = (error: unknown) =>
  isAxiosError(error) && error.response?.status === 401;

/** A record that may not exist yet, such as a user's contact details; missing is null, not an error. */
export async function getIfExists<T>(url: string): Promise<T | null> {
  try {
    const { data } = await client.get<T>(url);
    return data;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}
