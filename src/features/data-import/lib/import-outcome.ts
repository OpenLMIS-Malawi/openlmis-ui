import type { ParseKeys } from 'i18next';
import type { FileResult } from '@/features/data-import/lib/types';

export type ImportOutcome = 'imported' | 'partly-imported' | 'nothing-imported';

export function importOutcome(results: readonly FileResult[]): ImportOutcome {
  if (results.length === 0) return 'nothing-imported';
  const failed = results.some((result) => result.failedEntriesCount > 0);
  if (!failed) return 'imported';
  return results.some((result) => result.successfulEntriesCount > 0)
    ? 'partly-imported'
    : 'nothing-imported';
}

export type ResultNote = { file: string; key: ParseKeys };

/** What the counts alone do not tell, from how each file's import works on the server. */
export function resultNotes(results: readonly FileResult[]): ResultNote[] {
  return results.flatMap(({ fileName: file, ...counts }) => {
    const notes: ResultNote[] = [];
    if (counts.failedEntriesCount === 0 && counts.successfulEntriesCount < counts.totalEntriesCount)
      notes.push({
        file,
        key:
          file === 'orderable.csv'
            ? 'data-import.result.unchanged-note'
            : 'data-import.result.skipped-note',
      });
    if (counts.failedEntriesCount > 0 && !counts.errors?.length)
      notes.push({ file, key: 'data-import.result.no-details-note' });
    if (counts.failedEntriesCount > 0 && file === 'roleAssignment.csv')
      notes.push({ file, key: 'data-import.result.roles-cleared-note' });
    if (counts.failedEntriesCount > 0 && file === 'user.csv')
      notes.push({ file, key: 'data-import.result.users-changed-note' });
    return notes;
  });
}
