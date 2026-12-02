import { render } from '@testing-library/react';
import type { ParseKeys } from 'i18next';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { TOUR_TOKENS, TourText } from '@/features/onboarding/components/tour-text';
import ar from '../../../../public/locales/ar.json';
import en from '../../../../public/locales/en.json';
import es from '../../../../public/locales/es.json';
import fr from '../../../../public/locales/fr.json';
import pt from '../../../../public/locales/pt.json';

/** Every tag as written, so a malformed one such as `<view />` or `<view>` is caught too. */
const tags = (text: string) => [...text.matchAll(/<[^>]*>/g)].map(([tag]) => tag).sort();
const isKnownToken = (tag: string) => {
  const name = tag.match(/^<(\w+)\/>$/)?.[1];
  return name !== undefined && name in TOUR_TOKENS;
};
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

const tourCopy = Object.entries(en).filter(([key]) => key.startsWith('onboarding.'));

describe('tour copy tokens', () => {
  it('uses only well-formed tokens the tour can draw', () => {
    const unknown = tourCopy.flatMap(([key, text]) =>
      tags(text)
        .filter((tag) => !isKnownToken(tag))
        .map((tag) => `${key}: ${tag}`),
    );
    expect(unknown).toEqual([]);
  });

  it('keeps every English text within 35 words, each point counted on its own', () => {
    const long = tourCopy
      .filter(([, text]) => words(text) > 35)
      .map(([key, text]) => `${key}: ${words(text)}`);
    expect(long).toEqual([]);
  });

  it.each(Object.entries({ ar, es, fr, pt }))('keeps every token in %s', (_language, catalog) => {
    const translations: Record<string, string> = catalog;
    const differ = tourCopy
      .filter(([key, text]) => tags(translations[key] ?? '').join() !== tags(text).join())
      .map(([key]) => key);
    expect(differ).toEqual([]);
  });
});

describe('TourText', () => {
  it('keeps an unknown token readable as its name', () => {
    // The test catalog is empty, so t() returns the key as the text.
    const i18nKey = 'Open <filter/> to narrow the list.' as ParseKeys;
    const { container } = render(createElement(TourText, { i18nKey }));
    expect(container).toHaveTextContent('Open filter to narrow the list.');
  });
});
