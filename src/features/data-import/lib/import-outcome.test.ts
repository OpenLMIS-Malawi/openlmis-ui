import { expect, it } from 'vitest';
import { importOutcome, resultNotes } from '@/features/data-import/lib/import-outcome';
import type { FileResult } from '@/features/data-import/lib/types';

const file = (
  total: number,
  imported: number,
  failed: number,
  fileName = 'facility.csv',
): FileResult => ({
  fileName,
  totalEntriesCount: total,
  successfulEntriesCount: imported,
  failedEntriesCount: failed,
});

it.each([
  { results: [file(3, 3, 0), file(2, 1, 0)], outcome: 'imported' },
  { results: [file(3, 3, 0), file(2, 0, 2)], outcome: 'partly-imported' },
  { results: [file(2, 0, 2)], outcome: 'nothing-imported' },
  { results: [], outcome: 'nothing-imported' },
])('judges $outcome from failed counts', ({ results, outcome }) => {
  expect(importOutcome(results)).toBe(outcome);
});

it('explains missing rows by how each file is imported, and warns where failed rows still change data', () => {
  const keys = (result: FileResult) => resultNotes([result]).map(({ key }) => key);

  expect(keys(file(5, 2, 0, 'orderable.csv'))).toEqual(['data-import.result.unchanged-note']);
  expect(keys(file(5, 2, 0, 'geographicZone.csv'))).toEqual(['data-import.result.skipped-note']);
  expect(keys(file(5, 5, 0, 'orderable.csv'))).toEqual([]);
  expect(keys(file(1, 0, 1, 'roleAssignment.csv'))).toEqual([
    'data-import.result.no-details-note',
    'data-import.result.roles-cleared-note',
  ]);
  expect(keys({ ...file(2, 1, 1, 'user.csv'), errors: [{ errors: ['Bad email'] }] })).toEqual([
    'data-import.result.users-changed-note',
  ]);
});
