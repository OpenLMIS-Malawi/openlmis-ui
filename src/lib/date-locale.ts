import type { Locale } from 'react-day-picker';
import type { LANGUAGE_METADATA } from '@/lib/config';

type LanguageCode = (typeof LANGUAGE_METADATA)[number]['code'];

const loadEnglish = () => import('react-day-picker/locale/en-US').then((module) => module.enUS);

// Loaded only with a calendar, so no page pays for the date libraries until it shows one.
const DATE_LOCALES: Record<LanguageCode, () => Promise<Locale>> = {
  en: loadEnglish,
  pt: () => import('react-day-picker/locale/pt').then((module) => module.pt),
  ar: () => import('react-day-picker/locale/ar').then((module) => module.ar),
  es: () => import('react-day-picker/locale/es').then((module) => module.es),
  fr: () => import('react-day-picker/locale/fr').then((module) => module.fr),
};

export function loadDateLocale(language: string | undefined): Promise<Locale> {
  const code = language?.split('-')[0] as LanguageCode;
  return (DATE_LOCALES[code] ?? loadEnglish)();
}
