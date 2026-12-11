import Dexie, { type Table } from 'dexie';
import { useLoginData } from '@/features/auth/store/login-data';

type DatabaseOwner = {
  deployment: string;
  userId: string;
};

export const localDatabaseName = ({ deployment, userId }: DatabaseOwner) =>
  `openlmis-ui:${deployment}:${userId}`;

function deployment() {
  const server = (import.meta.env.DEV && import.meta.env.VITE_API_PROXY_TARGET) || location.origin;
  return `${server}${import.meta.env.BASE_URL}`;
}

let database: Dexie | null = null;

export function getLocalDbUserId() {
  const userId = useLoginData.getState().referenceDataUserId;
  if (!userId) throw new Error('No one is signed in, so there is no local database to open.');
  return userId;
}

export function getLocalDb(): Dexie {
  const userId = getLocalDbUserId();

  if (!database) {
    database = new Dexie(localDatabaseName({ deployment: deployment(), userId }));
    database.version(1).stores({});
    database.version(2).stores({ physicalInventoryDrafts: 'draftId' });
    database.version(7).stores({
      physicalInventoryDrafts: 'draftId',
      offlineAccess: 'userId',
      adjustmentDownloads: '[facilityId+programId]',
      stockEventDrafts: 'draftId, [kind+facilityId+programId+state]',
      stockEventQueue: '++sequence, &localEventId, [status+sequence]',
      stockEventSyncErrors: '&localEventId',
      stockEventReceipts: '[draftId+revision], &localEventId',
    });
    database.version(8).stores({
      adjustmentDownloads: null,
      homeStockDownloads: '[facilityId+programId]',
    });
    database.version(9).stores({ stockCardHistory: 'id, fetchedAt' });
    database.version(10).stores({ stockCardHistory: null });
    database.version(11).stores({ stockCardHistory: 'id' });
    database.version(12).stores({ receiveCatalogDownloads: '[facilityId+programId]' });
    database.version(13).stores({
      physicalInventoryDrafts: 'draftId, [facilityId+programId]',
      physicalInventoryReference: 'draftId',
    });
    database.version(14).stores({ requisitionDrafts: 'draftId' });
    database.version(15).stores({ requisitionBatchDrafts: 'draftId' });
    database.version(16).stores({
      requisitionCopies: 'id',
      requisitionCopyLifecycles: 'id',
      requisitionAccess: 'userId',
    });
    database.version(17).stores({
      requisitionCopies: 'id, *batch.requestedIds',
      requisitionDrafts: 'draftId',
    });
    // Viewed stock thresholds and inventory category order are additive stored fields.
    database.version(18).stores({});
  }
  return database;
}

useLoginData.subscribe((state, previous) => {
  if (state.referenceDataUserId === previous.referenceDataUserId) return;
  database?.close();
  database = null;
});

export const LOCAL_TABLES = {
  offlineAccess: 'offlineAccess',
  homeStockDownloads: 'homeStockDownloads',
  receiveCatalogDownloads: 'receiveCatalogDownloads',
  stockCardHistory: 'stockCardHistory',
  requisitionCopies: 'requisitionCopies',
  requisitionCopyLifecycles: 'requisitionCopyLifecycles',
  requisitionAccess: 'requisitionAccess',
  requisitionDrafts: 'requisitionDrafts',
  requisitionBatchDrafts: 'requisitionBatchDrafts',
  physicalInventoryDrafts: 'physicalInventoryDrafts',
  physicalInventoryReference: 'physicalInventoryReference',
  stockEventDrafts: 'stockEventDrafts',
  stockEventQueue: 'stockEventQueue',
  stockEventSyncErrors: 'stockEventSyncErrors',
  stockEventReceipts: 'stockEventReceipts',
} as const;

export type LocalTableName = (typeof LOCAL_TABLES)[keyof typeof LOCAL_TABLES];
export const localTable = <T = unknown>(name: LocalTableName): Table<T> =>
  getLocalDb().table<T>(name);
