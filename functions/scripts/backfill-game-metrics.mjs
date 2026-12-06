#!/usr/bin/env node
/**
 * One-off backfill: parties -> gameMetrics. DRY RUN by default; pass --write to persist.
 * Never updates or deletes parties, participants, or gifts.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import admin from 'firebase-admin';
import { upsertGameMetrics } from '../gameMetrics.js';
import { parseParamList, classifyTest } from '../gameMetricsLogic.js';
import {
  capturePartiesFingerprint,
  partiesFingerprintUnchanged,
  resolveBackfillProjectId,
} from './backfill-game-metrics-lib.mjs';

export { capturePartiesFingerprint, partiesFingerprintUnchanged, resolveBackfillProjectId };

function parseArgs(argv) {
  const write = argv.includes('--write');
  return { write };
}

export async function runBackfillGameMetrics(db, options = {}) {
  const write = options.write === true;
  const config = {
    internalHostUids: options.internalHostUids ?? [],
    productionOverridePartyIds: options.productionOverridePartyIds ?? [],
  };

  const report = {
    dryRun: !write,
    partyCount: 0,
    byStatus: {},
    testCount: 0,
    peakSeatsMax: 0,
    written: 0,
  };

  const setCalls = { count: 0 };

  let partiesBeforeWrite = null;
  if (write) {
    partiesBeforeWrite = await capturePartiesFingerprint(db);
  }

  const partiesSnap = await db.collection('parties').get();
  report.partyCount = partiesSnap.size;

  for (const partyDoc of partiesSnap.docs) {
    const party = partyDoc.data();
    const status = party?.status ?? 'UNKNOWN';
    report.byStatus[status] = (report.byStatus[status] ?? 0) + 1;

    const seatsSnap = await partyDoc.ref.collection('participants').get();
    const seatIds = seatsSnap.docs.map((d) => d.id);
    const test = classifyTest({ ...party, id: partyDoc.id }, seatIds, config);
    if (test.isTest) report.testCount += 1;
    report.peakSeatsMax = Math.max(report.peakSeatsMax, party?.participantCount ?? 0);

    if (write) {
      await upsertGameMetrics(db, partyDoc.id, {
        party,
        seatDocs: seatsSnap.docs,
        reason: 'backfill',
        startedAtApprox: true,
        config,
      });
      setCalls.count += 1;
      report.written += 1;
    }

    if (!write) {
      console.log(
        JSON.stringify({
          partyId: partyDoc.id,
          status,
          isTest: test.isTest,
          testReasons: test.testReasons,
          participantCount: party?.participantCount ?? 0,
        }),
      );
    }
  }

  if (write && partiesBeforeWrite) {
    const partiesAfterWrite = await capturePartiesFingerprint(db);
    if (!partiesFingerprintUnchanged(partiesBeforeWrite, partiesAfterWrite)) {
      throw new Error('backfill mutated parties collection (count or latest updatedAt changed)');
    }
    report.partiesUnchanged = true;
  }

  report.setCalls = setCalls.count;
  return report;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  const argv = process.argv.slice(2);
  const resolved = resolveBackfillProjectId(argv);
  if ('error' in resolved) {
    if (resolved.error === 'missing') {
      console.error('backfill-game-metrics: --project <id> is required');
    } else {
      console.error(
        `backfill-game-metrics: --project ${resolved.projectId} does not match GOOGLE_CLOUD_PROJECT/GCLOUD_PROJECT (${resolved.cloudProject})`,
      );
    }
    process.exit(1);
  }

  const { projectId } = resolved;
  console.log(`backfill-game-metrics: target project ${projectId}`);

  const { write } = parseArgs(argv);
  if (!admin.apps.length) {
    admin.initializeApp({ projectId });
  }
  const db = admin.firestore();
  const internalHostUids = parseParamList(process.env.GAME_METRICS_INTERNAL_HOST_UIDS ?? '');
  const productionOverridePartyIds = parseParamList(
    process.env.GAME_METRICS_PRODUCTION_OVERRIDE_PARTY_IDS ?? '',
  );

  try {
    const report = await runBackfillGameMetrics(db, {
      write,
      internalHostUids,
      productionOverridePartyIds,
    });

    const outPath = '/workspace/sor-analytics/backfill-report.json';
    try {
      writeFileSync(outPath, JSON.stringify(report, null, 2));
    } catch {
      writeFileSync('backfill-report.json', JSON.stringify(report, null, 2));
    }

    console.log(JSON.stringify(report));
  } catch (err) {
    console.error(err?.message ?? err);
    process.exit(1);
  }
}