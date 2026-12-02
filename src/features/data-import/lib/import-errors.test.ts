import i18n from 'i18next';
import ICU from 'i18next-icu';
import { beforeAll, expect, it } from 'vitest';
import { z } from 'zod';
import { describeImportError } from '@/features/data-import/lib/import-errors';
import { httpError, networkError } from '@/test-utils/http-error';
import en from '../../../../public/locales/en.json';

beforeAll(async () => {
  await i18n.use(ICU).init({
    lng: 'en',
    keySeparator: false,
    nsSeparator: false,
    resources: { en: { translation: en } },
  });
});

const keyed = (status: number, messageKey: string) =>
  httpError(status, { messageKey, message: `Server text for ${messageKey}` });

it.each([
  ['referenceData.error.upload.file.extension.invalid', en['data-import.refused-extension']],
  ['referenceData.error.upload.file.too.large', en['data-import.refused-too-large']],
  ['referenceData.error.upload.file.name.invalid', en['data-import.refused-file-name']],
])('reads %s as refused before anything was saved', (key, explanation) => {
  expect(describeImportError(keyed(400, key), i18n.t)).toEqual({
    kind: 'refused',
    explanation,
    message: `Server text for ${key}`,
  });
});

it.each([
  ['a proxy size refusal', httpError(413)],
  ['a missing right', httpError(403)],
])('reads %s as refused', (_, error) => {
  expect(describeImportError(error, i18n.t)?.kind).toBe('refused');
});

it('keeps the server text beside the partly-saved warning after a later failure', () => {
  expect(
    describeImportError(keyed(400, 'referenceData.error.upload.header.missing'), i18n.t),
  ).toEqual({
    kind: 'uncertain',
    explanation: en['data-import.may-be-partly-saved'],
    message: 'Server text for referenceData.error.upload.header.missing',
  });
});

it('says the import failed beside the partly-saved warning when the server gives no key', () => {
  expect(
    describeImportError(httpError(500, { message: 'Maximum upload size exceeded' }), i18n.t),
  ).toEqual({
    kind: 'uncertain',
    explanation: en['data-import.may-be-partly-saved'],
    message: en['data-import.error-fallback'],
  });
});

it.each([
  ['a server error without text', httpError(500)],
  ['no response', networkError()],
])('keeps the partly-saved warning after %s', (_, error) => {
  const failure = describeImportError(error, i18n.t);
  expect(failure?.kind).toBe('uncertain');
  expect(failure?.explanation).toBe(en['data-import.may-be-partly-saved']);
  expect(failure?.message).not.toBe('');
});

it('says the result could not be read when a finished import returns an unexpected body', () => {
  const unreadable = z.object({ results: z.array(z.string()) }).safeParse({ results: [1] }).error;
  expect(describeImportError(unreadable, i18n.t)).toEqual({
    kind: 'uncertain',
    message: en['data-import.unreadable-result'],
  });
});
