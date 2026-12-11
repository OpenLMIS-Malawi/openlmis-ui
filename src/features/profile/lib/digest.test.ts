import { describe, expect, it } from 'vitest';
import {
  countDigestChanges,
  digestFormSchema,
  tagLabel,
  toDigestRows,
  toSubscriptions,
} from '@/features/profile/lib/digest';
import type { DigestConfiguration, DigestSubscription } from '@/features/profile/lib/types';
import { parseSchedule } from '@/lib/cron-schedule';

describe('tagLabel', () => {
  it('reads a tag as words, one part per dash', () => {
    expect(tagLabel('requisition-actionRequired')).toBe('Requisition - Action Required');
    expect(tagLabel('stockout')).toBe('Stockout');
  });
});

const configurations: DigestConfiguration[] = [
  { id: 'd1', tag: 'requisition-actionRequired' },
  { id: 'd2', tag: 'order-shipped' },
];

const subscriptions: DigestSubscription[] = [
  {
    digestConfiguration: { id: 'd2' },
    preferredChannel: 'EMAIL',
    useDigest: true,
    cronExpression: '0 0 9 * * 1',
  },
];

describe('toDigestRows', () => {
  it('gives each configuration its subscription, or email without a digest', () => {
    expect(toDigestRows(configurations, subscriptions)).toEqual([
      {
        configurationId: 'd1',
        tag: 'requisition-actionRequired',
        channel: 'EMAIL',
        useDigest: false,
        schedule: { frequency: 'daily', weekday: '0', dayOfMonth: '1', time: '08:00', cron: '' },
      },
      {
        configurationId: 'd2',
        tag: 'order-shipped',
        channel: 'EMAIL',
        useDigest: true,
        schedule: parseSchedule('0 0 9 * * 1'),
      },
    ]);
  });
});

describe('toSubscriptions', () => {
  it.each(['0 30 8 * * *', '0 0 9 * * 1', '0 0 8 ? * MON-FRI'])(
    'keeps the existing schedule %s and omits the schedule where digest is off',
    (cronExpression) => {
      const digest = { ...subscriptions[0], cronExpression };
      const rows = toDigestRows(configurations, [digest]);
      expect(toSubscriptions(rows)).toEqual([
        { digestConfiguration: { id: 'd1' }, preferredChannel: 'EMAIL', useDigest: false },
        digest,
      ]);
    },
  );
});

describe('countDigestChanges', () => {
  const rows = toDigestRows(configurations, subscriptions);

  it('counts the notifications whose saved settings differ', () => {
    expect(countDigestChanges(rows, rows)).toBe(0);
    const [first, second] = rows;
    expect(
      countDigestChanges(rows, [
        { ...first, channel: 'SMS' },
        { ...second, schedule: { ...second.schedule, time: '10:00' } },
      ]),
    ).toBe(2);
  });

  it('ignores a schedule edited while the digest is off', () => {
    const [first, second] = rows;
    expect(
      countDigestChanges(rows, [
        { ...first, schedule: { ...first.schedule, frequency: 'weekly' } },
        second,
      ]),
    ).toBe(0);
  });
});

describe('digestFormSchema', () => {
  const rows = toDigestRows(configurations, subscriptions);
  const messages = (changed: typeof rows) =>
    digestFormSchema
      .safeParse({ rows: changed })
      .error?.issues.map((issue) => [issue.path.join('.'), issue.message]);

  it('accepts the saved settings', () => {
    expect(messages(rows)).toBeUndefined();
  });

  it('sends a digest by email only', () => {
    const [first, second] = rows;
    expect(messages([first, { ...second, channel: 'SMS' }])).toEqual([
      ['rows.1.channel', 'profile.notifications.digest-email-only'],
    ]);
    expect(messages([{ ...first, channel: 'SMS' }, second])).toBeUndefined();
  });

  it('needs a time, or a valid custom expression, for a digest', () => {
    const [first, second] = rows;
    expect(messages([first, { ...second, schedule: { ...second.schedule, time: '' } }])).toEqual([
      ['rows.1.schedule.time', 'profile.notifications.time-required'],
    ]);
    expect(
      messages([
        first,
        { ...second, schedule: { ...second.schedule, frequency: 'custom', cron: 'nope' } },
      ]),
    ).toEqual([['rows.1.schedule.cron', 'profile.notifications.cron-invalid']]);
  });
});
