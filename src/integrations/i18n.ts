import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import HttpBackend from 'i18next-http-backend';
import { initReactI18next } from 'react-i18next';
import { SUPPORTED_LANGUAGES } from '@/lib/config';
import { IsolatingICU } from '@/lib/isolate-values';

export const defaultNS = 'translation' as const;

// Catalogs are fetched, not bundled, so a deployment can correct a language without a rebuild.
export function initI18n() {
  return i18n
    .use(IsolatingICU)
    .use(HttpBackend)
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      defaultNS,
      ns: [defaultNS],
      supportedLngs: SUPPORTED_LANGUAGES.map((lang) => lang.code),
      // A supported regional variant resolves to its base catalog.
      load: 'languageOnly',
      fallbackLng: 'en',
      // Keys are flat: t('users.title') is a literal lookup, not a nested path.
      keySeparator: false,
      nsSeparator: false,
      interpolation: {
        escapeValue: false,
      },
      backend: {
        loadPath: `${import.meta.env.BASE_URL}locales/{{lng}}.json`,
      },
      detection: {
        order: ['localStorage', 'navigator'],
        caches: ['localStorage'],
      },
    });
}

export default i18n;
