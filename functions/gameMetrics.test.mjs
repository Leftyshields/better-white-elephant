/**
 * Tests for gameMetrics upsert and retention snapshot helpers.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  runRetentionMetricsSnapshotBeforeDeletes,
  snapshotGameMetricsBeforePartyDeletes,
  upsertGameMetrics,
} from './gameMetrics.js';
import { runBackfillGameMetrics } from './scripts/backfill-game-metrics.mjs';

function makeFakeDb() {
  const metrics = new Map();
  const participants = new Map();

  const docRef = (collection, id) => ({
    path: `${collection}/${id}`,
    async get() {
      if (collection === 'gameMetrics') {
        const data = metrics.get(id);
        return { exists: data != null, data: () => data };
      }
      return { exists: false, data: () => undefined };
    },
    collection(name) {
      const key = `${collection}/${id}/${name}`;
      return {
        async get() {
          const docs = participants.get(key) ?? [];
          return { docs };
        },
      };
    },
  });

  return {
    metrics,
    partiesUpdated: 0,
    collection(name) {
      return {
        doc(id) {
          return docRef(name, id);
        },
      };
    },
    async runTransaction(fn) {
      const tx = {
        async get(ref) {
          return ref.get();
        },
        set(ref, data) {
          const id = ref.path.split('/')[1];
          metrics.set(id, { ...data });
        },
      };
      await fn(tx);
    },
  };
}

test('upsertGameMetrics writes one gameMetrics doc per party', async () => {
  const db = makeFakeDb();
  const party = {
    adminId: 'host-fake-010',
    status: 'LOBBY',
    title: 'Night',
    participantCount: 1,
    createdAt: { toMillis: () => 1 },
    updatedAt: { toMillis: () => 1 },
    config: {},
  };
  await upsertGameMetrics(db, 'party-upsert-1', {
    party,
    seatDocs: [{ id: 'host-fake-010', data: () => ({}) }],
    reason: 'trigger',
    config: {},
  });
  assert.equal(db.metrics.size, 1);
  const row = db.metrics.get('party-upsert-1');
  assert.equal(row.partyId, 'party-upsert-1');
  assert.equal(row.completionRecorded, false);
});

test('backfill dry run performs zero gameMetrics writes', async () => {
  const metrics = new Map();
  let setCalls = 0;
  const db = {
    collection(name) {
      if (name !== 'parties') throw new Error('unexpected collection');
      return {
        async get() {
          return {
            size: 1,
            docs: [
              {
                id: 'party-backfill-1',
                data: () => ({
                  status: 'LOBBY',
                  adminId: 'host-fake-011',
                  participantCount: 1,
                  config: {},
                }),
                ref: {
                  collection: () => ({
                    get: async () => ({ docs: [{ id: 'host-fake-011', data: () => ({}) }] }),
                  }),
                },
              },
            ],
          };
        },
        doc() {
          return {
            update: () => {
              throw new Error('backfill must not update parties');
            },
            delete: () => {
              throw new Error('backfill must not delete parties');
            },
          };
        },
      };
    },
    async runTransaction(fn) {
      const tx = {
        async get() {
          return { exists: false, data: () => undefined };
        },
        set(_ref, data) {
          setCalls += 1;
          metrics.set('party-backfill-1', data);
        },
      };
      await fn(tx);
    },
  };

  const report = await runBackfillGameMetrics(db, { write: false });
  assert.equal(setCalls, 0);
  assert.equal(report.written, 0);
  assert.equal(report.dryRun, true);
});

test('backfill --write writes one doc per party and is idempotent', async () => {
  const store = new Map();
  const party = {
    status: 'ENDED',
    adminId: 'host-fake-012',
    participantCount: 2,
    endedAt: { toMillis: () => 100 },
    createdAt: { toMillis: () => 50 },
    updatedAt: { toMillis: () => 100 },
    config: { returnToStart: false },
    gameState: { turnOrder: ['a', 'b'], history: [] },
  };

  const db = {
    collection(name) {
      if (name === 'gameMetrics') {
        return {
          doc(id) {
            return {
              path: `gameMetrics/${id}`,
              get: async () => ({
                exists: store.has(id),
                data: () => store.get(id),
              }),
            };
          },
        };
      }
      return {
        async get() {
          return {
            size: 1,
            docs: [
              {
                id: 'party-idem',
                data: () => party,
                ref: {
                  collection: () => ({
                    get: async () => ({
                      docs: [{ id: 'host-fake-012', data: () => ({ hasGift: true }) }],
                    }),
                  }),
                },
              },
            ],
          };
        },
      };
    },
    async runTransaction(fn) {
      const tx = {
        async get(ref) {
          const id = ref.path.split('/')[1];
          return { exists: store.has(id), data: () => store.get(id) };
        },
        set(ref, data) {
          const id = ref.path.split('/')[1];
          store.set(id, JSON.parse(JSON.stringify(data)));
        },
      };
      await fn(tx);
    },
  };

  await runBackfillGameMetrics(db, { write: true });
  const first = store.get('party-idem');
  await runBackfillGameMetrics(db, { write: true });
  const second = store.get('party-idem');
  assert.equal(first.partyId, second.partyId);
  assert.equal(first.outcome, second.outcome);
  assert.equal(first.completionRecorded, second.completionRecorded);
  assert.equal(first.peakSeats, second.peakSeats);
  assert.equal(first.peakEngagedSeats, second.peakEngagedSeats);
  assert.equal(first.isTest, second.isTest);
  assert.equal(first.source, second.source);
});

test('runRetentionMetricsSnapshotBeforeDeletes continues when getGameMetricsConfig throws', async () => {
  let deleteWouldRun = false;
  const db = {
    collection: () => ({
      doc: () => ({
        collection: () => ({
          get: async () => {
            deleteWouldRun = true;
            return { docs: [] };
          },
        }),
      }),
    }),
  };
  const r = await runRetentionMetricsSnapshotBeforeDeletes(db, [], {
    getGameMetricsConfig: () => {
      throw new Error('param load failed');
    },
  });
  assert.equal(r.skipped, true);
  assert.equal(r.failures, 0);
  assert.equal(deleteWouldRun, false);
});

test('snapshotGameMetricsBeforePartyDeletes counts failures but does not throw', async () => {
  const failingDb = {
    collection: () => ({
      doc: () => ({
        collection: () => ({
          get: async () => {
            throw new Error('read fail');
          },
        }),
      }),
    }),
  };
  const partyDocs = [{ id: 'p-fail', data: () => ({ status: 'ENDED' }) }];
  const r = await snapshotGameMetricsBeforePartyDeletes(failingDb, partyDocs, {});
  assert.equal(r.failures, 1);
});