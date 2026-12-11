import { describe, expect, it } from 'vitest';
import { initiateRows } from '@/features/requisitions/lib/initiate';
import type { InitiatePeriod } from '@/features/requisitions/lib/types';

const january: InitiatePeriod = {
  id: 'jan',
  name: 'January',
  startDate: '2026-01-01',
  endDate: '2026-01-31',
};
const february: InitiatePeriod = {
  id: 'feb',
  name: 'February',
  startDate: '2026-02-01',
  endDate: '2026-02-28',
};
const afterFebruary = Date.parse('2026-03-01');
describe('initiateRows', () => {
  it('sorts regular periods, filters before support starts and activates the oldest remaining row', () => {
    const rows = initiateRows([february, january], false, true, afterFebruary, '2026-02-01');
    expect(rows).toEqual([{ ...february, action: 'start', status: 'not-started' }]);
    expect(
      initiateRows([february, january], false, true, afterFebruary).map((r) => [
        r.id,
        r.action,
        r.status,
      ]),
    ).toEqual([
      ['jan', 'start', 'not-started'],
      ['feb', null, 'previous-pending'],
    ]);
  });
  it('opens an existing regular requisition without CREATE and keeps later rows inactive', () => {
    expect(
      initiateRows(
        [{ ...january, requisitionId: 'r', requisitionStatus: 'SUBMITTED' }, february],
        false,
        false,
        afterFebruary,
      ).map((r) => [r.action, r.status]),
    ).toEqual([
      ['open', 'SUBMITTED'],
      [null, 'previous-pending'],
    ]);
    expect(initiateRows([january], false, false, afterFebruary)[0]?.action).toBeNull();
  });
  it('keeps old emergency requisitions and repeated periods, allowing Start only for the first empty row in server order', () => {
    const periods = [
      february,
      { ...january, requisitionId: 'r', requisitionStatus: 'INITIATED' as const },
      january,
    ];
    expect(
      initiateRows(periods, true, true, undefined, '2026-02-01').map((r) => [r.action, r.status]),
    ).toEqual([
      ['open', 'INITIATED'],
      [null, 'not-started'],
      ['start', 'not-started'],
    ]);
    expect(initiateRows(periods, true, false).map((r) => r.action)).toEqual(['open', null, null]);
  });
});

it('requires a valid server date strictly after the regular period end', () => {
  const end = Date.parse(january.endDate);
  for (const date of [end - 1, end, undefined, Number.NaN]) {
    expect(initiateRows([january], false, true, date)).toEqual([]);
  }
  expect(initiateRows([january], false, true, end + 1)[0]?.action).toBe('start');
});

it('opens an existing requisition even after an earlier regular period', () => {
  expect(
    initiateRows([january, { ...february, requisitionId: 'r' }], false, true, afterFebruary).map(
      (row) => row.action,
    ),
  ).toEqual(['start', 'open']);
});
