import {
  applyRequisitionDraft,
  type RequisitionDraft,
  rebaseRequisitionDraft,
} from '@/features/requisitions/lib/draft';
import {
  type MalawiLineDefaults,
  withMalawiLineDefaults,
} from '@/features/requisitions/lib/malawi-line-defaults';
import { type PatientDisease, parsePatients } from '@/features/requisitions/lib/patients';
import type { RequisitionRecord } from '@/features/requisitions/lib/types';

export type DraftBaseValues = Record<string, unknown>;
export type DraftFieldConflict = { path: string; yours: unknown; server: unknown };
function comparable(value: unknown): unknown {
  if (Array.isArray(value)) {
    const items = value.map(comparable);
    return value.every((item) => item && typeof item === 'object' && 'reasonId' in item)
      ? items.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
      : items;
  }
  if (value && typeof value === 'object') {
    if ('reasonId' in value && 'quantity' in value)
      return { reasonId: value.reasonId, quantity: value.quantity };
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, comparable(item)]),
    );
  }
  return value ?? null;
}
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));
function fields(record: RequisitionRecord): DraftBaseValues {
  const result: DraftBaseValues = {
    draftStatusMessage: record.draftStatusMessage ?? '',
    datePhysicalStockCountCompleted: record.datePhysicalStockCountCompleted ?? null,
  };
  for (const line of record.requisitionLineItems) {
    result[`removedLineIds/${line.id}`] = line;
    for (const [key, value] of Object.entries(line)) result[`lines/${line.id}/${key}`] = value;
  }
  return result;
}
function edits(record: RequisitionRecord, draft: RequisitionDraft, defaults?: MalawiLineDefaults) {
  const attempted = fields(applyRequisitionDraft(record, draft, undefined, defaults));
  const result: DraftBaseValues = {};
  for (const [id, values] of Object.entries(draft.lines))
    for (const key of Object.keys(values))
      result[`lines/${id}/${key}`] = attempted[`lines/${id}/${key}`];
  for (const key of ['draftStatusMessage', 'datePhysicalStockCountCompleted'] as const)
    result[key] = draft[key];
  for (const id of draft.removedLineIds) result[`removedLineIds/${id}`] = null;
  for (const line of draft.addedLines) result[`addedLines/${line.id}`] = line;
  if (draft.patients) {
    const patients = parsePatients(applyRequisitionDraft(record, draft).patientsData);
    for (const [id, change] of Object.entries(draft.patients)) {
      const [disease, key] = id.split(':');
      const row = patients[disease as PatientDisease]?.[0]?.find(
        (r: { key: string }) => r.key === key,
      );
      if (change.skipped !== undefined) result[`patients/${id}/skipped`] = row?.isSkipped;
      for (const month of Object.keys(change.values ?? {}))
        result[`patients/${id}/values/${month}`] = row?.data[Number(month)]?.value;
    }
  }
  return result;
}
function serverFields(record: RequisitionRecord, paths: string[]) {
  const result = fields(record);
  const patients = parsePatients(record.patientsData);
  for (const path of paths) {
    const [kind, id, key, month] = path.split('/');
    if (kind === 'patients') {
      const [disease, rowKey] = id.split(':');
      const row = patients[disease as PatientDisease]?.[0]?.find(
        (r: { key: string }) => r.key === rowKey,
      );
      result[path] = key === 'skipped' ? row?.isSkipped : row?.data[Number(month)]?.value;
    }
    if (kind === 'addedLines')
      result[path] = record.requisitionLineItems.find((line) => line.id === id);
  }
  return result;
}
export function draftBaseValues(
  record: RequisitionRecord,
  draft: RequisitionDraft,
): DraftBaseValues {
  const changes = edits(record, draft);
  const base = serverFields(record, Object.keys(changes));
  return Object.fromEntries([
    ...Object.keys(changes).map((key) => [key, base[key] ?? null]),
    ...Object.keys(draft.lines).map((id) => [
      `removedLineIds/${id}`,
      base[`removedLineIds/${id}`] ?? null,
    ]),
  ]);
}
export function mergeRequisitionDraft(
  fresh: RequisitionRecord,
  draft: RequisitionDraft,
  base: DraftBaseValues,
  original = fresh,
  choices: Record<string, 'yours' | 'server'> = {},
  attempted?: RequisitionRecord,
  defaults?: MalawiLineDefaults,
) {
  const source = {
    ...original,
    requisitionLineItems: [
      ...original.requisitionLineItems,
      ...Object.keys(draft.lines).flatMap((id) => {
        const line = base[`removedLineIds/${id}`] as
          | RequisitionRecord['requisitionLineItems'][number]
          | undefined;
        return line && !original.requisitionLineItems.some((current) => current.id === id)
          ? [line]
          : [];
      }),
    ],
  };
  const changes = edits(source, draft, defaults);
  const originalFields = defaults && fields(source);
  const effectiveOriginal = defaults && fields(withMalawiLineDefaults(source, defaults));
  const effectiveServer = defaults && fields(withMalawiLineDefaults(fresh, defaults));
  const server = serverFields(fresh, Object.keys(changes));
  const accepted = attempted ? serverFields(attempted, Object.keys(changes)) : undefined;
  const next = structuredClone(draft);
  const conflicts: DraftFieldConflict[] = [];
  for (const [path, yours] of Object.entries(changes)) {
    const current = server[path] ?? null;
    const landed = accepted && equal(accepted[path], current);
    const before = landed ? current : (base[path] ?? null);
    const displayBefore =
      !landed &&
      effectiveOriginal &&
      originalFields &&
      !equal(effectiveOriginal[path], originalFields[path])
        ? effectiveOriginal[path]
        : before;
    const displayCurrent =
      !landed && effectiveServer && path in effectiveServer ? effectiveServer[path] : current;
    const changed = !(path in base) || !equal(yours, displayBefore);
    const [kind, id, key, month] = path.split('/');
    const missingLine =
      kind === 'lines' && !fresh.requisitionLineItems.some((line) => line.id === id);
    const conflict =
      changed && (missingLine || (!equal(current, before) && !equal(current, yours)));
    if (conflict && !choices[path]) conflicts.push({ path, yours, server: current });
    const keep = changed && !equal(displayCurrent, yours) && choices[path] !== 'server';
    if (missingLine && keep && !next.addedLines.some((line) => line.id === id)) {
      const previous =
        original.requisitionLineItems.find((line) => line.id === id) ??
        (base[`removedLineIds/${id}`] as
          | RequisitionRecord['requisitionLineItems'][number]
          | undefined);
      if (previous) next.addedLines.push(previous);
    }
    if (kind === 'lines' && !keep)
      delete next.lines[id]?.[key as keyof (typeof next.lines)[string]];
    if (kind === 'patients' && !keep) {
      if (key === 'skipped' && next.patients?.[id]) delete next.patients[id].skipped;
      else if (next.patients?.[id]?.values) delete next.patients[id].values[Number(month)];
    }
    if (kind === 'removedLineIds' && !keep)
      next.removedLineIds = next.removedLineIds.filter((value) => value !== id);
    if (kind === 'addedLines' && !keep)
      next.addedLines = next.addedLines.filter((value) => value.id !== id);
    if (kind === 'draftStatusMessage' && !keep)
      next.draftStatusMessage = fresh.draftStatusMessage ?? '';
    if (kind === 'datePhysicalStockCountCompleted' && !keep)
      next.datePhysicalStockCountCompleted = fresh.datePhysicalStockCountCompleted ?? null;
  }
  return { draft: rebaseRequisitionDraft(fresh, next, undefined, defaults), conflicts };
}
