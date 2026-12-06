/**
 * Pure helpers for backfill-game-metrics CLI (no Firebase imports).
 */

/**
 * @param {string[]} argv
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ projectId: string } | { error: 'missing' | 'mismatch', projectId?: string, cloudProject?: string }}
 */
export function resolveBackfillProjectId(argv, env = process.env) {
  const projectIdx = argv.indexOf('--project');
  const projectId = projectIdx >= 0 ? argv[projectIdx + 1] : undefined;
  if (!projectId || projectId.startsWith('--')) {
    return { error: 'missing' };
  }
  const cloudProject = env.GOOGLE_CLOUD_PROJECT || env.GCLOUD_PROJECT;
  if (cloudProject && cloudProject !== projectId) {
    return { error: 'mismatch', projectId, cloudProject };
  }
  return { projectId };
}

/**
 * @param {FirebaseFirestore.Firestore} db
 */
export async function capturePartiesFingerprint(db) {
  const partiesSnap = await db.collection('parties').get();
  let latestUpdatedAtMs = null;
  for (const partyDoc of partiesSnap.docs) {
    const updatedAt = partyDoc.data()?.updatedAt;
    const ms = updatedAt?.toMillis?.() ?? null;
    if (ms != null && (latestUpdatedAtMs == null || ms > latestUpdatedAtMs)) {
      latestUpdatedAtMs = ms;
    }
  }
  return { count: partiesSnap.size, latestUpdatedAtMs };
}

export function partiesFingerprintUnchanged(before, after) {
  return (
    before.count === after.count && before.latestUpdatedAtMs === after.latestUpdatedAtMs
  );
}