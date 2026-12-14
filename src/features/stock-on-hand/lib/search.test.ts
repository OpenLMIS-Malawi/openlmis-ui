import { describe, expect, it } from 'vitest';
import {
  showsInactive,
  stockOnHandSearchSchema,
  stockSummaryProjection,
} from '@/features/stock-on-hand/lib/search';

const FACILITY = 'e6799d64-d10d-4011-b8c2-0e4d4a3f65ce';
const PROGRAM = 'dce17f2e-af3e-40ad-8e00-3496adef44c3';

describe('stockOnHandSearchSchema', () => {
  it('keeps the picker, filters and page', () => {
    expect(
      stockOnHandSearchSchema.parse({
        mode: 'supervised',
        facilityId: FACILITY,
        programId: PROGRAM,
        productCode: 'C1',
        productName: 'Levo',
        lotCode: 'L-1',
        includeInactive: false,
        page: 2,
        size: 20,
      }),
    ).toEqual({
      mode: 'supervised',
      facilityId: FACILITY,
      programId: PROGRAM,
      productCode: 'C1',
      productName: 'Levo',
      lotCode: 'L-1',
      includeInactive: false,
      page: 2,
      size: 20,
    });
  });

  it('drops what is not valid, and has no sort', () => {
    expect(
      stockOnHandSearchSchema.parse({ includeInactive: 'maybe', page: 0, sort: 'code' }),
    ).toEqual({});
  });
});

describe('showsInactive', () => {
  it('shows inactive cards unless turned off, as legacy does with no choice made', () => {
    expect(showsInactive({})).toBe(true);
    expect(showsInactive({ includeInactive: true })).toBe(true);
    expect(showsInactive({ includeInactive: false })).toBe(false);
  });
});

describe('stockSummaryProjection', () => {
  it('uses zero-based paging for local results', () => {
    expect(stockSummaryProjection({ page: 3, size: 20 })).toEqual({
      includeInactive: true,
      page: 2,
      size: 20,
    });
  });

  it('keeps all filters in the local projection', () => {
    expect(
      stockSummaryProjection({
        productCode: 'C1',
        productName: 'Levo',
        lotCode: 'L-1',
        includeInactive: false,
      }),
    ).toEqual({
      includeInactive: false,
      page: 0,
      size: 10,
      orderableCode: 'C1',
      orderableName: 'Levo',
      lotCode: 'L-1',
    });
  });

  it('trims the filters', () => {
    expect(stockSummaryProjection({ productCode: ' C1 ' })).toMatchObject({ orderableCode: 'C1' });
  });
});
