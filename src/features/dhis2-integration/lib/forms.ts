import { z } from 'zod';
import type { ConfigurationDetail, Schedule } from '@/features/dhis2-integration/lib/types';
import {
  cronScheduleSchema,
  invalidScheduleFields,
  parseSchedule,
  toCron,
} from '@/lib/cron-schedule';

export const AUTH_TYPES = ['NONE', 'BASIC', 'BEARER'] as const;

export function targetUrlError(value: string) {
  if (!/^https?:\/\//i.test(value.trim())) return 'dhis2.validation.url';
  try {
    const url = new URL(value);
    if (url.username || url.password) return 'dhis2.validation.url-login';
  } catch {
    return 'dhis2.validation.url';
  }
}

export const configurationSchema = (initialAuth?: (typeof AUTH_TYPES)[number]) =>
  z
    .object({
      name: z.string().trim().min(1, 'dhis2.validation.name'),
      targetUrl: z
        .string()
        .trim()
        .superRefine((value, ctx) => {
          const message = targetUrlError(value);
          if (message) ctx.addIssue({ code: 'custom', message });
        }),
      auth: z.enum(AUTH_TYPES),
      username: z.string(),
      password: z.string(),
      token: z.string(),
    })
    .superRefine(({ auth, username, password, token }, ctx) => {
      if (auth === 'BASIC' && !username.trim())
        ctx.addIssue({ code: 'custom', path: ['username'], message: 'dhis2.validation.username' });
      if (auth === initialAuth) return;
      if (auth === 'BASIC' && !password.trim())
        ctx.addIssue({ code: 'custom', path: ['password'], message: 'dhis2.validation.password' });
      if (auth === 'BEARER' && !token.trim())
        ctx.addIssue({ code: 'custom', path: ['token'], message: 'dhis2.validation.token' });
    });

export type ConfigurationValues = z.infer<ReturnType<typeof configurationSchema>>;

export const EMPTY_CONFIGURATION: ConfigurationValues = {
  name: '',
  targetUrl: '',
  auth: 'NONE',
  username: '',
  password: '',
  token: '',
};

export function configurationValues(detail: ConfigurationDetail): ConfigurationValues {
  const { name, targetUrl, authenticationDetails: auth } = detail;
  return {
    name,
    targetUrl,
    auth: auth?.type ?? 'NONE',
    username: auth?.type === 'BASIC' ? (auth.username ?? '') : '',
    password: '',
    token: '',
  };
}

export class CredentialError extends Error {
  constructor(
    readonly key:
      | 'dhis2.configuration.auth-changed'
      | 'dhis2.configuration.password-unavailable'
      | 'dhis2.configuration.token-unavailable',
  ) {
    super(key);
  }
}

export function credentialsForUpdate(
  values: ConfigurationValues,
  detail: ConfigurationDetail,
  initial: ConfigurationValues,
) {
  const saved = detail.authenticationDetails;
  const fresh = configurationValues(detail);
  if (
    fresh.auth !== initial.auth ||
    fresh.username !== initial.username ||
    fresh.targetUrl !== initial.targetUrl
  )
    throw new CredentialError('dhis2.configuration.auth-changed');
  if (values.auth === 'BASIC' && !values.password.trim()) {
    if (saved?.type !== 'BASIC' || !saved.password)
      throw new CredentialError('dhis2.configuration.password-unavailable');
    return { ...values, password: saved.password };
  }
  if (values.auth === 'BEARER' && !values.token.trim()) {
    if (saved?.type !== 'BEARER' || !saved.token)
      throw new CredentialError('dhis2.configuration.token-unavailable');
    return { ...values, token: saved.token };
  }
  return values;
}

export function configurationBody(values: ConfigurationValues, creating: boolean) {
  const { name, targetUrl, auth, username, password, token } = values;
  const body = { name: name.trim(), targetUrl: targetUrl.trim() };
  if (auth === 'BASIC')
    return {
      ...body,
      authenticationDetails: { type: auth, username: username.trim(), password },
    };
  if (auth === 'BEARER') return { ...body, authenticationDetails: { type: auth, token } };
  return creating ? { ...body, authenticationDetails: {} } : body;
}

const SCHEDULE_ERRORS = {
  time: 'profile.notifications.time-required',
  dayOfMonth: 'cron.invalid-day-of-month',
  cron: 'profile.notifications.cron-invalid',
} as const;

export const scheduleSchema = z.object({
  programId: z.string().nullable(),
  configurationId: z.string().min(1, 'dhis2.validation.configuration'),
  description: z.string(),
  schedule: cronScheduleSchema.superRefine((schedule, ctx) => {
    for (const field of invalidScheduleFields(schedule))
      ctx.addIssue({ code: 'custom', path: [field], message: SCHEDULE_ERRORS[field] });
  }),
});

export type ScheduleValues = z.infer<typeof scheduleSchema>;

export function scheduleValues(record?: Schedule): ScheduleValues {
  return {
    programId: record?.programId ?? null,
    configurationId: record?.configuration.id ?? '',
    description: record?.description ?? '',
    schedule: record
      ? parseSchedule(record.cronExpression)
      : { ...parseSchedule('0 0 0 * * *'), time: '', cron: '' },
  };
}

export function scheduleBody(values: ScheduleValues) {
  return {
    configuration: { id: values.configurationId },
    programId: values.programId || null,
    description: values.description.trim() || null,
    cronExpression: toCron(values.schedule),
  };
}
