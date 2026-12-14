import { expect, it } from 'vitest';
import { isNonOrderingPeriod } from '@/features/requisitions/lib/malawi-period-warning';

it('matches only the configured program and case-sensitive period tokens', () => {
  const periods = ['Feb', 'Mar', 'May', 'Jun', 'Aug', 'Sep', 'Nov', 'Dec'];
  const settings = { programCode: 'tb', periods };
  for (const token of periods)
    expect(isNonOrderingPeriod('tb', `${token} 2026`, settings)).toBe(true);
  for (const token of ['Jan', 'Apr', 'Jul', 'Oct', 'feb'])
    expect(isNonOrderingPeriod('tb', `${token} 2026`, settings)).toBe(false);
  expect(isNonOrderingPeriod('TB', 'Feb 2026', settings)).toBe(false);
  expect(isNonOrderingPeriod('tb', undefined, settings)).toBe(false);
  expect(isNonOrderingPeriod('tb', 'Feb 2026', undefined)).toBe(false);
  expect(isNonOrderingPeriod('other', 'Jan 2026', { programCode: 'other', periods: ['Jan'] })).toBe(
    true,
  );
});
