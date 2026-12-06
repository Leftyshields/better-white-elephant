/**
 * Firestore gameMetrics/{partyId} upserts and Cloud Function triggers (Admin SDK).
 */
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineString } from 'firebase-functions/params';
import admin from 'firebase-admin';
import { getAllDocumentsFromQuery } from './dataRetentionBatch.js';
import {
  buildMetricsDoc,
  parseParamList,
  shouldRecordMetricsForPartyWrite,
} from './gameMetricsLogic.js';

/** Comma-separated host uids treated as internal test hosts (never commit real uids). */
const gameMetricsInternalHostUids = defineString('GAME_METRICS_INTERNAL_HOST_UIDS', { default: '' });
/** Party ids forced to production when title heuristic is wrong (comma-separated). */
const gameMetricsProductionOverridePartyIds = defineString('GAME_METRICS_PRODUCTION_OVERRIDE_PARTY_IDS', {
  default: '',
});

function getGameMetricsConfig() {
  return resolveGameMetricsConfig({
    internalHostUidsParam: () => gameMetricsInternalHostUids.value(),
    productionOverridePartyIdsParam: () => gameMetricsProductionOverridePartyIds.value(),
  });
}

function getDb() {
  if (!admin.apps.length) {
    admin.initializeApp();
  }
  return admin.firestore();
}

/**
 * Whether this party write should load participant seats (engaged peaks), not only participantCount.
 */
function partyWriteNeedsSeatRead(change) {
  if (!change.before?.exists && change.after?.exists) return true;
  if (change.before?.exists && !change.after?.exists) return true;
  const before = change.before.data() ?? {};
  const after = change.after.data() ?? {};
  return before.status !== after.status;
}

/**
 * @param {FirebaseFirestore.Firestore} db
 * @param {string} partyId
 */
export async function loadParticipantSeatDocs(db, partyId) {
  const snap = await db.collection('parties').doc(partyId).collection('participants').get();
  return snap.docs;
}

/**
 * @param {{ internalHostUidsParam?: () => string, productionOverridePartyIdsParam?: () => string }} params
 */
export function resolveGameMetricsConfig(params = {}) {
  const internalRaw = params.internalHostUidsParam?.() ?? '';
  const overrideRaw = params.productionOverridePartyIdsParam?.() ?? '';
  return {
    internalHostUids: parseParamList(internalRaw),
    productionOverridePartyIds: parseParamList(overrideRaw),
  };
}

/**
 * @param {FirebaseFirestore.Firestore} db
 * @param {string} partyId
 * @param {{
 *   party?: Record<string, unknown> | null,
 *   seatDocs?: Array<{ id: string, data: () => Record<string, unknown> }>,
 *   reason: string,
 *   deleted?: boolean,
 *   startedAtApprox?: boolean,
 *   eventStartedAt?: FirebaseFirestore.Timestamp,
 *   config?: { internalHostUids?: string[], productionOverridePartyIds?: string[] },
 * }} options
 */
export async function upsertGameMetrics(db, partyId, options) {
  const now = admin.firestore.Timestamp.now();
  const metricsRef = db.collection('gameMetrics').doc(partyId);

  const seatDocs =
    options.seatDocs ??
    (options.party && !options.deleted
      ? await loadParticipantSeatDocs(db, partyId)
      : []);

  const partyPayload = options.party
    ? { ...options.party, id: partyId }
    : null;

  await db.runTransaction(async (tx) => {
    const prevSnap = await tx.get(metricsRef);
    const prev = prevSnap.exists ? prevSnap.data() : null;

    const built = buildMetricsDoc(prev, partyPayload, seatDocs, now, {
      source: options.reason,
      deleted: options.deleted === true,
      startedAtApprox: options.startedAtApprox,
      eventStartedAt: options.eventStartedAt,
      internalHostUids: options.config?.internalHostUids,
      productionOverridePartyIds: options.config?.productionOverridePartyIds,
    });

    tx.set(metricsRef, built, { merge: false });
  });
}

/**
 * Snapshot metrics for parties about to be deleted by retention (before delete batch commits).
 * @param {FirebaseFirestore.Firestore} db
 * @param {Array<{ id: string, data: () => Record<string, unknown>, ref: FirebaseFirestore.DocumentReference }>} partyDocs
 * @param {*} config
 * @returns {Promise<{ failures: number }>}
 */
export async function snapshotGameMetricsBeforePartyDeletes(db, partyDocs, config) {
  let failures = 0;
  for (const partyDoc of partyDocs) {
    try {
      const party = partyDoc.data();
      const seatDocs = await loadParticipantSeatDocs(db, partyDoc.id);
      await upsertGameMetrics(db, partyDoc.id, {
        party,
        seatDocs,
        reason: 'retention_pre_delete',
        config,
      });
    } catch (err) {
      failures += 1;
      console.error('gameMetrics snapshot before retention delete failed', {
        partyId: partyDoc.id,
        code: err?.code,
        name: err?.name,
      });
    }
  }
  return { failures };
}

/**
 * Retention-only: snapshot metrics before party deletes. Never blocks deletes if config/setup fails.
 * @param {FirebaseFirestore.Firestore} db
 * @param {Array<{ id: string, data: () => Record<string, unknown>, ref: FirebaseFirestore.DocumentReference }>} partyDocs
 * @param {{ getGameMetricsConfig?: () => { internalHostUids: string[], productionOverridePartyIds: string[] } }} [options]
 */
export async function runRetentionMetricsSnapshotBeforeDeletes(db, partyDocs, options = {}) {
  const loadConfig = options.getGameMetricsConfig ?? getGameMetricsConfig;
  try {
    const config = loadConfig();
    return await snapshotGameMetricsBeforePartyDeletes(db, partyDocs, config);
  } catch (err) {
    console.error('gameMetrics retention setup failed; continuing party deletes', {
      code: err?.code,
      name: err?.name,
      message: err?.message,
    });
    return { failures: 0, skipped: true };
  }
}

export { shouldRecordMetricsForPartyWrite, getGameMetricsConfig };

/**
 * Aggregate game metrics: one doc per party in gameMetrics/{partyId}.
 */
export const recordGameMetrics = onDocumentWritten(
  {
    document: 'parties/{partyId}',
    region: 'us-central1',
  },
  async (event) => {
    const change = event.data;
    if (!shouldRecordMetricsForPartyWrite(change)) {
      return;
    }

    const db = getDb();
    const partyId = event.params.partyId;
    const config = getGameMetricsConfig();

    try {
      if (!change.after.exists) {
        const before = change.before.data();
        const seatDocs = await loadParticipantSeatDocs(db, partyId);
        await upsertGameMetrics(db, partyId, {
          party: before,
          seatDocs,
          reason: 'trigger',
          deleted: true,
          config,
        });
        return;
      }

      const party = change.after.data();
      const seatDocs = partyWriteNeedsSeatRead(change)
        ? await loadParticipantSeatDocs(db, partyId)
        : [];

      let eventStartedAt;
      if (change.before?.exists) {
        const beforeStatus = change.before.data()?.status;
        const afterStatus = party?.status;
        if (beforeStatus !== 'ACTIVE' && afterStatus === 'ACTIVE') {
          eventStartedAt = admin.firestore.Timestamp.now();
        }
      } else if (party?.status === 'ACTIVE') {
        eventStartedAt = admin.firestore.Timestamp.now();
      }

      await upsertGameMetrics(db, partyId, {
        party,
        seatDocs,
        reason: 'trigger',
        eventStartedAt,
        config,
      });
    } catch (error) {
      console.error('recordGameMetrics failed', {
        partyId,
        code: error?.code,
        name: error?.name,
      });
    }
  },
);

/**
 * Daily reconciler: recompute abandonment, engaged peaks, and test flags for every party.
 */
export const gameMetricsSweep = onSchedule(
  {
    schedule: 'every day 01:00',
    timeZone: 'UTC',
    region: 'us-central1',
    timeoutSeconds: 540,
  },
  async () => {
    console.log('gameMetricsSweep starting');
    const db = getDb();
    const config = getGameMetricsConfig();
    let processed = 0;
    let errors = 0;

    const allPartyDocs = await getAllDocumentsFromQuery(db.collection('parties'));
    for (const partyDoc of allPartyDocs) {
      try {
        const seatDocs = await loadParticipantSeatDocs(db, partyDoc.id);
        await upsertGameMetrics(db, partyDoc.id, {
          party: partyDoc.data(),
          seatDocs,
          reason: 'sweep',
          startedAtApprox: true,
          config,
        });
        processed += 1;
      } catch (error) {
        errors += 1;
        console.error('gameMetricsSweep party failed', {
          partyId: partyDoc.id,
          code: error?.code,
          name: error?.name,
        });
      }
    }

    console.log('gameMetricsSweep completed', { processed, errors });
    return { processed, errors };
  },
);