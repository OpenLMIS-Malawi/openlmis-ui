import { type QueryClient, useSuspenseQueries } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  minimalFacilitiesOptions,
  userProgramsOptions,
  userRecordOptions,
} from '@/features/reference-data/api/queries';
import type { MinimalFacility } from '@/features/reference-data/lib/types';
import {
  type FacilityProgramSources,
  facilityProgramOptions,
} from '@/lib/facility-program-selection';
import type { ProgramGrant } from '@/lib/permissions';

const sourceQueries = (userId: string) =>
  [userRecordOptions(userId), userProgramsOptions(userId), minimalFacilitiesOptions()] as const;

function buildOptions(
  sources: FacilityProgramSources & { facilities: readonly MinimalFacility[] },
  activeFacilitiesOnly: boolean,
) {
  return facilityProgramOptions({
    ...sources,
    facilities: activeFacilitiesOnly
      ? sources.facilities.filter(
          (facility) => facility.active !== false || facility.id === sources.homeFacilityId,
        )
      : sources.facilities,
  });
}

export function cachedFacilityProgramOptions(
  queryClient: QueryClient,
  userId: string,
  grants: readonly ProgramGrant[],
  activeFacilitiesOnly = false,
) {
  const [userQuery, programQuery, facilityQuery] = sourceQueries(userId);
  const user = queryClient.getQueryData(userQuery.queryKey);
  const programs = queryClient.getQueryData(programQuery.queryKey);
  const facilities = queryClient.getQueryData(facilityQuery.queryKey);
  if (!user || !programs || !facilities) return undefined;
  return buildOptions(
    { homeFacilityId: user.homeFacilityId, programs, facilities, grants },
    activeFacilitiesOnly,
  );
}

/** The picker's options for one right, from the same four reads legacy makes; suspends until they load. */
export function useFacilityProgramOptions(
  userId: string,
  grants: readonly ProgramGrant[],
  activeFacilitiesOnly = false,
) {
  const [user, programs, facilities] = useSuspenseQueries({ queries: sourceQueries(userId) });
  return useMemo(
    () =>
      buildOptions(
        {
          homeFacilityId: user.data.homeFacilityId,
          programs: programs.data,
          facilities: facilities.data,
          grants,
        },
        activeFacilitiesOnly,
      ),
    [user.data.homeFacilityId, programs.data, facilities.data, grants, activeFacilitiesOnly],
  );
}

/** Starts the picker's reads without waiting; a failed one shows in the picker with a retry. */
export function prefetchFacilityProgramOptions(queryClient: QueryClient, userId: string) {
  const [user, programs, facilities] = sourceQueries(userId);
  queryClient.prefetchQuery(user);
  queryClient.prefetchQuery(programs);
  queryClient.prefetchQuery(facilities);
}
