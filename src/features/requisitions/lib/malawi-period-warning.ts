import type { RequisitionWarning } from '@/lib/runtime-config';

export function isNonOrderingPeriod(
  programCode: string | null | undefined,
  periodName: string | null | undefined,
  settings: RequisitionWarning | undefined,
): boolean {
  return (
    !!settings &&
    settings.programCode === programCode &&
    !!periodName &&
    settings.periods.some((token) => periodName.includes(token))
  );
}
