import { describe, expect, it } from 'vitest';
import {
  getBreadcrumbTrail,
  getNavTrail,
  getTextDirection,
  isNavActive,
  isNavParent,
  LANGUAGE_METADATA,
  LIVE_NAV_GROUPS,
  SUPPORTED_LANGUAGES,
} from '@/lib/config';

describe('getTextDirection', () => {
  it('returns the configured direction for a supported language', () => {
    expect(getTextDirection('en')).toBe('ltr');
    expect(getTextDirection('pt')).toBe('ltr');
    expect(getTextDirection('ar')).toBe('rtl');
  });

  it('resolves regional variants through their base language', () => {
    expect(getTextDirection('ar-EG')).toBe('rtl');
    expect(getTextDirection('pt-BR')).toBe('ltr');
  });

  it('falls back to ltr for unknown or missing languages', () => {
    expect(getTextDirection('he')).toBe('ltr');
    expect(getTextDirection(undefined)).toBe('ltr');
    expect(getTextDirection('')).toBe('ltr');
  });

  it('declares a direction for every supported language', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(['ltr', 'rtl']).toContain(lang.dir);
    }
  });

  it('retains Spanish and French with native names and left-to-right text', () => {
    expect(LANGUAGE_METADATA).toContainEqual({ code: 'es', name: 'Español', dir: 'ltr' });
    expect(LANGUAGE_METADATA).toContainEqual({ code: 'fr', name: 'Français', dir: 'ltr' });
    expect(getTextDirection('es-MX')).toBe('ltr');
    expect(getTextDirection('fr-CA')).toBe('ltr');
  });
});

describe('getNavTrail', () => {
  it('returns a top-level page on its own', () => {
    expect(getNavTrail('/home')).toEqual([{ titleKey: 'home.title', to: '/home' }]);
  });

  it('leads a nested page with its section, which has no page of its own', () => {
    expect(getNavTrail('/administration/users')).toEqual([
      { titleKey: 'nav.administration' },
      { titleKey: 'nav.administration.users', to: '/administration/users' },
    ]);
  });

  it("gives a page below a nav entry that entry's trail", () => {
    expect(getNavTrail('/administration/users/u1/roles')).toEqual([
      { titleKey: 'nav.administration' },
      { titleKey: 'nav.administration.users', to: '/administration/users' },
    ]);
  });

  it('places Service Accounts under Administration', () => {
    expect(getNavTrail('/administration/service-accounts')).toEqual([
      { titleKey: 'nav.administration' },
      {
        titleKey: 'nav.administration.service-accounts',
        to: '/administration/service-accounts',
      },
    ]);
  });

  it('places Facility Types under Administration', () => {
    expect(getNavTrail('/administration/facility-types')).toEqual([
      { titleKey: 'nav.administration' },
      { titleKey: 'nav.administration.facility-types', to: '/administration/facility-types' },
    ]);
  });

  it('places Facilities and a page below it under Administration', () => {
    const facilities = [
      { titleKey: 'nav.administration' },
      { titleKey: 'nav.administration.facilities', to: '/administration/facilities' },
    ];
    expect(getNavTrail('/administration/facilities')).toEqual(facilities);
    expect(getNavTrail('/administration/facilities/new')).toEqual(facilities);
  });

  it('places Programs under Administration', () => {
    expect(getNavTrail('/administration/programs')).toEqual([
      { titleKey: 'nav.administration' },
      { titleKey: 'nav.administration.programs', to: '/administration/programs' },
    ]);
  });

  it('places Roles under Administration', () => {
    expect(getNavTrail('/administration/roles')).toEqual([
      { titleKey: 'nav.administration' },
      { titleKey: 'nav.administration.roles', to: '/administration/roles' },
    ]);
  });

  it('places Products under Administration', () => {
    expect(getNavTrail('/administration/products')).toEqual([
      { titleKey: 'nav.administration' },
      { titleKey: 'nav.administration.products', to: '/administration/products' },
    ]);
  });

  it('places Valid Destinations and Valid Sources under Administration', () => {
    expect(getNavTrail('/administration/valid-destinations')).toEqual([
      { titleKey: 'nav.administration' },
      {
        titleKey: 'nav.administration.valid-destinations',
        to: '/administration/valid-destinations',
      },
    ]);
    expect(getNavTrail('/administration/valid-sources')).toEqual([
      { titleKey: 'nav.administration' },
      { titleKey: 'nav.administration.valid-sources', to: '/administration/valid-sources' },
    ]);
  });

  it('does not match a path that only starts with the same letters', () => {
    expect(getNavTrail('/administration/users-archive')).toEqual([]);
  });

  it('is empty for a path outside the nav', () => {
    expect(getNavTrail('/login')).toEqual([]);
  });

  it('leaves Settings out of the nav, since it lives in the account menu', () => {
    expect(getNavTrail('/settings/theme')).toEqual([]);
    expect(getBreadcrumbTrail('/settings/theme', 'system-settings.title')).toEqual([
      { titleKey: 'system-settings.title' },
    ]);
  });
});

describe('getBreadcrumbTrail', () => {
  it('is empty on Home, which the breadcrumbs always start with', () => {
    expect(getBreadcrumbTrail('/home')).toEqual([]);
  });

  it('follows the nav for a nav page', () => {
    expect(getBreadcrumbTrail('/administration/users')).toEqual([
      { titleKey: 'nav.administration' },
      { titleKey: 'nav.administration.users', to: '/administration/users' },
    ]);
  });

  it('ends a page below a nav entry with its own crumb', () => {
    expect(getBreadcrumbTrail('/administration/users/u1/roles', 'users.roles')).toEqual([
      { titleKey: 'nav.administration' },
      { titleKey: 'nav.administration.users', to: '/administration/users' },
      { titleKey: 'users.roles' },
    ]);
  });

  it('gives a page outside the nav its own crumb', () => {
    expect(getBreadcrumbTrail('/profile', 'profile.title')).toEqual([
      { titleKey: 'profile.title' },
    ]);
  });

  it('is empty for a page outside the nav without a crumb', () => {
    expect(getBreadcrumbTrail('/login')).toEqual([]);
  });
});

describe('LIVE_NAV_GROUPS', () => {
  const items = LIVE_NAV_GROUPS.flatMap((group) => group.items);
  const links = items.flatMap((item) => (isNavParent(item) ? item.items : [item]));

  it('leaves out pages that are not migrated yet', () => {
    expect(links.map((link) => String(link.to))).not.toContain('#');
  });

  it('keeps sections with live pages and drops empty sections', () => {
    const sections = items.filter(isNavParent);
    expect(sections.every((section) => section.items.length > 0)).toBe(true);

    const sectionKeys = sections.map((section) => section.titleKey);
    expect(sectionKeys).toContain('nav.buq');
    expect(sectionKeys).toContain('nav.reports');
    expect(sectionKeys).toContain('nav.administration');
  });

  it('drops a group left with nothing in it', () => {
    expect(LIVE_NAV_GROUPS.every((group) => group.items.length > 0)).toBe(true);
  });
});

describe('isNavActive', () => {
  it('marks the entry a page is, or sits below', () => {
    expect(isNavActive('/administration/users', '/administration/users')).toBe(true);
    expect(isNavActive('/administration/users/u1/roles', '/administration/users')).toBe(true);
    expect(isNavActive('/administration/users', '/administration/roles')).toBe(false);
    expect(isNavActive('/profile', '/home')).toBe(false);
  });
});
