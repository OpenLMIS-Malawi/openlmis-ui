import { z } from 'zod';
import {
  type ApiBase,
  type ReportChoice,
  type ReportLookup,
  staticChoices,
  toLookup,
} from '@/features/reports/lib/report-lookups';
import type { ReportFormat, ReportTemplateParameter } from '@/features/reports/lib/types';
import { dateValue } from '@/lib/date-value';
import { MALAWI_REPORT_MODULE } from '@/lib/malawi-reports';
import { toLatinDigits, wholeNumberText } from '@/lib/whole-number';

export const REPORT_FORMATS = [
  'pdf',
  'csv',
  'xls',
  'xlsx',
  'html',
] as const satisfies readonly ReportFormat[];

type ReportFormats = readonly [ReportFormat, ...ReportFormat[]];
const MALAWI_FALLBACK_FORMATS = ['pdf', 'csv', 'xls', 'html'] as const;

export function resolveReportFormats(
  supported: readonly string[] | null | undefined,
  module: string,
): ReportFormats {
  const formats = new Set(
    supported?.filter((value): value is ReportFormat =>
      REPORT_FORMATS.some((format) => format === value),
    ),
  );
  const [first, ...rest] = formats;
  if (first) return [first, ...rest];
  return module === MALAWI_REPORT_MODULE ? MALAWI_FALLBACK_FORMATS : REPORT_FORMATS;
}

export type ReportDependency = { parentKey: string; placeholder: string; property?: string };

export type ReportChoiceSource =
  | { type: 'static'; options: ReportChoice[] }
  | { type: 'lookup'; lookup: ReportLookup; dependencies: ReportDependency[] }
  | { type: 'unsupported' };

/** Legacy's two hints, given by exact parameter name. */
export type ReportHelp = 'geographic-zone' | 'due-days';

type FieldBase = {
  /** The form field's name, unique and safe as an element id. */
  key: string;
  /** The parameter's exact name, as the server matches it. */
  name: string;
  label: string;
  required: boolean;
  requiredForPdf?: boolean;
  help?: ReportHelp;
};

export type ReportField = FieldBase &
  (
    | { kind: 'date' | 'boolean' | 'whole-number' | 'text' }
    | { kind: 'choice' | 'multi-choice'; source: ReportChoiceSource }
  );

export type ReportFormValues = Record<string, string | string[] | null>;

export function isReportChoice(
  field: ReportField,
): field is Extract<ReportField, { source: ReportChoiceSource }> {
  return field.kind === 'choice' || field.kind === 'multi-choice';
}

export function emptyReportFieldValue(field: ReportField) {
  if (field.kind === 'multi-choice') return [];
  return field.kind === 'choice' ? null : '';
}

const HELP: Record<string, ReportHelp> = {
  GeographicZone: 'geographic-zone',
  DueDays: 'due-days',
};

function choiceSource(
  parameter: ReportTemplateParameter,
  keys: ReadonlyMap<string, string>,
  api: ApiBase,
  malawi: boolean,
): ReportChoiceSource {
  const dependencies = parameter.dependencies ?? [];
  if (dependencies.length > 0 || parameter.selectExpression) {
    const lookup = toLookup(parameter, api);
    const parents = dependencies.map(({ dependency, placeholder, property }) => {
      const parentKey = dependency && dependency !== parameter.name && keys.get(dependency);
      return parentKey && placeholder
        ? { parentKey, placeholder, ...(malawi && property && { property }) }
        : undefined;
    });
    if (!lookup || parents.some((parent) => !parent)) return { type: 'unsupported' };
    return {
      type: 'lookup',
      lookup: malawi ? { ...lookup, nestedProperties: true } : lookup,
      dependencies: parents as ReportDependency[],
    };
  }
  return { type: 'static', options: staticChoices(parameter.options ?? []) };
}

/** The form's fields in the template's order, chosen as legacy chooses its controls. */
export function classifyParameters(
  parameters: readonly ReportTemplateParameter[] | null | undefined,
  api: ApiBase,
  report?: { module: string; name: string },
): ReportField[] {
  const list = parameters ?? [];
  const malawi = report?.module === MALAWI_REPORT_MODULE;
  const keys = new Map<string, string>();
  list.forEach((parameter, index) => {
    if (parameter.description !== 'multipleselect' && !keys.has(parameter.name))
      keys.set(parameter.name, `report-parameter-${index}`);
  });
  return list.map((parameter, index) => {
    const requiredForPdf =
      malawi &&
      (report.name === 'Distribution List' || report.name === 'LMIS Summary by facility') &&
      parameter.name === 'district';
    const base: FieldBase = {
      key: `report-parameter-${index}`,
      name: parameter.name,
      label: parameter.displayName ?? parameter.name,
      required: parameter.required === true,
      ...(requiredForPdf && { requiredForPdf }),
      ...(HELP[parameter.name] ? { help: HELP[parameter.name] } : {}),
    };
    const hasOptions = (parameter.options?.length ?? 0) > 0;
    if (parameter.description === 'multipleselect')
      return {
        ...base,
        required: false,
        kind: 'multi-choice',
        source: choiceSource(parameter, keys, api, malawi),
      };
    if (parameter.description === 'datepickers') return { ...base, kind: 'date' };
    if (parameter.description === 'booleanSelect' && !hasOptions)
      return { ...base, kind: 'boolean' };
    if ((parameter.dependencies?.length ?? 0) > 0 || parameter.selectExpression || hasOptions)
      return { ...base, kind: 'choice', source: choiceSource(parameter, keys, api, malawi) };
    if (parameter.dataType === 'java.lang.Integer') return { ...base, kind: 'whole-number' };
    return { ...base, kind: 'text' };
  });
}

export const emptyReportValues = (
  fields: readonly ReportField[],
  formats: ReportFormats,
): ReportFormValues => ({
  format: formats[0],
  ...Object.fromEntries(fields.map((field) => [field.key, emptyReportFieldValue(field)])),
});

const REQUIRED = 'reports.generate.required';

export function reportFieldRequired(
  field: ReportField,
  format: ReportFormValues[string] | undefined,
) {
  return field.requiredForPdf ? format === 'pdf' : field.required;
}

function fieldSchema(field: ReportField) {
  const required = reportFieldRequired(field, undefined);
  if (field.kind === 'multi-choice') return z.array(z.string());
  if (field.kind === 'whole-number')
    return wholeNumberText(
      {
        required: REQUIRED,
        invalid: 'reports.generate.whole-number',
        tooLarge: 'reports.generate.too-large',
      },
      {
        min: { value: 0, tooSmall: 'reports.generate.whole-number' },
        optional: !required,
      },
    );
  if (field.kind === 'date') return dateValue({ optional: !required, required: REQUIRED });
  const value = z.string().nullable();
  return required ? value.refine((text) => Boolean(text), REQUIRED) : value;
}

export function reportParametersSchema(
  fields: readonly ReportField[],
  formats: ReportFormats = REPORT_FORMATS,
) {
  const formatRequiredFields = fields.filter((field) => field.requiredForPdf);
  return z
    .object({
      format: z.enum(formats, { message: REQUIRED }),
      ...Object.fromEntries(fields.map((field) => [field.key, fieldSchema(field)])),
    })
    .superRefine((values, ctx) => {
      for (const field of formatRequiredFields)
        if (reportFieldRequired(field, values.format) && !(values as ReportFormValues)[field.key])
          ctx.addIssue({ code: 'custom', path: [field.key], message: REQUIRED });
    });
}

/** Exact-case names with set values only; `false` and `0` are values. */
export function serializeReportParams(
  fields: readonly ReportField[],
  values: ReportFormValues,
  language: string,
): Record<string, string> {
  const params: Record<string, string> = {};
  for (const field of fields) {
    const value = values[field.key];
    if (Array.isArray(value)) {
      params[field.name] = value.map((label) => label.replaceAll(',', ';;')).join(';');
      continue;
    }
    if (value === null || value === undefined) continue;
    const sent = field.kind === 'whole-number' ? toLatinDigits(value.trim()) : value;
    if (sent !== '') params[field.name] = sent;
  }
  if (!fields.some((field) => field.name === 'lang')) params.lang = language;
  return params;
}
