import {
  BellIcon,
  CalculatorIcon,
  ChartColumnIcon,
  ClipboardListIcon,
  HouseIcon,
  ListChecksIcon,
  RefrigeratorIcon,
  Settings2Icon,
  TruckIcon,
  WarehouseIcon,
} from 'lucide-react';
import type {
  LiveNavGroup,
  LiveNavItem,
  LiveNavLink,
  NavGroup,
  NavItem,
  NavLink,
  SupportedLanguage,
  TextDirection,
} from '@/lib/types';

export const appConfig = {
  BRAND: 'Malawi OpenLMIS',
} as const;

export const LANGUAGE_METADATA = [
  { code: 'en', name: 'English', dir: 'ltr' },
  { code: 'pt', name: 'Português', dir: 'ltr' },
  { code: 'ar', name: 'العربية', dir: 'rtl' },
  { code: 'es', name: 'Español', dir: 'ltr' },
  { code: 'fr', name: 'Français', dir: 'ltr' },
] as const satisfies readonly SupportedLanguage[];

export const SUPPORTED_LANGUAGES = LANGUAGE_METADATA.filter(({ code }) => code === 'en');

export const DEFAULT_TEXT_DIRECTION: TextDirection = 'ltr';

/** Region subtags are ignored: `ar-EG` resolves through `ar`. */
export function getTextDirection(language: string | undefined): TextDirection {
  const code = language?.split('-')[0];
  return LANGUAGE_METADATA.find((lang) => lang.code === code)?.dir ?? DEFAULT_TEXT_DIRECTION;
}

// Drives both the sidebar and the command palette.
export const NAV_GROUPS: NavGroup[] = [
  {
    items: [
      { titleKey: 'home.title', to: '/home', icon: HouseIcon },
      { titleKey: 'nav.offline-events', to: '/offline-events', icon: ListChecksIcon },
      { titleKey: 'nav.notifications', to: '#', icon: BellIcon },
    ],
  },
  {
    labelKey: 'nav.menu',
    items: [
      {
        titleKey: 'nav.buq',
        icon: CalculatorIcon,
        items: [
          { titleKey: 'nav.buq.prepare', to: '/buq/prepare' },
          { titleKey: 'nav.buq.create-authorize', to: '/buq/create' },
          { titleKey: 'nav.buq.approve', to: '/buq/approve' },
          { titleKey: 'nav.buq.national-approvals', to: '/buq/national-approval' },
        ],
      },
      {
        titleKey: 'nav.cce',
        icon: RefrigeratorIcon,
        items: [{ titleKey: 'nav.cce.inventory', to: '/cce/inventory' }],
      },
      {
        titleKey: 'nav.orders',
        icon: TruckIcon,
        items: [
          { titleKey: 'nav.orders.fulfill', to: '/orders/fulfillment' },
          { titleKey: 'nav.orders.proof-of-delivery', to: '/orders/proof-of-delivery' },
          { titleKey: 'nav.orders.view', to: '/orders/view' },
        ],
      },
      {
        titleKey: 'nav.reports',
        icon: ChartColumnIcon,
        items: [{ titleKey: 'nav.reports.view', to: '/reports' }],
      },
      {
        titleKey: 'nav.requisitions',
        icon: ClipboardListIcon,
        items: [
          {
            titleKey: 'nav.requisitions.create-orders',
            to: '/requisitions/create-orders',
            flag: 'SHOW_REQUISITION_LESS_ORDER',
          },
          { titleKey: 'nav.requisitions.create-authorize', to: '/requisitions/initiate' },
          { titleKey: 'nav.requisitions.approve', to: '/requisitions/approve' },
          { titleKey: 'nav.requisitions.convert-to-order', to: '/requisitions/convert' },
          { titleKey: 'nav.requisitions.view', to: '/requisitions/view' },
        ],
      },
      {
        titleKey: 'nav.stock-management',
        icon: WarehouseIcon,
        items: [
          { titleKey: 'nav.stock-management.unpack', to: '/stock-management/unpack' },
          { titleKey: 'nav.stock-management.issue', to: '/stock-management/issue' },
          { titleKey: 'nav.stock-management.receive', to: '/stock-management/receive' },
          {
            titleKey: 'nav.stock-management.physical-inventory',
            to: '/stock-management/physical-inventory',
          },
          { titleKey: 'nav.stock-management.adjustments', to: '/stock-management/adjustments' },
          {
            titleKey: 'nav.stock-management.stock-on-hand',
            to: '/stock-management/stock-on-hand',
          },
          {
            titleKey: 'nav.stock-management.transaction-history',
            to: '/stock-management/transaction-history',
          },
        ],
      },
      {
        titleKey: 'nav.administration',
        icon: Settings2Icon,
        items: [
          { titleKey: 'nav.administration.manage-buq', to: '/administration/manage-buq' },
          { titleKey: 'nav.administration.data-export', to: '/administration/data-export' },
          { titleKey: 'nav.administration.data-import', to: '/administration/data-import' },
          { titleKey: 'nav.administration.reports', to: '/administration/reports' },
          {
            titleKey: 'nav.administration.report-categories',
            to: '/administration/report-categories',
          },
          { titleKey: 'nav.administration.equipment', to: '/administration/equipment-catalog' },
          { titleKey: 'nav.administration.facilities', to: '/administration/facilities' },
          { titleKey: 'nav.administration.facility-types', to: '/administration/facility-types' },
          {
            titleKey: 'nav.administration.geographic-zones',
            to: '/administration/geographic-zones',
          },
          {
            titleKey: 'nav.administration.ideal-stock-amounts',
            to: '/administration/ideal-stock-amounts',
          },
          { titleKey: 'nav.administration.lots', to: '/administration/lots' },
          {
            titleKey: 'nav.administration.one-network-integration',
            to: '/administration/one-network-integration',
          },
          { titleKey: 'nav.administration.products', to: '/administration/products' },
          {
            titleKey: 'nav.administration.processing-schedules',
            to: '/administration/processing-schedules',
          },
          { titleKey: 'nav.administration.programs', to: '/administration/programs' },
          { titleKey: 'nav.administration.reasons', to: '/administration/reasons' },
          {
            titleKey: 'nav.administration.rejection-reason-category',
            to: '/administration/rejection-reason-categories',
          },
          {
            titleKey: 'nav.administration.rejection-reason',
            to: '/administration/rejection-reasons',
          },
          {
            titleKey: 'nav.administration.requisition-groups',
            to: '/administration/requisition-groups',
          },
          {
            titleKey: 'nav.administration.requisition-templates',
            to: '/administration/requisition-templates',
          },
          { titleKey: 'nav.administration.roles', to: '/administration/roles' },
          {
            titleKey: 'nav.administration.service-accounts',
            to: '/administration/service-accounts',
          },
          {
            titleKey: 'nav.administration.supervisory-nodes',
            to: '/administration/supervisory-nodes',
          },
          { titleKey: 'nav.administration.supply-lines', to: '/administration/supply-lines' },
          { titleKey: 'nav.administration.supply-partners', to: '/administration/supply-partners' },
          {
            titleKey: 'nav.administration.system-notifications',
            to: '/administration/system-notifications',
          },
          { titleKey: 'nav.administration.users', to: '/administration/users' },
          {
            titleKey: 'nav.administration.valid-destinations',
            to: '/administration/valid-destinations',
          },
          { titleKey: 'nav.administration.valid-sources', to: '/administration/valid-sources' },
        ],
      },
    ],
  },
];

const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

export const isNavParent = <T extends NavItem | LiveNavItem>(
  item: T,
): item is Extract<T, { items: unknown }> => 'items' in item;

const isLiveLink = (link: NavLink): link is LiveNavLink => link.to !== '#';

/** The nav without pages not migrated yet; a section shows once one of its pages is live. */
export const LIVE_NAV_GROUPS: LiveNavGroup[] = NAV_GROUPS.map((group) => ({
  ...group,
  items: group.items.flatMap((item): LiveNavItem[] => {
    if (!isNavParent(item)) return isLiveLink(item) ? [item] : [];
    const items = item.items.filter(isLiveLink);
    return items.length > 0 ? [{ ...item, items }] : [];
  }),
})).filter((group) => group.items.length > 0);

export type NavTrailItem = { titleKey: NavItem['titleKey']; to?: NavLink['to'] };

/** The nav entries leading to `pathname`, or to the entry it sits below; empty off the nav. */
export function getNavTrail(pathname: string): NavTrailItem[] {
  return (
    findNavTrail((to) => to === pathname) ??
    findNavTrail((to) => to !== '#' && pathname.startsWith(`${to}/`)) ??
    []
  );
}

export function isNavActive(pathname: string, to: NavLink['to']): boolean {
  return getNavTrail(pathname).at(-1)?.to === to;
}

/** The crumbs after Home: the nav trail, then the page's own `crumbKey` when it has one. */
export function getBreadcrumbTrail(
  pathname: string,
  crumbKey?: NavTrailItem['titleKey'],
): NavTrailItem[] {
  const navTrail = getNavTrail(pathname).filter((item) => item.to !== '/home');
  return crumbKey ? [...navTrail, { titleKey: crumbKey }] : navTrail;
}

function findNavTrail(matches: (to: NavLink['to']) => boolean): NavTrailItem[] | undefined {
  for (const item of NAV_ITEMS) {
    if (!isNavParent(item)) {
      if (matches(item.to)) return [{ titleKey: item.titleKey, to: item.to }];
      continue;
    }
    const child = item.items.find((link) => matches(link.to));
    if (child) return [{ titleKey: item.titleKey }, { titleKey: child.titleKey, to: child.to }];
  }
  return undefined;
}
