import { describe, expect, it } from 'vitest';
import { invalidScheduleFields, isValidCron, parseSchedule, toCron } from '@/lib/cron-schedule';

describe('parseSchedule', () => {
  it('reads a daily and a weekly schedule', () => {
    expect(parseSchedule('0 30 8 * * *')).toEqual({
      frequency: 'daily',
      weekday: '0',
      dayOfMonth: '1',
      time: '08:30',
      cron: '0 30 8 * * *',
    });
    expect(parseSchedule('0 5 17 * * 3')).toMatchObject({
      frequency: 'weekly',
      weekday: '3',
      time: '17:05',
    });
  });

  it.each(['1', '31'])('round-trips a monthly schedule on day %s', (day) => {
    const cron = `0 59 23 ${day} * *`;
    const schedule = parseSchedule(cron);
    expect(schedule).toMatchObject({ frequency: 'monthly', dayOfMonth: day, time: '23:59' });
    expect(toCron(schedule)).toBe(cron);
  });

  it.each([
    {
      cron: '0 0 8 ? * MON',
      pattern: { frequency: 'weekly', weekday: '1' },
      edited: '0 15 9 * * 1',
    },
    {
      cron: '0 0 8 15 * ?',
      pattern: { frequency: 'monthly', dayOfMonth: '15' },
      edited: '0 15 9 15 * *',
    },
    { cron: '0 0 8 ? * *', pattern: { frequency: 'daily' }, edited: '0 15 9 * * *' },
  ])('keeps $cron intact until the schedule changes', ({ cron, pattern, edited }) => {
    const schedule = parseSchedule(cron);
    expect(schedule).toMatchObject({ ...pattern, time: '08:00' });
    expect(toCron(schedule)).toBe(cron);
    expect(toCron({ ...schedule, time: '09:15' })).toBe(edited);
  });

  it('keeps anything else as a custom schedule, as typed', () => {
    expect(parseSchedule('0 0/5 * * * *')).toMatchObject({
      frequency: 'custom',
      cron: '0 0/5 * * * *',
    });
    expect(parseSchedule('0 0 25 * * *').frequency).toBe('custom');
    expect(parseSchedule('0 0 8 15 * 3').frequency).toBe('custom');
  });
});

describe('toCron', () => {
  it('builds the expression the server stores', () => {
    expect(
      toCron({ frequency: 'daily', weekday: '4', dayOfMonth: '1', time: '08:30', cron: '' }),
    ).toBe('0 30 8 * * *');
    expect(
      toCron({ frequency: 'weekly', weekday: '1', dayOfMonth: '1', time: '00:05', cron: '' }),
    ).toBe('0 5 0 * * 1');
    expect(
      toCron({
        frequency: 'custom',
        weekday: '0',
        dayOfMonth: '1',
        time: '',
        cron: ' 0 0/5 * * * * ',
      }),
    ).toBe('0 0/5 * * * *');
  });

  it('round-trips a simple schedule', () => {
    for (const cron of ['0 0 0 * * *', '0 59 23 * * 6']) {
      expect(toCron(parseSchedule(cron))).toBe(cron);
    }
  });
});

describe('isValidCron', () => {
  it('takes six fields: seconds, minutes, hours, day, month and weekday', () => {
    expect(isValidCron('0 0/5 * * * *')).toBe(true);
    expect(isValidCron('0 0 8 ? * MON-FRI')).toBe(true);
    expect(isValidCron('0 0 8 * *')).toBe(false);
    expect(isValidCron('0 0 8 * * * *')).toBe(false);
    expect(isValidCron('every day')).toBe(false);
    expect(isValidCron('')).toBe(false);
  });
});

describe('invalidScheduleFields', () => {
  const monthly = parseSchedule('0 59 23 31 * *');

  it.each(['0', '32', '1.5'])('rejects a monthly day of %s', (dayOfMonth) => {
    expect(invalidScheduleFields({ ...monthly, dayOfMonth })).toEqual(['dayOfMonth']);
  });

  it.each(['٣١', '۳۱'])('validates and serializes a localized day of %s', (dayOfMonth) => {
    const schedule = { ...monthly, dayOfMonth };
    expect(invalidScheduleFields(schedule)).toEqual([]);
    expect(toCron(schedule)).toBe('0 59 23 31 * *');
  });

  it.each(['24:00', '10:60'])('rejects a monthly time of %s', (time) => {
    expect(invalidScheduleFields({ ...monthly, time })).toEqual(['time']);
  });
});
