import { liveQuery } from 'dexie';
import { useEffect, useMemo, useRef } from 'react';
import {
  batchApprovable,
  batchQuantityEditable,
  batchText,
  matchesBaseline,
} from '@/features/requisitions/lib/batch';
import {
  readBatchSessionMarker,
  writeBatchSessionMarker,
} from '@/features/requisitions/lib/batch-session-markers';
import {
  BATCH_DRAFT_VERSIONS,
  type BatchLine,
  type BatchQuantities,
  type BatchRequisition,
} from '@/features/requisitions/lib/batch-types';
import {
  assertCopyLease,
  beginCopy,
  type CopyLease,
  copyLeaseFor,
} from '@/features/requisitions/lib/offline-copies';
import i18n from '@/integrations/i18n';
import { getLocalDb, LOCAL_TABLES } from '@/integrations/local-db';
import { saveRevisionedDraft } from '@/lib/draft-store';
import { createDraftWriter, type DraftSaveState } from '@/lib/draft-writer';
import { readOwnedRecord } from '@/lib/local-records';
import { isSecureOrigin } from '@/lib/secure-context';
import {
  assertSessionScope,
  getSessionScope,
  getSessionUserId,
  useSessionScope,
} from '@/lib/session-scope';

export type BatchLocalDraft = {
  draftId: string;
  userId: string;
  formatVersion: number;
  revision: number;
  baselineModifiedDate: string;
  baselineStatus: string;
  approvedQuantities: Record<string, string>;
  bulkZero?: boolean;
  unresolvedApproval?: { attemptedAt: string };
};

export function useBatchDrafts(records: readonly BatchRequisition[]) {
  const scope = useSessionScope();
  const previous = useRef<BatchDrafts | null>(null);
  const controller = useMemo(
    () => createBatchDrafts(records, scope, previous.current?.memory()),
    [records, scope],
  );
  useEffect(() => {
    previous.current = controller;
    controller.activate();
    return controller.dispose;
  }, [controller]);
  return controller;
}

export type BatchDrafts = ReturnType<typeof createBatchDrafts>;
type BatchMemory = Map<
  string,
  {
    base: BatchRequisition;
    changes: Record<string, string>;
    bulkZero: boolean;
    unresolved: BatchLocalDraft['unresolvedApproval'];
    outdated: boolean;
  }
>;
function createBatchDrafts(
  records: readonly BatchRequisition[],
  scope: number,
  memory?: { scope: number; entries: BatchMemory },
) {
  const userId = getSessionUserId();
  const db = isSecureOrigin && userId ? getLocalDb() : undefined;
  const table = db?.table<BatchLocalDraft, string>(LOCAL_TABLES.requisitionBatchDrafts);
  const entries = new Map(
    records.map((base) => {
      const previous = !db && memory?.scope === scope ? memory.entries.get(base.id) : undefined;
      return [
        base.id,
        {
          base,
          expected: undefined as BatchLocalDraft | undefined,
          lease: copyLeaseFor(base) as CopyLease | undefined,
          changes: { ...previous?.changes } as Record<string, string>,
          bulkZero: previous?.bulkZero ?? false,
          unresolved: previous?.unresolved,
          outdated:
            !!previous &&
            (previous.outdated ||
              ((previous.bulkZero || !!Object.keys(previous.changes).length) &&
                (previous.base.modifiedDate !== base.modifiedDate ||
                  previous.base.status !== base.status))),
        },
      ];
    }),
  );
  let active = false;
  let unsubscribe: (() => void) | undefined;
  let ready = false;
  let status: DraftSaveState = { status: 'loading' };
  const listeners = new Map<string, Set<() => void>>();
  const versions = new Map<string, number>();
  const emit = (key: string) => {
    if (!active || scope !== getSessionScope()) return;
    versions.set(key, (versions.get(key) ?? 0) + 1);
    for (const listener of listeners.get(key) ?? []) listener();
  };
  const publish = (next: DraftSaveState) => {
    if (next.status === status.status && next.error === status.error) return;
    status = next;
    emit('status');
  };
  let projection: BatchQuantities | undefined;
  const notifyRecord = (id: string) => {
    projection = undefined;
    const entry = entries.get(id);
    for (const line of entry?.base.requisitionLineItems ?? []) {
      emit(`${id}:${line.id}`);
      emit(`product:${line.orderable.id}`);
    }
    emit(`record:${id}`);
    emit('totals');
    emit('meta');
    emit('dirty');
  };
  const loadRecord = async (id: string) => {
    const entry = entries.get(id);
    if (!entry) return;
    if (!db) {
      const marker = userId ? readBatchSessionMarker(userId, id) : undefined;
      entry.unresolved = marker ? { attemptedAt: marker.attemptedAt } : undefined;
      entry.expected = marker
        ? {
            draftId: id,
            userId: marker.userId,
            formatVersion: 1,
            revision: 0,
            baselineModifiedDate: marker.baselineModifiedDate,
            baselineStatus: marker.baselineStatus,
            approvedQuantities: {},
            unresolvedApproval: entry.unresolved,
          }
        : undefined;
      notifyRecord(id);
      return;
    }
    entry.lease ??= await beginCopy(id);
    await assertCopyLease(entry.lease);
    const stored = await readOwnedRecord<BatchLocalDraft>(LOCAL_TABLES.requisitionBatchDrafts, id, {
      formats: BATCH_DRAFT_VERSIONS,
    });
    assertSessionScope(scope);
    entry.expected = stored;
    entry.outdated = !!stored && !matchesBaseline(entry.base, stored);
    entry.changes = { ...stored?.approvedQuantities };
    entry.bulkZero = stored?.bulkZero ?? false;
    entry.unresolved = stored?.unresolvedApproval;
    notifyRecord(id);
  };
  let loaded: Promise<void> | undefined;
  const load = () =>
    (loaded ??= Promise.all([...entries.keys()].map(loadRecord)).then(() => {
      assertSessionScope(scope);
      ready = true;
      publish({ status: 'saved' });
      emit('meta');
    }));
  const states = new Map<string, DraftSaveState>();
  const writers = new Map(
    [...entries].map(([id, entry]) => [
      id,
      createDraftWriter<{
        changes: Record<string, string>;
        bulkZero: boolean;
        unresolved: BatchLocalDraft['unresolvedApproval'];
      }>(
        async (value) => {
          await load();
          assertSessionScope(scope);
          if (!db || !table || !userId) return;
          entry.expected = await saveRevisionedDraft({
            db,
            table,
            sessionScope: scope,
            expected: entry.expected,
            tables: [LOCAL_TABLES.requisitionCopyLifecycles],
            read: async () => {
              if (entry.lease) await assertCopyLease(entry.lease);
              return table.get(id);
            },
            next: (stored) =>
              Object.keys(value.changes).length || value.bulkZero || value.unresolved
                ? {
                    draftId: id,
                    userId,
                    formatVersion: value.bulkZero ? 2 : 1,
                    revision: (stored?.revision ?? 0) + 1,
                    baselineModifiedDate: entry.base.modifiedDate,
                    baselineStatus: entry.base.status,
                    approvedQuantities: value.changes,
                    ...(value.bulkZero && { bulkZero: true }),
                    unresolvedApproval: value.unresolved,
                  }
                : undefined,
          });
          assertSessionScope(scope);
        },
        (next) => {
          states.set(id, next);
          const all = [...states.values()];
          const combined = ['conflict', 'failed', 'saving', 'loading']
            .map((status) => all.find((s) => s.status === status))
            .find(Boolean);
          publish(combined ?? { status: 'saved' });
        },
      ),
    ]),
  );
  const enqueue = (id: string) => {
    const entry = entries.get(id);
    if (!entry) return;
    if (db)
      writers.get(id)?.enqueue({
        changes: { ...entry.changes },
        bulkZero: entry.bulkZero,
        unresolved: entry.unresolved,
      });
  };
  const writable = (id: string) => {
    const entry = entries.get(id);
    return ready && !!entry && batchApprovable(entry.base) && !entry.outdated && !entry.unresolved;
  };
  const api = {
    deviceAvailable: !!db,
    ready: () => ready,
    memory: () => ({ scope, entries }),
    subscribe(key: string, listener: () => void) {
      let group = listeners.get(key);
      if (!group) {
        group = new Set();
        listeners.set(key, group);
      }
      group.add(listener);
      return () => {
        group.delete(listener);
      };
    },
    version: (key: string) => versions.get(key) ?? 0,
    subscribeStatus: (listener: () => void) => api.subscribe('status', listener),
    getStatus: () => status,
    text: (id: string, line: BatchLine) => {
      const entry = entries.get(id);
      return batchText(line, entry?.changes, entry?.bulkZero);
    },
    dirty: () => [...entries.values()].some((e) => e.bulkZero || Object.keys(e.changes).length > 0),
    quantities: (): BatchQuantities =>
      (projection ??= Object.fromEntries(
        [...entries].map(([id, entry]) => [
          id,
          entry.bulkZero
            ? Object.fromEntries(
                entry.base.requisitionLineItems.map((line) => [
                  line.id,
                  batchText(line, entry.changes, true),
                ]),
              )
            : entry.changes,
        ]),
      )),
    bulkZeroIds: () =>
      new Set([...entries].filter(([, entry]) => entry.bulkZero).map(([id]) => id)),
    canSetAllApprovedZero: () => [...entries.keys()].some(writable),
    setAllApprovedZero() {
      assertSessionScope(scope);
      let count = 0;
      for (const [id, entry] of entries) {
        if (!writable(id) || !entry.base.requisitionLineItems.length) continue;
        entry.bulkZero = true;
        entry.changes = {};
        count += entry.base.requisitionLineItems.length;
        enqueue(id);
        notifyRecord(id);
      }
      return count;
    },
    outdated: (id: string) => entries.get(id)?.outdated ?? false,
    unresolved: (id: string) => !!entries.get(id)?.unresolved,
    unresolvedChanged(id: string, fresh: BatchRequisition | undefined) {
      const e = entries.get(id);
      return (
        !!e?.unresolved &&
        !!fresh &&
        !matchesBaseline(
          fresh,
          e.expected ?? {
            baselineModifiedDate: e.base.modifiedDate,
            baselineStatus: e.base.status,
          },
        )
      );
    },
    set(id: string, lineId: string, text: string) {
      assertSessionScope(scope);
      const e = entries.get(id);
      const line = e?.base.requisitionLineItems.find((l) => l.id === lineId);
      if (!e || !line || !batchQuantityEditable(e.base) || !writable(id)) return;
      if (text === batchText(line, undefined, e.bulkZero)) delete e.changes[lineId];
      else e.changes[lineId] = text;
      projection = undefined;
      enqueue(id);
      emit(`${id}:${lineId}`);
      emit(`product:${line.orderable.id}`);
      emit('totals');
      emit(`record:${id}`);
      emit('dirty');
    },
    async flush() {
      await load();
      assertSessionScope(scope);
      const outcomes = await Promise.all([...writers.values()].map((w) => w.flush()));
      assertSessionScope(scope);
      if (outcomes.some((ok) => !ok))
        throw status.error ?? new Error(i18n.t('requisitions.batch.save-failed'));
      publish({ status: 'saved' });
    },
    async clear(
      ids: readonly string[],
      fresh: readonly BatchRequisition[] = records,
      preserveUnresolved = true,
    ) {
      await api.flush();
      assertSessionScope(scope);
      for (const id of ids) {
        const entry = entries.get(id);
        if (!entry) continue;
        if (db && table) {
          try {
            entry.expected = await saveRevisionedDraft({
              db,
              table,
              sessionScope: scope,
              expected: entry.expected,
              tables: [LOCAL_TABLES.requisitionCopyLifecycles],
              read: async () => {
                if (entry.lease) await assertCopyLease(entry.lease);
                return table.get(id);
              },
              next: (stored) =>
                preserveUnresolved && stored?.unresolvedApproval
                  ? {
                      ...stored,
                      revision: stored.revision + 1,
                      approvedQuantities: {},
                      bulkZero: undefined,
                    }
                  : undefined,
            });
          } catch (error) {
            assertSessionScope(scope);
            publish({ status: 'conflict', error });
            throw error;
          }
          assertSessionScope(scope);
        }
        if (!db && userId && !preserveUnresolved) writeBatchSessionMarker(userId, id);
        entry.changes = {};
        entry.bulkZero = false;
        if (!preserveUnresolved) entry.unresolved = undefined;
        entry.base = fresh.find((r) => r.id === id) ?? entry.base;
        entry.outdated = false;
        notifyRecord(id);
      }
    },
    releaseCopies(ids: readonly string[]) {
      assertSessionScope(scope);
      for (const id of ids) {
        const entry = entries.get(id);
        if (entry) entry.lease = undefined;
      }
    },
    async mark(ids: readonly string[], unresolved: boolean) {
      await api.flush();
      assertSessionScope(scope);
      for (const id of ids) {
        const entry = entries.get(id);
        if (!entry) continue;
        const marker = unresolved ? { attemptedAt: new Date().toISOString() } : undefined;
        if (!db) {
          if (!userId) throw new Error(i18n.t('requisitions.batch.save-failed'));
          entry.expected = undefined;
          writeBatchSessionMarker(
            userId,
            id,
            marker
              ? {
                  userId,
                  requisitionId: id,
                  attemptedAt: marker.attemptedAt,
                  baselineModifiedDate: entry.base.modifiedDate,
                  baselineStatus: entry.base.status,
                }
              : undefined,
          );
        }
        entry.unresolved = marker;
        enqueue(id);
        notifyRecord(id);
      }
      await api.flush();
      assertSessionScope(scope);
    },
    async resolve() {
      for (const writer of writers.values()) {
        await writer.wait();
        assertSessionScope(scope);
        writer.clear();
      }
      await Promise.all([...entries.keys()].map(loadRecord));
      assertSessionScope(scope);
      for (const writer of writers.values()) writer.reset();
      publish({ status: 'saved' });
    },
    retry() {
      if (!ready) {
        loaded = undefined;
        publish({ status: 'loading' });
        void load().catch((error) => {
          if (scope === getSessionScope()) publish({ status: 'failed', error });
        });
      }
      for (const writer of writers.values()) writer.retry();
    },
    activate() {
      active = true;
      if (db) {
        const sub = liveQuery(() =>
          db.table(LOCAL_TABLES.requisitionCopyLifecycles).bulkGet([...entries.keys()]),
        ).subscribe(() => {
          for (const [id, entry] of entries)
            if (entry.lease)
              void assertCopyLease(entry.lease).catch((error) => {
                if (active && scope === getSessionScope()) {
                  entry.outdated = true;
                  writers.get(id)?.fail(error, true);
                  notifyRecord(id);
                }
              });
        });
        unsubscribe = () => sub.unsubscribe();
      }
      void load().catch((error) => {
        if (scope === getSessionScope()) publish({ status: 'failed', error });
      });
    },
    dispose() {
      active = false;
      unsubscribe?.();
    },
  };
  return api;
}
