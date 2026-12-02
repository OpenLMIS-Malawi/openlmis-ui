import { isAxiosError } from 'axios';
import type { TFunction } from 'i18next';
import { ZodError } from 'zod';
import { apiErrorText, serverMessageKey } from '@/lib/api-error';

/** `refused`: nothing was imported; `uncertain`: earlier files may already be saved. */
export type ImportFailure = {
  kind: 'refused' | 'uncertain';
  explanation?: string;
  message: string;
};

const REFUSAL_EXPLANATIONS = {
  'referenceData.error.upload.file.extension.invalid': 'data-import.refused-extension',
  'referenceData.error.upload.file.too.large': 'data-import.refused-too-large',
  'referenceData.error.upload.file.name.invalid': 'data-import.refused-file-name',
} as const;

const isRefusalKey = (key: string): key is keyof typeof REFUSAL_EXPLANATIONS =>
  Object.hasOwn(REFUSAL_EXPLANATIONS, key);

export function describeImportError(error: unknown, t: TFunction): ImportFailure | null {
  const message = apiErrorText(error, 'data-import.error-fallback', t, { write: true });
  if (message === null) return null;
  const status = isAxiosError(error) ? error.response?.status : undefined;
  if (status === 413) return { kind: 'refused', message: t('file-transfer.file-too-large') };
  const key = serverMessageKey(error);
  if (status === 400 && key && isRefusalKey(key))
    return { kind: 'refused', explanation: t(REFUSAL_EXPLANATIONS[key]), message };
  // The right is checked before the server reads the archive.
  if (status === 403) return { kind: 'refused', message };
  if (error instanceof ZodError)
    return { kind: 'uncertain', message: t('data-import.unreadable-result') };
  const partlySaved = t('data-import.may-be-partly-saved');
  if (!key) return { kind: 'uncertain', message: partlySaved };
  return { kind: 'uncertain', explanation: partlySaved, message };
}

/** Only OpenLMIS error keys, so emails, usernames and free text never reach the console. */
export const isErrorKey = (text: string) => /^[a-z][A-Za-z]*\.error(\.[\w-]+)+$/.test(text);
