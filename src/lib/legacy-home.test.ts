import { expect, it } from 'vitest';
import { legacyHome } from '@/lib/legacy-home';

it.each([
  ['/v2/', '/'],
  ['/', '/'],
  ['/a/b/', '/a/'],
])('returns the parent of app base %s', (base, home) => {
  expect(legacyHome(base)).toBe(home);
});

it('uses the configured address without adding a slash', () => {
  expect(legacyHome('/v2/', '/legacy')).toBe('/legacy');
});
