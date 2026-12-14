import type { InitiatePeriod } from '@/features/requisitions/lib/types';

export type InitiateRow = InitiatePeriod & {
  action: 'start' | 'open' | null;
  status: NonNullable<InitiatePeriod['requisitionStatus']> | 'not-started' | 'previous-pending';
};

export function initiateRows(
  periods: readonly InitiatePeriod[],
  emergency: boolean,
  canCreate: boolean,
  serverTime?: number,
  supportStartDate?: string | null,
): InitiateRow[] {
  const eligible = periods.filter(
    (period) =>
      emergency ||
      (serverTime !== undefined &&
        serverTime > Date.parse(period.endDate) &&
        (!supportStartDate || period.startDate >= supportStartDate)),
  );
  const sorted = eligible.toSorted((a, b) => a.endDate.localeCompare(b.endDate));
  const start = emergency ? eligible.find((period) => !period.requisitionId) : sorted[0];
  return sorted.map((period) => ({
    ...period,
    action: period.requisitionId ? 'open' : canCreate && period === start ? 'start' : null,
    status:
      period.requisitionStatus ??
      (emergency || period === start ? 'not-started' : 'previous-pending'),
  }));
}
