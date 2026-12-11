export const createQueryKeys = <T extends string>(scope: T) => ({
  all: [scope] as const,
  list: (params?: Record<string, unknown>) => [scope, 'list', params] as const,
  detail: (id: string) => [scope, 'detail', id] as const,
});

/** Register each feature's scope here, e.g. `facilities: createQueryKeys('facilities')`. */
export const queryKeys = {
  appConfiguration: createQueryKeys('appConfiguration'),
  auth: createQueryKeys('auth'),
  availableRequisitionColumns: createQueryKeys('availableRequisitionColumns'),
  buq: createQueryKeys('buq'),
  catalogItems: createQueryKeys('catalogItems'),
  dashboardReports: createQueryKeys('dashboardReports'),
  dhis2: createQueryKeys('dhis2'),
  facilities: createQueryKeys('facilities'),
  facilityOperators: createQueryKeys('facilityOperators'),
  facilityTypeApprovedProducts: createQueryKeys('facilityTypeApprovedProducts'),
  facilityTypes: createQueryKeys('facilityTypes'),
  geographicLevels: createQueryKeys('geographicLevels'),
  geographicZones: createQueryKeys('geographicZones'),
  home: createQueryKeys('home'),
  inventoryItems: createQueryKeys('inventoryItems'),
  localeSettings: createQueryKeys('localeSettings'),
  lots: createQueryKeys('lots'),
  oneNetwork: {
    status: ['oneNetwork', 'status'] as const,
    switch: ['oneNetwork', 'switch'] as const,
    unconfirmed: ['oneNetwork', 'unconfirmed'] as const,
  },
  orderableDisplayCategories: createQueryKeys('orderableDisplayCategories'),
  orderables: createQueryKeys('orderables'),
  orders: createQueryKeys('orders'),
  organizations: createQueryKeys('organizations'),
  physicalInventories: createQueryKeys('physicalInventories'),
  physicalInventoryProducts: createQueryKeys('physicalInventoryProducts'),
  processingPeriods: createQueryKeys('processingPeriods'),
  processingSchedules: createQueryKeys('processingSchedules'),
  profile: createQueryKeys('profile'),
  programs: createQueryKeys('programs'),
  proofsOfDelivery: createQueryKeys('proofsOfDelivery'),
  reasons: createQueryKeys('reasons'),
  rejectionReasonCategories: createQueryKeys('rejectionReasonCategories'),
  rejectionReasons: createQueryKeys('rejectionReasons'),
  reportCategories: createQueryKeys('reportCategories'),
  reportParameterOptions: createQueryKeys('reportParameterOptions'),
  reportTemplates: createQueryKeys('reportTemplates'),
  requisitions: createQueryKeys('requisitions'),
  requisitionGroups: createQueryKeys('requisitionGroups'),
  requisitionTemplates: createQueryKeys('requisitionTemplates'),
  requisitionUnskipSetting: createQueryKeys('requisitionUnskipSetting'),
  rights: createQueryKeys('rights'),
  roles: createQueryKeys('roles'),
  serviceAccounts: createQueryKeys('serviceAccounts'),
  stockCards: createQueryKeys('stockCards'),
  stockCardSummaries: createQueryKeys('stockCardSummaries'),
  stockEvents: createQueryKeys('stockEvents'),
  supplyLines: createQueryKeys('supplyLines'),
  supervisoryNodes: createQueryKeys('supervisoryNodes'),
  supplyPartners: createQueryKeys('supplyPartners'),
  systemNotifications: createQueryKeys('systemNotifications'),
  tradeItems: createQueryKeys('tradeItems'),
  users: {
    ...createQueryKeys('users'),
    lists: ['users', 'list'] as const,
    lockouts: ['users', 'lockouts'] as const,
    matches: ['users', 'matches'] as const,
    every: ['users', 'every'] as const,
  },
  validDestinations: createQueryKeys('validDestinations'),
  validReasons: createQueryKeys('validReasons'),
  validSources: createQueryKeys('validSources'),
} as const;

export const userRightsKey = (userId: string) => [...queryKeys.auth.all, 'rights', userId] as const;

export const userRecordKey = (userId: string) =>
  [...queryKeys.users.all, 'record', userId] as const;

/** Without a user, every user's programs, as a program save refreshes them. */
export const userProgramsKey = (userId?: string) =>
  [...queryKeys.users.all, 'programs', ...(userId ? [userId] : [])] as const;

export const deviceQueryKey = (key: readonly unknown[]) => [...key, 'device'] as const;

export const stockCardDeviceKey = (id: string) => deviceQueryKey(queryKeys.stockCards.detail(id));
export const stockPickerFacilitiesKey = () =>
  [...queryKeys.facilities.all, 'minimal', 'stock-picker'] as const;

export const homeStockBundleKeys = {
  products: (ids: string[], generation: string) =>
    ['home-stock-bundle', generation, 'products', ids.toSorted()] as const,
  lots: (ids: string[], generation: string) =>
    ['home-stock-bundle', generation, 'lots', ids.toSorted()] as const,
  cards: (filter: Record<string, unknown>) =>
    [...queryKeys.stockEvents.list(filter), 'home-stock-bundle'] as const,
  reasons: (filter: Record<string, unknown>) =>
    [...queryKeys.validReasons.list(filter), 'home-stock-bundle'] as const,
};

export const homeReportQueryKey = (userId?: string) =>
  queryKeys.dashboardReports.list({
    showOnHomePage: true,
    ...(userId === undefined ? {} : { userId }),
  });
