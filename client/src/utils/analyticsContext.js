/**
 * Browser-side analytics context for GA4 baseline events.
 *
 * Client is_test is best-effort only; Firestore gameMetrics.isTest is authoritative.
 */

const INTERNAL_TRAFFIC_STORAGE_KEY = 'sor_traffic_internal';
const GAME_COMPLETE_STORAGE_PREFIX = 'sor_gc_';

const TITLE_TEST_RE = /\b(play)?test/i;

const PRODUCTION_HOST = 'stealorreveal.com';

export function isInternalHostname(hostname) {
  if (!hostname) return false;
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '127.0.0.1') return true;
  return lower.endsWith('.web.app') || lower.endsWith('.firebaseapp.com');
}

export function isNonProdHostname(hostname) {
  if (!hostname) return false;
  const lower = hostname.toLowerCase();
  if (lower === PRODUCTION_HOST || lower === `www.${PRODUCTION_HOST}`) return false;
  if (isInternalHostname(lower)) return true;
  return lower !== PRODUCTION_HOST && lower !== `www.${PRODUCTION_HOST}`;
}

export function resolveEnvironment(hostname = typeof window !== 'undefined' ? window.location.hostname : '') {
  const lower = (hostname || '').toLowerCase();
  if (lower === PRODUCTION_HOST || lower === `www.${PRODUCTION_HOST}`) {
    return 'production';
  }
  if (lower.endsWith('.web.app') || lower.endsWith('.firebaseapp.com')) {
    return 'preview';
  }
  return 'development';
}

export function captureInternalTrafficFlag() {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  if (params.get('internal') === '1') {
    localStorage.setItem(INTERNAL_TRAFFIC_STORAGE_KEY, '1');
  }
}

export function isInternalTraffic(hostname = typeof window !== 'undefined' ? window.location.hostname : '') {
  if (typeof window === 'undefined') return false;
  if (localStorage.getItem(INTERNAL_TRAFFIC_STORAGE_KEY) === '1') return true;
  return isInternalHostname(hostname);
}

/**
 * @param {{ title?: string | null, participants?: Array<{ uid?: string, id?: string }> | null }} hints
 * @returns {'true' | 'false'}
 */
export function computeClientIsTest(hints = {}) {
  if (typeof window !== 'undefined') {
    if (isNonProdHostname(window.location.hostname)) return 'true';
    const params = new URLSearchParams(window.location.search);
    if (params.get('sim') === 'true') return 'true';
  }

  const { title = null, participants = null } = hints;
  if (title && TITLE_TEST_RE.test(title)) return 'true';

  if (Array.isArray(participants)) {
    const hasBot = participants.some((p) => {
      const seatId = p?.uid ?? p?.id;
      return typeof seatId === 'string' && seatId.startsWith('bot_');
    });
    if (hasBot) return 'true';
  }

  return 'false';
}

export function gameCompleteStorageKey(partyId) {
  return `${GAME_COMPLETE_STORAGE_PREFIX}${partyId}`;
}

export function hasGameCompleteBeenSent(partyId, storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!partyId || !storage) return false;
  return storage.getItem(gameCompleteStorageKey(partyId)) === '1';
}

export function markGameCompleteSent(partyId, storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!partyId || !storage) return;
  storage.setItem(gameCompleteStorageKey(partyId), '1');
}

/**
 * @param {string | null | undefined} uid
 * @param {string | null | undefined} adminId
 */
export function isPartyHost(uid, adminId) {
  return Boolean(uid && adminId && uid === adminId);
}

/**
 * Whether this browser should emit GA4 game_complete for the party.
 */
export function shouldSendHostGameComplete({ uid, adminId, partyId, storage }) {
  if (!isPartyHost(uid, adminId)) return false;
  if (hasGameCompleteBeenSent(partyId, storage)) return false;
  return true;
}

export function buildDefaultEventParameters(hints = {}) {
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const defaults = {
    environment: resolveEnvironment(hostname),
    is_test: computeClientIsTest(hints),
  };
  if (isInternalTraffic(hostname)) {
    defaults.traffic_type = 'internal';
  }
  return defaults;
}