import { expect, it } from 'vitest';
import {
  configurationSchema,
  configurationValues,
  credentialsForUpdate,
} from '@/features/dhis2-integration/lib/forms';

const configuration = { id: '1', name: 'Monthly', targetUrl: 'https://example.invalid' };
const basic = {
  ...configuration,
  authenticationDetails: { type: 'BASIC', username: 'operator', password: 'fresh-password' },
} as const;
const bearer = {
  ...configuration,
  authenticationDetails: { type: 'BEARER', token: 'fresh-token' },
} as const;

it('fills blank credentials from the latest read only for the same authentication type', () => {
  const values = configurationValues(basic);
  expect(credentialsForUpdate(values, basic).password).toBe('fresh-password');
  expect(credentialsForUpdate(configurationValues(bearer), bearer).token).toBe('fresh-token');
  expect(() => credentialsForUpdate(values, bearer)).toThrow(
    'dhis2.configuration.password-unavailable',
  );
  expect(() => credentialsForUpdate(configurationValues(configuration), basic)).toThrow(
    'dhis2.configuration.auth-changed',
  );
});

it('requires a new credential when switching types and preserves the replacement', () => {
  const values = configurationValues(bearer);
  const schema = configurationSchema('BASIC');
  expect(schema.safeParse(values).success).toBe(false);
  const replacement = schema.parse({ ...values, token: 'replacement' });
  expect(credentialsForUpdate(replacement, basic).token).toBe('replacement');
  expect(configurationSchema('BEARER').safeParse(configurationValues(basic)).success).toBe(false);
});

it.each([basic, bearer])('refuses to save when the stored credential is unavailable', (detail) => {
  const values = configurationValues(detail);
  expect(() =>
    credentialsForUpdate(values, {
      ...configuration,
      authenticationDetails: { type: detail.authenticationDetails.type },
    }),
  ).toThrow(
    detail === basic
      ? 'dhis2.configuration.password-unavailable'
      : 'dhis2.configuration.token-unavailable',
  );
});
