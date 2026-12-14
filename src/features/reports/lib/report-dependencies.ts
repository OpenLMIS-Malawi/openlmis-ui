import { type ReportLookup, reportPropertyText } from '@/features/reports/lib/report-lookups';
import {
  isReportChoice,
  type ReportDependency,
  type ReportField,
  type ReportFormValues,
} from '@/features/reports/lib/report-parameters';

const NO_DEPENDENCIES: readonly ReportDependency[] = [];

export function lookupDependencies(field: ReportField) {
  return isReportChoice(field) && field.source.type === 'lookup'
    ? field.source.dependencies
    : NO_DEPENDENCIES;
}

export function descendantReportFields(
  parentKey: string,
  fields: readonly ReportField[],
  recursive: boolean,
) {
  const seen = new Set([parentKey]);
  const descendants: ReportField[] = [];
  const visit = (key: string) => {
    for (const field of fields) {
      if (seen.has(field.key) || !lookupDependencies(field).some((dep) => dep.parentKey === key))
        continue;
      seen.add(field.key);
      descendants.push(field);
      if (recursive) visit(field.key);
    }
  };
  visit(parentKey);
  return descendants;
}

export function lookupParentKeys(
  dependencies: readonly ReportDependency[],
  fields: readonly ReportField[],
) {
  const keys = new Set<string>();
  const followed = new Set<string>();
  const visit = (parents: readonly ReportDependency[]) => {
    for (const { parentKey, property } of parents) {
      keys.add(parentKey);
      if (!property || followed.has(parentKey)) continue;
      followed.add(parentKey);
      const field = fields.find(({ key }) => key === parentKey);
      if (field) visit(lookupDependencies(field));
    }
  };
  visit(dependencies);
  return [...keys];
}

type LookupResolution =
  | { status: 'ready'; params: Record<string, string> }
  | { status: 'waiting'; parentKeys: string[] }
  | { status: 'loading' | 'unavailable' };

type ReadLookupItems = (
  lookup: ReportLookup,
  params: Record<string, string>,
) => readonly unknown[] | undefined;

export function resolveReportDependencies(
  dependencies: readonly ReportDependency[],
  fields: readonly ReportField[],
  values: ReportFormValues,
  readItems: ReadLookupItems,
  visited: readonly string[] = [],
): LookupResolution {
  const missing = dependencies.filter(({ parentKey }) => !values[parentKey]);
  if (missing.length)
    return { status: 'waiting', parentKeys: missing.map(({ parentKey }) => parentKey) };

  const entries: [string, string][] = [];
  for (const { parentKey, placeholder, property } of dependencies) {
    const value = values[parentKey];
    if (typeof value !== 'string') return { status: 'unavailable' };
    if (!property) {
      entries.push([placeholder, value]);
      continue;
    }
    const parent = fields.find(({ key }) => key === parentKey);
    if (
      !parent ||
      !isReportChoice(parent) ||
      parent.source.type !== 'lookup' ||
      visited.includes(parentKey)
    )
      return { status: 'unavailable' };
    const { lookup, dependencies: parents } = parent.source;
    const parentResolution = resolveReportDependencies(parents, fields, values, readItems, [
      ...visited,
      parentKey,
    ]);
    if (parentResolution.status === 'loading') return parentResolution;
    if (parentResolution.status !== 'ready') return { status: 'unavailable' };
    const items = readItems(lookup, parentResolution.params);
    if (!items) return { status: 'loading' };
    const selected = items.find(
      (item) => reportPropertyText(item, lookup.valueProperty, lookup.nestedProperties) === value,
    );
    const projected = reportPropertyText(selected, property, true);
    if (!projected) return { status: 'unavailable' };
    entries.push([placeholder, projected]);
  }
  return { status: 'ready', params: Object.fromEntries(entries) };
}
