import type { ParseKeys } from 'i18next';

type ExportType = {
  value: string;
  labelKey: ParseKeys;
  /** Server data names, sent without `.csv`; legacy lists them in this order. */
  files: readonly string[];
};

export const EXPORT_TYPES = [
  {
    value: 'Product',
    labelKey: 'data-export.type.products',
    files: ['orderable', 'orderableIdentifier', 'programOrderable', 'tradeItem'],
  },
  {
    value: 'Facility',
    labelKey: 'data-export.type.facilities',
    files: ['facility', 'supportedProgram'],
  },
  { value: 'Population', labelKey: 'data-export.type.population', files: ['geographicZone'] },
  { value: 'User', labelKey: 'data-export.type.users', files: ['user', 'roleAssignment'] },
] as const satisfies readonly ExportType[];

export const filesOf = (type: string): readonly string[] =>
  EXPORT_TYPES.find((option) => option.value === type)?.files ?? [];

export const EXPORT_FILENAME = 'OLMIS_configuration_data.zip';
