import { describe, expect, it } from 'vitest';
import { TOUR_TOKENS } from '@/features/onboarding/components/tour-text';
import ar from '../../../../public/locales/ar.json';
import en from '../../../../public/locales/en.json';
import es from '../../../../public/locales/es.json';
import fr from '../../../../public/locales/fr.json';
import pt from '../../../../public/locales/pt.json';

const tokens = (text: string) => [...text.matchAll(/<(\w+)\/>/g)].map(([, name]) => name).sort();

const tourCopy = Object.entries(en).filter(([key]) => key.startsWith('onboarding.'));

describe('tour copy tokens', () => {
  it('uses only tokens the tour can draw', () => {
    const unknown = tourCopy.flatMap(([key, text]) =>
      tokens(text)
        .filter((name) => !(name in TOUR_TOKENS))
        .map((name) => `${key}: <${name}/>`),
    );
    expect(unknown).toEqual([]);
  });

  it('keeps every English text within 35 words, each point counted on its own', () => {
    const long = tourCopy
      .map(([key, text]) => `${key}: ${text.split(/\s+/).filter(Boolean).length}`)
      .filter((entry) => Number(entry.split(': ').at(-1)) > 35);
    expect(long).toEqual([]);
  });

  it.each(Object.entries({ ar, es, fr, pt }))('keeps every token in %s', (_language, catalog) => {
    const translations: Record<string, string> = catalog;
    const differ = tourCopy
      .filter(([key, text]) => tokens(translations[key] ?? '').join() !== tokens(text).join())
      .map(([key]) => key);
    expect(differ).toEqual([]);
  });
});
