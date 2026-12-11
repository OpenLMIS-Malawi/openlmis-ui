import type { ParseKeys } from 'i18next';
import { z } from 'zod';
import {
  type DigestConfiguration,
  type DigestSubscription,
  NOTIFICATION_CHANNELS,
} from '@/features/profile/lib/types';
import {
  type CronSchedule,
  cronScheduleSchema,
  invalidScheduleFields,
  parseSchedule,
  toCron,
} from '@/lib/cron-schedule';

const DEFAULT_SCHEDULE: CronSchedule = {
  frequency: 'daily',
  weekday: '0',
  dayOfMonth: '1',
  time: '08:00',
  cron: '',
};

const SCHEDULE_ERRORS = {
  cron: 'profile.notifications.cron-invalid',
  dayOfMonth: 'cron.invalid-day-of-month',
  time: 'profile.notifications.time-required',
} satisfies Record<string, ParseKeys>;

const rowFields = z.object({
  configurationId: z.string(),
  tag: z.string(),
  channel: z.enum(NOTIFICATION_CHANNELS),
  useDigest: z.boolean(),
  schedule: cronScheduleSchema,
});

export type DigestRow = z.infer<typeof rowFields>;

/** `requisition-actionRequired` as "Requisition - Action Required". */
export function tagLabel(tag: string): string {
  return tag
    .split('-')
    .map((part) =>
      part
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase()),
    )
    .join(' - ');
}

/** One row per configuration; one the user never subscribed to is email without a digest. */
export function toDigestRows(
  configurations: DigestConfiguration[],
  subscriptions: DigestSubscription[],
): DigestRow[] {
  const byId = new Map(subscriptions.map((item) => [item.digestConfiguration.id, item]));
  return configurations.map(({ id, tag }) => {
    const subscription = byId.get(id);
    const parsed = subscription?.cronExpression && parseSchedule(subscription.cronExpression);
    return {
      configurationId: id,
      tag,
      channel: subscription?.preferredChannel ?? 'EMAIL',
      useDigest: subscription?.useDigest ?? false,
      schedule: parsed
        ? { ...parsed, time: parsed.time || DEFAULT_SCHEDULE.time }
        : { ...DEFAULT_SCHEDULE },
    };
  });
}

function emailSubscription({
  configurationId,
  useDigest,
  schedule,
}: DigestRow): DigestSubscription {
  return {
    digestConfiguration: { id: configurationId },
    preferredChannel: 'EMAIL',
    useDigest,
    ...(useDigest && { cronExpression: toCron(schedule) }),
  };
}

export function toSubscriptions(
  rows: DigestRow[],
  saved: DigestSubscription[],
): DigestSubscription[] {
  const sms: DigestSubscription[] = [];
  for (const { digestConfiguration, preferredChannel, useDigest, cronExpression } of saved) {
    if (preferredChannel === 'SMS') {
      sms.push({
        digestConfiguration: { id: digestConfiguration.id },
        preferredChannel,
        useDigest,
        ...(cronExpression !== undefined && { cronExpression }),
      });
    }
  }
  return [...sms, ...rows.filter((row) => row.channel === 'EMAIL').map(emailSubscription)];
}

/** How many editable notifications would save differently from how they were loaded. */
export function countDigestChanges(saved: DigestRow[], rows: DigestRow[]): number {
  return rows.filter(
    (row, index) =>
      row.channel === 'EMAIL' &&
      JSON.stringify(emailSubscription(row)) !== JSON.stringify(emailSubscription(saved[index])),
  ).length;
}

const rowSchema = rowFields.superRefine(({ useDigest, channel, schedule }, context) => {
  if (!useDigest || channel === 'SMS') return;
  for (const field of invalidScheduleFields(schedule)) {
    context.addIssue({
      code: 'custom',
      path: ['schedule', field],
      message: SCHEDULE_ERRORS[field],
    });
  }
});

export const digestFormSchema = z.object({ rows: z.array(rowSchema) });
