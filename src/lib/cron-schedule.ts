import { z } from 'zod';
import { toLatinDigits, toWholeNumber } from '@/lib/whole-number';

export const FREQUENCIES = ['daily', 'weekly', 'monthly', 'custom'] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export const WEEKDAYS = ['0', '1', '2', '3', '4', '5', '6'] as const;

export const cronScheduleSchema = z.object({
  frequency: z.enum(FREQUENCIES),
  weekday: z.string(),
  dayOfMonth: z.string(),
  time: z.string(),
  cron: z.string(),
});

export type CronSchedule = z.infer<typeof cronScheduleSchema>;

// Spring cron uses seconds, minutes, hours, day of month, month and day of week.
const SIMPLE_CRON =
  /^0 (\d{1,2}) (\d{1,2}) ([*?]|\d{1,2}) \* ([*?0-6]|SUN|MON|TUE|WED|THU|FRI|SAT)$/i;
const WEEKDAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const CRON_FIELD = /^[\dA-Za-z*?/,#-]+$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

const pad = (value: string) => value.padStart(2, '0');
function validDay(day: string) {
  const number = toWholeNumber(day);
  return /^\d{1,2}$/.test(toLatinDigits(day)) && number >= 1 && number <= 31;
}

/** Keep complex expressions in Custom and recognize only simple recurrence patterns. */
export function parseSchedule(cron: string): CronSchedule {
  const [, minute, hour, dayField, weekdayField] = SIMPLE_CRON.exec(cron) ?? [];
  const day = dayField === '?' ? '*' : dayField;
  const weekday = weekdayField === '?' ? '*' : weekdayField;
  if (
    !minute ||
    !hour ||
    !day ||
    !weekday ||
    Number(minute) > 59 ||
    Number(hour) > 23 ||
    (day !== '*' && (weekday !== '*' || !validDay(day)))
  ) {
    return { frequency: 'custom', weekday: '0', dayOfMonth: '1', time: '', cron };
  }
  const namedDay = WEEKDAY_NAMES.indexOf(weekday.toUpperCase());
  return {
    frequency: day !== '*' ? 'monthly' : weekday !== '*' ? 'weekly' : 'daily',
    weekday: namedDay >= 0 ? String(namedDay) : weekday === '*' ? '0' : weekday,
    dayOfMonth: day === '*' ? '1' : String(Number(day)),
    time: `${pad(hour)}:${pad(minute)}`,
    cron,
  };
}

export function toCron({ frequency, weekday, dayOfMonth, time, cron }: CronSchedule): string {
  if (frequency === 'custom') return cron.trim();
  const match = TIME.exec(time);
  if (!match || (frequency === 'monthly' && !validDay(dayOfMonth))) return '';
  const [, hour, minute] = match;
  const day = frequency === 'monthly' ? toWholeNumber(dayOfMonth) : '*';
  const dayOfWeek = frequency === 'weekly' ? weekday : '*';
  const saved = parseSchedule(cron);
  if (
    saved.frequency === frequency &&
    saved.time === time &&
    (frequency !== 'weekly' || saved.weekday === weekday) &&
    (frequency !== 'monthly' || saved.dayOfMonth === String(day))
  ) {
    return cron;
  }
  return `0 ${Number(minute)} ${Number(hour)} ${day} * ${dayOfWeek}`;
}

/** Six fields of cron characters; the server checks the values themselves. */
export function isValidCron(cron: string): boolean {
  const fields = cron.trim().split(/\s+/);
  return fields.length === 6 && fields.every((field) => CRON_FIELD.test(field));
}

type ScheduleField = 'time' | 'dayOfMonth' | 'cron';

export function invalidScheduleFields({
  frequency,
  time,
  dayOfMonth,
  cron,
}: CronSchedule): ScheduleField[] {
  if (frequency === 'custom') return isValidCron(cron) ? [] : ['cron'];
  const fields: ScheduleField[] = [];
  if (frequency === 'monthly' && !validDay(dayOfMonth)) fields.push('dayOfMonth');
  if (!TIME.test(time)) fields.push('time');
  return fields;
}
