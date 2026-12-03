import { queryOptions } from '@tanstack/react-query';
import { fetchOneNetworkStatus } from '@/features/one-network/api/api';
import { queryKeys } from '@/lib/key-factory';

export const oneNetworkStatusOptions = () =>
  queryOptions({
    queryKey: queryKeys.oneNetwork.status,
    queryFn: ({ signal }) => fetchOneNetworkStatus(signal),
  });
