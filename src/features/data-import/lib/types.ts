import type { ParseKeys } from 'i18next';
import { z } from 'zod';
import { getDataImportMaxBytes } from '@/lib/runtime-config';

type ImportType = {
  value: string;
  labelKey: ParseKeys;
  /** CSV files the server imports for this type; legacy lists them in this order. */
  files: readonly string[];
};

export const IMPORT_TYPES = [
  {
    value: 'Product',
    labelKey: 'data-import.type.products',
    files: ['orderable.csv', 'programOrderable.csv', 'tradeItem.csv'],
  },
  {
    value: 'Facility',
    labelKey: 'data-import.type.facilities',
    files: ['facility.csv', 'supportedProgram.csv'],
  },
  {
    value: 'GeographicZone',
    labelKey: 'data-import.type.population',
    files: ['geographicZone.csv'],
  },
  { value: 'User', labelKey: 'data-import.type.users', files: ['user.csv', 'roleAssignment.csv'] },
] as const satisfies readonly ImportType[];

export const filesOf = (type: string): readonly string[] =>
  IMPORT_TYPES.find((option) => option.value === type)?.files ?? [];

export const zipFileSchema = z
  .custom<File | undefined>()
  .refine((file) => !file || /\.zip$/i.test(file.name), 'data-import.file-zip')
  .refine((file) => !file || file.size > 0, 'file-transfer.file-empty')
  .refine((file) => !file || file.size <= getDataImportMaxBytes(), 'data-import.file-too-large');

const rowErrorSchema = z.object({
  errors: z
    .array(z.unknown())
    .catch([])
    .transform((errors) => errors.filter((error): error is string => typeof error === 'string')),
  username: z.string().nullish(),
  role: z.string().nullish(),
});

const fileResultSchema = z.object({
  fileName: z.string(),
  totalEntriesCount: z.number().int().nonnegative(),
  successfulEntriesCount: z.number().int().nonnegative(),
  failedEntriesCount: z.number().int().nonnegative(),
  errors: z.array(rowErrorSchema).nullish(),
});

export const importResponseSchema = z.object({
  results: z.array(fileResultSchema).nullish(),
});

export type RowError = z.infer<typeof rowErrorSchema>;
export type FileResult = z.infer<typeof fileResultSchema>;
