import {
  facilityOperatorsOptions,
  facilityTypesOptions,
  geographicZonesOptions,
  programsOptions,
} from '@/features/reference-data/api/queries';

export const FACILITY_EDITOR_LOOKUPS = {
  types: facilityTypesOptions({ active: true }),
  zones: geographicZonesOptions(),
  operators: facilityOperatorsOptions(),
  programs: programsOptions(),
};
