/**
 * Pure helpers for gameMetrics aggregate docs (no Firebase I/O).
 */

export const SCHEMA_VERSION = 1;

/** @readonly */
export const ABANDONMENT_THRESHOLDS = {
  /** LOBBY with partyDate: abandoned when now is more than this many ms after partyDate (3 days). */
  LOBBY_DAYS_PAST_PARTY_DATE: 3,
  /** LOBBY with no partyDate: abandoned after this idle period with no activity (7 days). */
  LOBBY_IDLE_NO_DATE_MS: 7 * 24 * 60 * 60 * 1000,
  /** ACTIVE: abandoned after this idle period without updatedAt movement (24 hours). */
  ACTIVE_IDLE_MS: 24 * 60 * 60 * 1000,
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const TITLE_TEST_REGEX = /\b(play)?test/i;

/** Keys allowed on a gameMetrics document (no personal data). */
export const GAME_METRICS_ALLOWED_KEYS = new Set([
  'partyId',
  'schemaVersion',
  'createdAt',
  'partyDate',
  'startedAt',
  'startedAtApprox',
  'endedAt',
  'lastActivityAt',
  'status',
  'outcome',
  'abandonedAt',
  'abandonReason',
  'isTest',
  'testReasons',
  'peakSeats',
  'peakEngagedSeats',
  'playersAtStart',
  'playersAtEnd',
  'actionCount',
  'stealCount',
  'boomerang',
  'durationSeconds',
  'source',
  'completionRecorded',
  'firstRecordedAt',
  'updatedAt',
]);

/**
 * @param {import('firebase-admin/firestore').Timestamp | null | undefined} ts
 * @returns {number | null}
 */
export function timestampToMillis(ts) {
  if (!ts) return null;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts === 'number') return ts;
  return null;
}

/**
 * @param {Record<string, unknown>} seat
 */
function seatIsEngaged(seat) {
  return seat?.ready === true || seat?.hasGift === true;
}

/**
 * @param {string} partyAdminId
 * @param {Array<{ id: string, data: () => Record<string, unknown> }>} seatDocs
 */
export function countEngagedSeats(partyAdminId, seatDocs) {
  let count = 0;
  for (const doc of seatDocs) {
    const id = doc.id ?? doc;
    const data = typeof doc.data === 'function' ? doc.data() : doc;
    if (id === partyAdminId || seatIsEngaged(data)) {
      count += 1;
    }
  }
  return count;
}

/**
 * @param {Record<string, unknown>} party
 * @param {string[]} participantIds — seat document ids (uids); only prefixes are inspected
 * @param {{ internalHostUids?: string[], productionOverridePartyIds?: string[] }} config
 */
export function classifyTest(party, participantIds, config = {}) {
  const internalHostUids = config.internalHostUids ?? [];
  const productionOverridePartyIds = config.productionOverridePartyIds ?? [];
  const partyId = String(party?.id ?? party?.partyId ?? '');

  if (productionOverridePartyIds.includes(partyId)) {
    return { isTest: false, testReasons: ['override_production'] };
  }

  const reasons = [];
  const adminId = String(party?.adminId ?? '');

  for (const pid of participantIds) {
    if (String(pid).startsWith('bot_')) {
      reasons.push('bot');
      break;
    }
  }

  if (adminId.startsWith('test-admin-')) {
    reasons.push('fixture');
  }

  const title = String(party?.title ?? '');
  if (TITLE_TEST_REGEX.test(title)) {
    reasons.push('title');
  }

  if (adminId && internalHostUids.includes(adminId)) {
    reasons.push('internal_host');
  }

  return {
    isTest: reasons.length > 0,
    testReasons: reasons,
  };
}

/**
 * Merge sticky isTest: once true, stays true.
 * @param {{ isTest?: boolean, testReasons?: string[] }} prev
 * @param {{ isTest: boolean, testReasons: string[] }} computed
 */
export function mergeStickyIsTest(prev, computed) {
  if (prev?.isTest === true) {
    const mergedReasons = [...new Set([...(prev.testReasons ?? []), ...computed.testReasons])];
    return { isTest: true, testReasons: mergedReasons };
  }
  return computed;
}

/**
 * @param {Record<string, unknown> | null | undefined} gameState
 */
export function metricsFromGameState(gameState) {
  const history = Array.isArray(gameState?.history) ? gameState.history : [];
  const stealCount = history.filter((entry) => entry?.type === 'STEAL').length;
  const turnOrder = Array.isArray(gameState?.turnOrder) ? gameState.turnOrder : [];
  return {
    actionCount: history.length,
    stealCount,
    playersAtStart: turnOrder.length > 0 ? turnOrder.length : null,
    playersAtEnd: turnOrder.length > 0 ? turnOrder.length : null,
  };
}

/**
 * First ACTIVE transition: use trigger time; backfill uses history[0].timestamp when flagged.
 * @param {Record<string, unknown>} party
 * @param {{ startedAtApprox?: boolean }} opts
 */
export function resolveStartedAt(party, prev, opts = {}) {
  if (prev?.startedAt) {
    return {
      startedAt: prev.startedAt,
      startedAtApprox: prev.startedAtApprox === true,
    };
  }

  const status = party?.status;
  if (status === 'ACTIVE' || status === 'ENDED') {
    if (opts.startedAtApprox && party?.gameState?.history?.[0]?.timestamp) {
      return {
        startedAt: party.gameState.history[0].timestamp,
        startedAtApprox: true,
      };
    }
    if (opts.eventStartedAt) {
      return { startedAt: opts.eventStartedAt, startedAtApprox: false };
    }
  }

  return { startedAt: null, startedAtApprox: false };
}

/**
 * @param {Record<string, unknown> | null} prev
 * @param {Record<string, unknown> | null} party — null when party doc deleted
 * @param {Array<{ id: string, data: () => Record<string, unknown> }>} seatDocs
 * @param {import('firebase-admin/firestore').Timestamp} now
 * @param {{
 *   source: string,
 *   internalHostUids?: string[],
 *   productionOverridePartyIds?: string[],
 *   startedAtApprox?: boolean,
 *   eventStartedAt?: import('firebase-admin/firestore').Timestamp,
 *   deleted?: boolean,
 * }} opts
 */
export function buildMetricsDoc(prev, party, seatDocs, now, opts) {
  const partyId = party?.id ?? prev?.partyId;
  if (!partyId) {
    throw new Error('buildMetricsDoc requires partyId');
  }

  const participantIds = seatDocs.map((d) => d.id);
  const partyForTest = party ? { ...party, id: partyId } : { id: partyId, adminId: prev?.adminId };
  const testClass = mergeStickyIsTest(
    prev,
    classifyTest(partyForTest, participantIds, {
      internalHostUids: opts.internalHostUids,
      productionOverridePartyIds: opts.productionOverridePartyIds,
    }),
  );

  const participantCount = party?.participantCount ?? prev?.peakSeats ?? 0;
  const observedEngaged =
    party && seatDocs.length > 0
      ? countEngagedSeats(String(party.adminId ?? ''), seatDocs)
      : (prev?.peakEngagedSeats ?? 0);

  const peakSeats = Math.max(
    prev?.peakSeats ?? 0,
    typeof participantCount === 'number' ? participantCount : 0,
  );
  const peakEngagedSeats = Math.max(prev?.peakEngagedSeats ?? 0, observedEngaged);

  let status = party?.status ?? prev?.status ?? 'DELETED';
  if (opts.deleted && status !== 'ENDED' && status !== 'CANCELLED') {
    status = 'DELETED';
  }

  const started = resolveStartedAt(party ?? {}, prev, {
    startedAtApprox: opts.startedAtApprox,
    eventStartedAt: opts.eventStartedAt,
  });

  let endedAt = prev?.endedAt ?? null;
  let completionRecorded = prev?.completionRecorded === true;
  if (party?.status === 'ENDED') {
    endedAt = party.endedAt ?? endedAt;
    if (!completionRecorded) {
      completionRecorded = true;
    }
  }

  const gs = party?.gameState;
  const fromGs = metricsFromGameState(gs);
  const actionCount =
    party?.status === 'ENDED'
      ? (fromGs.actionCount || prev?.actionCount || 0)
      : Math.max(prev?.actionCount ?? 0, fromGs.actionCount ?? 0);
  const stealCount =
    party?.status === 'ENDED'
      ? (fromGs.stealCount || prev?.stealCount || 0)
      : Math.max(prev?.stealCount ?? 0, fromGs.stealCount ?? 0);

  let playersAtStart = prev?.playersAtStart ?? null;
  let playersAtEnd = prev?.playersAtEnd ?? null;
  if (party?.status === 'ACTIVE' && playersAtStart == null && fromGs.playersAtStart != null) {
    playersAtStart = fromGs.playersAtStart;
  }
  if (party?.status === 'ENDED' && fromGs.playersAtEnd != null) {
    playersAtEnd = fromGs.playersAtEnd;
  }

  const startedMs = timestampToMillis(started.startedAt);
  const endedMs = timestampToMillis(endedAt);
  const durationSeconds =
    startedMs != null && endedMs != null
      ? Math.max(0, Math.round((endedMs - startedMs) / 1000))
      : (prev?.durationSeconds ?? null);

  const lastActivityAt = party?.updatedAt ?? prev?.lastActivityAt ?? party?.createdAt ?? now;

  const draft = {
    partyId,
    schemaVersion: SCHEMA_VERSION,
    createdAt: party?.createdAt ?? prev?.createdAt ?? null,
    partyDate: party?.date ?? prev?.partyDate ?? null,
    startedAt: started.startedAt,
    startedAtApprox: started.startedAtApprox,
    endedAt,
    lastActivityAt,
    status,
    outcome: prev?.outcome ?? 'open',
    abandonedAt: prev?.abandonedAt ?? null,
    abandonReason: prev?.abandonReason ?? null,
    isTest: testClass.isTest,
    testReasons: testClass.testReasons,
    peakSeats,
    peakEngagedSeats,
    playersAtStart,
    playersAtEnd,
    actionCount,
    stealCount,
    boomerang:
      party?.config?.returnToStart ??
      prev?.boomerang ??
      null,
    durationSeconds,
    source: opts.source ?? prev?.source ?? 'trigger',
    completionRecorded,
    firstRecordedAt: prev?.firstRecordedAt ?? now,
    updatedAt: now,
  };

  const withOutcome = classifyOutcome(draft, now, ABANDONMENT_THRESHOLDS);
  assertOnlyAllowedKeys(withOutcome);
  return withOutcome;
}

/**
 * @param {Record<string, unknown>} metrics
 * @param {import('firebase-admin/firestore').Timestamp | number} now
 * @param {typeof ABANDONMENT_THRESHOLDS} thresholds
 */
export function classifyOutcome(metrics, now, thresholds = ABANDONMENT_THRESHOLDS) {
  const nowMs = typeof now === 'number' ? now : timestampToMillis(now) ?? Date.now();
  const status = metrics.status;

  if (status === 'ENDED') {
    return {
      ...metrics,
      outcome: 'completed',
      abandonedAt: null,
      abandonReason: null,
    };
  }

  if (status === 'CANCELLED') {
    return {
      ...metrics,
      outcome: 'cancelled',
      abandonedAt: null,
      abandonReason: null,
    };
  }

  const createdMs = timestampToMillis(metrics.createdAt) ?? 0;
  const lastMs = Math.max(
    createdMs,
    timestampToMillis(metrics.lastActivityAt) ?? createdMs,
  );

  if (status === 'LOBBY' || status === 'DELETED') {
    const partyDateMs = timestampToMillis(metrics.partyDate);
    if (partyDateMs != null) {
      const cutoff = partyDateMs + thresholds.LOBBY_DAYS_PAST_PARTY_DATE * MS_PER_DAY;
      if (nowMs > cutoff) {
        return {
          ...metrics,
          outcome: 'abandoned',
          abandonedAt: metrics.abandonedAt ?? metrics.updatedAt,
          abandonReason: metrics.abandonReason ?? 'lobby_stale',
        };
      }
    } else if (nowMs - lastMs >= thresholds.LOBBY_IDLE_NO_DATE_MS) {
      return {
        ...metrics,
        outcome: 'abandoned',
        abandonedAt: metrics.abandonedAt ?? metrics.updatedAt,
        abandonReason: metrics.abandonReason ?? 'lobby_stale',
      };
    }
  }

  if (status === 'ACTIVE') {
    if (nowMs - lastMs >= thresholds.ACTIVE_IDLE_MS) {
      return {
        ...metrics,
        outcome: 'abandoned',
        abandonedAt: metrics.abandonedAt ?? metrics.updatedAt,
        abandonReason: metrics.abandonReason ?? 'active_stale',
      };
    }
  }

  return {
    ...metrics,
    outcome: 'open',
    abandonedAt: null,
    abandonReason: null,
  };
}

/**
 * @param {Record<string, unknown>} doc
 */
export function assertOnlyAllowedKeys(doc) {
  for (const key of Object.keys(doc)) {
    if (!GAME_METRICS_ALLOWED_KEYS.has(key)) {
      throw new Error(`Forbidden gameMetrics field: ${key}`);
    }
  }
  const forbiddenPersonal = [
    'title',
    'hostDisplayName',
    'adminId',
    'email',
    'organizerKey',
    'participantId',
    'uid',
  ];
  for (const key of forbiddenPersonal) {
    if (key in doc) {
      throw new Error(`Forbidden personal field on gameMetrics: ${key}`);
    }
  }
}

/**
 * Whether the party write should update gameMetrics (created, status change, participantCount).
 * @param {import('firebase-functions/v2/firestore').Change<FirebaseFirestore.DocumentSnapshot> | null} change
 */
export function shouldRecordMetricsForPartyWrite(change) {
  if (!change?.after?.exists && change?.before?.exists) {
    return true;
  }
  if (!change?.after?.exists) {
    return false;
  }
  if (!change.before?.exists) {
    return true;
  }
  const before = change.before.data() ?? {};
  const after = change.after.data() ?? {};
  if (before.status !== after.status) return true;
  if (before.participantCount !== after.participantCount) return true;
  return false;
}

/**
 * Load parse for Cloud Functions list params (comma-separated).
 * @param {string} raw
 * @returns {string[]}
 */
export function parseParamList(raw) {
  if (!raw || !String(raw).trim()) return [];
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}