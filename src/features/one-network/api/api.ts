import type { OneNetworkStatus } from '@/features/one-network/lib/types';
import { client } from '@/integrations/axios';

const INTEGRATION_TIMEOUT = 300_000;

export async function fetchOneNetworkStatus(signal?: AbortSignal) {
  const { data } = await client.get<OneNetworkStatus>('/integration/status', { signal });
  return data;
}

export async function setOneNetworkEnabled(enabled: boolean) {
  await client.put(enabled ? '/integration/enable' : '/integration/disable', undefined, {
    timeout: INTEGRATION_TIMEOUT,
  });
}
