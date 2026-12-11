const malawiModule = 'malawi';
const templates = `/reports/templates/${malawiModule}`;
const orderTemplate = `${templates}/3c9d1e80-1e45-4adb-97d9-208b6fdceeec`;
const pickPackTemplate = `${templates}/583ccc35-88b7-48a8-9193-6c4857d3ff60`;

export const MALAWI_REPORTS = {
  healthCentreOrders: {
    module: malawiModule,
    templateId: 'f28d0ebd-7276-4453-bc3c-48556a4bd25a',
  },
  requisition: {
    pdf: (id: string) => `/reports/requisitions/${encodeURIComponent(id)}/print`,
  },
  stockOnHand: {
    pdf: '/reports/stockCardSummaries/print',
  },
  physicalInventory: {
    pdf: (id: string) => `/reports/physicalInventories/${encodeURIComponent(id)}`,
  },
  order: {
    pdf: `${orderTemplate}/pdf`,
    csv: `${orderTemplate}/csv`,
  },
  pickPack: {
    pdf: `${pickPackTemplate}/pdf`,
  },
  proofOfDelivery: {
    pdf: (id: string) => `/reports/proofsOfDelivery/${encodeURIComponent(id)}/print`,
  },
} as const;
