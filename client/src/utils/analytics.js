/**
 * Analytics Utility
 * Wrapper for Firebase Analytics and Google Analytics event tracking
 *
 * To enable Google Analytics:
 * 1. Go to https://analytics.google.com/
 * 2. Create a property or use an existing one
 * 3. Get your Measurement ID (format: G-XXXXXXXXXX)
 * 4. Add it to your .env file as: VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX
 *
 * Note: Firebase Analytics and Google Analytics will both track events
 * if both are configured. Firebase Analytics data also flows into Google Analytics.
 */
import { logEvent, setDefaultEventParameters, setUserProperties } from 'firebase/analytics';
import { analytics } from './firebase.js';
import {
  buildDefaultEventParameters,
  captureInternalTrafficFlag,
  computeClientIsTest,
} from './analyticsContext.js';
import { sanitizeErrorMessage } from './sanitizeErrorMessage.js';

// Initialize Google Analytics if ID is provided
const GA_MEASUREMENT_ID = import.meta.env.VITE_GA_MEASUREMENT_ID;
const FIREBASE_MEASUREMENT_ID = import.meta.env.VITE_FIREBASE_MEASUREMENT_ID;
function posthogProjectKey() {
  return import.meta.env.VITE_POSTHOG_KEY;
}

function posthogHost() {
  return import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com';
}

/** Game funnel events mirrored to PostHog when VITE_POSTHOG_KEY is set (otherwise no-op). */
const POSTHOG_MIRROR_EVENTS = new Set([
  'create_party',
  'participant_join',
  'submit_gift',
  'start_game',
  'game_action',
  'game_complete',
]);

/** Campaign and click IDs kept on page_location for GA4 attribution (hash and other query params are dropped). */
const ANALYTICS_PAGE_LOCATION_QUERY_KEYS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'gclid',
  'msclkid',
  'gbraid',
  'wbraid',
  'dclid',
  'srsltid',
]);

const PENDING_PAGE_VIEWS_MAX = 10;
const PARTY_ANALYTICS_PAGE_TITLE = 'Party | StealOrReveal';

function currentPathname() {
  if (typeof window === 'undefined') {
    return '/';
  }
  return window.location.pathname || '/';
}

function isPartyAnalyticsPath(pathname) {
  return pathname === '/party' || pathname.startsWith('/party/');
}

function analyticsPageTitle(pathname) {
  if (isPartyAnalyticsPath(pathname)) {
    return PARTY_ANALYTICS_PAGE_TITLE;
  }
  if (typeof document !== 'undefined' && document.title) {
    return document.title;
  }
  return 'StealOrReveal';
}

function analyticsMeasurementIdsMatch() {
  return Boolean(
    GA_MEASUREMENT_ID &&
      FIREBASE_MEASUREMENT_ID &&
      GA_MEASUREMENT_ID === FIREBASE_MEASUREMENT_ID,
  );
}

function sanitizeAnalyticsLocation(origin, pathname, searchString) {
  const path = `${origin}${pathname}`;
  if (!searchString) {
    return path;
  }
  const incoming = new URLSearchParams(
    searchString.startsWith('?') ? searchString : `?${searchString}`,
  );
  const allowed = new URLSearchParams();
  for (const key of ANALYTICS_PAGE_LOCATION_QUERY_KEYS) {
    const value = incoming.get(key);
    if (value !== null) {
      allowed.set(key, value);
    }
  }
  const qs = allowed.toString();
  return qs ? `${path}?${qs}` : path;
}

function analyticsPageLocation(pathname) {
  if (typeof window === 'undefined') {
    return pathname;
  }
  const origin = window.location?.origin || '';
  return sanitizeAnalyticsLocation(origin, pathname, window.location?.search || '');
}

/** @type {string | null} */
let lastSanitizedPageLocation = null;

function sanitizeDocumentReferrer(referrer) {
  if (!referrer) {
    return null;
  }
  try {
    const refUrl = new URL(referrer);
    if (typeof window !== 'undefined' && refUrl.origin === window.location?.origin) {
      return sanitizeAnalyticsLocation(refUrl.origin, refUrl.pathname, refUrl.search);
    }
    return `${refUrl.origin}${refUrl.pathname}`;
  } catch {
    return null;
  }
}

function resolvePageReferrer() {
  if (lastSanitizedPageLocation) {
    return lastSanitizedPageLocation;
  }
  if (typeof document === 'undefined') {
    return null;
  }
  return sanitizeDocumentReferrer(document.referrer);
}

function buildSanitizedPageContext(pathname) {
  const page_location = analyticsPageLocation(pathname);
  const page_referrer = resolvePageReferrer();
  const params = {
    page_title: analyticsPageTitle(pathname),
    page_location,
  };
  if (page_referrer) {
    params.page_referrer = page_referrer;
  }
  return params;
}

/** @type {Record<string, string> | null} */
let activeSanitizedPageContext = null;

function pageContextGtagFields(page) {
  const fields = {
    page_title: page.page_title,
    page_location: page.page_location,
  };
  if (page.page_referrer) {
    fields.page_referrer = page.page_referrer;
  }
  return fields;
}

function applyGtagPageContext(page) {
  if (typeof window === 'undefined' || !window.gtag) {
    return;
  }
  const fields = pageContextGtagFields(page);
  try {
    window.gtag('set', fields);
    if (GA_MEASUREMENT_ID) {
      window.gtag('config', GA_MEASUREMENT_ID, { send_page_view: false, ...fields });
    }
  } catch (error) {
    console.error('Google Analytics page context error:', error);
  }
}

function getExplicitPageFieldsForEvent() {
  const page = activeSanitizedPageContext || buildSanitizedPageContext(currentPathname());
  return pageContextGtagFields(page);
}

/**
 * Push sanitized page_title, page_location, and page_referrer into gtag and Firebase defaults.
 */
export function syncAnalyticsPageContext(pathname) {
  activeSanitizedPageContext = buildSanitizedPageContext(pathname);
  applyGtagPageContext(activeSanitizedPageContext);
  applyFirebaseDefaultEventParameters();
}

/**
 * Sanitized Firebase Analytics init config (and gtag set/config) for the given pathname.
 */
export function buildFirebaseAnalyticsInitConfig(pathname = currentPathname()) {
  activeSanitizedPageContext = buildSanitizedPageContext(pathname);
  applyGtagPageContext(activeSanitizedPageContext);
  return { send_page_view: false, ...pageContextGtagFields(activeSanitizedPageContext) };
}

export function refreshFirebaseDefaultEventParameters() {
  applyFirebaseDefaultEventParameters();
}

function installGtagLoader() {
  if (!GA_MEASUREMENT_ID || typeof window === 'undefined') {
    return;
  }
  window.dataLayer = window.dataLayer || [];
  if (window.gtag) {
    return;
  }
  const script1 = document.createElement('script');
  script1.async = true;
  script1.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  document.head.appendChild(script1);

  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = gtag;
}

function bootstrapBrowserAnalytics() {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    installGtagLoader();
    if (GA_MEASUREMENT_ID && window.gtag) {
      window.gtag('js', new Date());
      syncAnalyticsPageContext(currentPathname());
      return;
    }
    activeSanitizedPageContext = buildSanitizedPageContext(currentPathname());
    applyFirebaseDefaultEventParameters();
  } catch (error) {
    console.error('Analytics bootstrap error:', error);
  }
}

function commitSanitizedPageLocation(pageLocation) {
  lastSanitizedPageLocation = pageLocation;
}

/** @type {Array<Record<string, unknown>>} */
const pendingPageViews = [];

let firebaseAnalyticsSupportResolved = false;
let firebaseAnalyticsSupported = false;

/**
 * Called when Firebase isSupported() finishes (including unsupported environments).
 */
export function notifyFirebaseAnalyticsSupport(supported) {
  firebaseAnalyticsSupportResolved = true;
  firebaseAnalyticsSupported = supported;
  if (!supported) {
    pendingPageViews.length = 0;
  }
}

function enqueuePendingPageView(params) {
  if (typeof params.page_location === 'string') {
    commitSanitizedPageLocation(params.page_location);
  }
  pendingPageViews.push(params);
  while (pendingPageViews.length > PENDING_PAGE_VIEWS_MAX) {
    pendingPageViews.shift();
  }
}

/** Reset SPA page_view referrer chain (unit tests). */
export function resetAnalyticsPageViewState() {
  lastSanitizedPageLocation = null;
  pendingPageViews.length = 0;
  activeSanitizedPageContext = null;
  firebaseAnalyticsSupportResolved = false;
  firebaseAnalyticsSupported = false;
}

function shouldQueuePageView() {
  if (firebaseAnalyticsSupportResolved && !firebaseAnalyticsSupported) {
    return false;
  }
  if (analytics) {
    return false;
  }
  if (GA_MEASUREMENT_ID && typeof window !== 'undefined' && window.gtag) {
    return false;
  }
  return Boolean(FIREBASE_MEASUREMENT_ID);
}

function shouldSendEventViaGtag(sentFirebase) {
  if (typeof window === 'undefined' || !window.gtag || !GA_MEASUREMENT_ID) {
    return false;
  }
  if (analyticsMeasurementIdsMatch()) {
    return !sentFirebase;
  }
  return true;
}

function posthogDistinctId() {
  if (typeof window === 'undefined') return null;
  const key = 'sor_ph_distinct_id';
  try {
    let id = window.localStorage?.getItem(key);
    if (!id) {
      id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `anon-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      window.localStorage?.setItem(key, id);
    }
    return id;
  } catch {
    return null;
  }
}

function mirrorEventToPostHog(eventName, params) {
  const posthogKey = posthogProjectKey();
  if (!POSTHOG_MIRROR_EVENTS.has(eventName) || !posthogKey || typeof fetch === 'undefined') {
    return;
  }
  const distinctId = posthogDistinctId();
  if (!distinctId) return;
  const body = JSON.stringify({
    api_key: posthogKey,
    event: eventName,
    properties: { ...params, distinct_id: distinctId, $lib: 'sor-web' },
    distinct_id: distinctId,
  });
  try {
    fetch(`${posthogHost().replace(/\/$/, '')}/capture/`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // PostHog must never affect the app.
  }
}

export function dispatchAnalyticsEvent(eventName, params) {
  let sentFirebase = false;
  if (analytics) {
    try {
      logEvent(analytics, eventName, params);
      sentFirebase = true;
    } catch (error) {
      console.error('Firebase Analytics error:', error);
    }
  }

  if (shouldSendEventViaGtag(sentFirebase)) {
    try {
      window.gtag('event', eventName, params);
    } catch (error) {
      console.error('Google Analytics error:', error);
    }
  }

  try {
    mirrorEventToPostHog(eventName, params);
  } catch {
    // PostHog must never affect the app.
  }
}

/**
 * Send page views queued before Firebase Analytics finished initializing (Firebase-only config).
 */
export function flushPendingPageViews() {
  if (pendingPageViews.length === 0) {
    return;
  }
  if (!analytics && !(GA_MEASUREMENT_ID && typeof window !== 'undefined' && window.gtag)) {
    return;
  }
  while (pendingPageViews.length > 0) {
    const params = pendingPageViews.shift();
    dispatchAnalyticsEvent('page_view', params);
    commitSanitizedPageLocation(params.page_location);
  }
}

/** @type {{ title?: string | null, participants?: unknown[] | null }} */
let partyAnalyticsHints = {};

/**
 * Update hints used for client is_test on party-scoped events (best-effort).
 * Firestore gameMetrics.isTest is authoritative.
 */
export function setPartyAnalyticsHints(hints) {
  try {
    partyAnalyticsHints = { ...partyAnalyticsHints, ...hints };
    applyFirebaseDefaultEventParameters();
  } catch (error) {
    console.error('Analytics setPartyAnalyticsHints error:', error);
  }
}

function buildFirebaseDefaultParameters() {
  captureInternalTrafficFlag();
  const base = buildDefaultEventParameters(partyAnalyticsHints);
  const page = activeSanitizedPageContext || buildSanitizedPageContext(currentPathname());
  return { ...base, ...pageContextGtagFields(page) };
}

function applyFirebaseDefaultEventParameters() {
  if (typeof window === 'undefined' || !analytics) {
    return;
  }
  try {
    setDefaultEventParameters(analytics, buildFirebaseDefaultParameters());
  } catch (error) {
    console.error('Firebase Analytics default parameters error:', error);
  }
}

/** Params allowed on any event sent to GA4 / Firebase (no free-form or PII fields). */
const ALLOWED_EVENT_PARAM_KEYS = new Set([
  'action',
  'boomerang_mode',
  'button_name',
  'duration_seconds',
  'environment',
  'error',
  'error_message',
  'error_type',
  'feature_name',
  'game_status',
  'gift_id',
  'had_display_name',
  'had_gift',
  'has_date',
  'has_title',
  'invite_method',
  'is_test',
  'location',
  'method',
  'milestone',
  'page',
  'page_location',
  'page_referrer',
  'page_title',
  'participant_count',
  'party_id',
  'phase',
  'price_limit',
  'stage',
  'reaction_type',
  'steal_count',
  'success',
  'total_actions',
  'total_reactions',
  'traffic_type',
  'minutes_vs_scheduled',
  'seat_count',
  'seats_without_gift',
  'takeover_action',
]);

function allowlistEventParams(eventParams) {
  const allowed = {};
  for (const [key, value] of Object.entries(eventParams)) {
    if (ALLOWED_EVENT_PARAM_KEYS.has(key) && value !== undefined) {
      allowed[key] = value;
    }
  }
  return allowed;
}

function mergeGameEventParams(eventParams) {
  const isTest = computeClientIsTest({
    title: partyAnalyticsHints.title,
    participants: partyAnalyticsHints.participants,
  });
  return { ...eventParams, is_test: isTest };
}

function eventParamsNeedGameContext(eventName, eventParams) {
  if (eventParams.party_id) return true;
  const partyScoped = new Set([
    'create_party',
    'participant_join',
    'submit_gift',
    'start_game',
    'game_action',
    'game_complete',
    'game_abandoned',
    'invite_sent',
    'share',
    'gift_scrape',
    'reaction',
    'fulfillment',
    'participant_left',
    'participant_removed_pregame',
    'host_takeover_available',
    'host_takeover',
  ]);
  return partyScoped.has(eventName);
}

/**
 * Track a custom event
 * @param {string} eventName - Name of the event
 * @param {object} eventParams - Additional parameters for the event
 */
export const trackEvent = (eventName, eventParams = {}) => {
  try {
    if (!activeSanitizedPageContext) {
      syncAnalyticsPageContext(currentPathname());
    }
    applyFirebaseDefaultEventParameters();
    const rawParams = eventParamsNeedGameContext(eventName, eventParams)
      ? mergeGameEventParams(eventParams)
      : eventParams;
    const params = allowlistEventParams({
      ...rawParams,
      ...getExplicitPageFieldsForEvent(),
    });

    dispatchAnalyticsEvent(eventName, params);
  } catch (error) {
    console.error('Analytics trackEvent error:', error);
  }
};

/**
 * Mark the signed-in user as a party organizer (GA4 user property).
 */
export function setOrganizerUserProperty() {
  try {
    if (!analytics) return;
    try {
      setUserProperties(analytics, { is_organizer: 'true' });
    } catch (error) {
      console.error('Firebase Analytics setUserProperties error:', error);
    }
    if (typeof window !== 'undefined' && window.gtag && GA_MEASUREMENT_ID) {
      try {
        window.gtag('set', 'user_properties', { is_organizer: 'true' });
      } catch (error) {
        console.error('Google Analytics user properties error:', error);
      }
    }
  } catch (error) {
    console.error('Analytics setOrganizerUserProperty error:', error);
  }
}

/**
 * Track a single SPA page view (automatic GA page_view collection is disabled).
 * @param {string} pathname - Route pathname without query or hash
 */
export const trackPageView = (pathname) => {
  try {
    syncAnalyticsPageContext(pathname);
    const params = allowlistEventParams(buildSanitizedPageContext(pathname));
    if (shouldQueuePageView()) {
      enqueuePendingPageView(params);
      return;
    }
    dispatchAnalyticsEvent('page_view', params);
    commitSanitizedPageLocation(params.page_location);
  } catch (error) {
    console.error('Analytics trackPageView error:', error);
  }
};

bootstrapBrowserAnalytics();

/**
 * Track user sign up
 * @param {string} method - Sign up method (email, google, etc.)
 */
export const trackSignUp = (method) => {
  trackEvent('sign_up', {
    method: method,
  });
};

/**
 * Track user login
 * @param {string} method - Login method (email, google, etc.)
 */
export const trackLogin = (method) => {
  trackEvent('login', {
    method: method,
  });
};

/**
 * Sanitize a party money limit for analytics (omit invalid, zero, or unset values).
 * @param {unknown} value
 * @returns {number | undefined}
 */
export function normalizeAnalyticsPriceLimit(value) {
  if (value == null || value === '') {
    return undefined;
  }
  const n = typeof value === 'number' ? value : parseFloat(String(value));
  if (!Number.isFinite(n) || n <= 0) {
    return undefined;
  }
  return n;
}

function priceLimitEventField(value) {
  const normalized = normalizeAnalyticsPriceLimit(value);
  return normalized == null ? {} : { price_limit: normalized };
}

/**
 * Track party creation
 * @param {object} partyData - Party data (party_id, title, date, price_limit / priceLimit optional)
 */
export const trackCreateParty = (partyData) => {
  try {
    if (partyData?.title) {
      setPartyAnalyticsHints({ title: partyData.title });
    }
    trackEvent('create_party', {
      party_id: partyData.party_id,
      has_title: !!partyData.title,
      has_date: !!partyData.date,
      is_test: computeClientIsTest({ title: partyData.title }),
      ...priceLimitEventField(partyData.price_limit ?? partyData.priceLimit),
    });
  } catch (error) {
    console.error('Analytics trackCreateParty error:', error);
  }
};

/**
 * Track gift submission
 * @param {string} partyId - Party ID
 */
export const trackSubmitGift = (partyId) => {
  trackEvent('submit_gift', {
    party_id: partyId,
  });
};

/**
 * Minutes from scheduled party date to start (negative = early, positive = late). Null if no date.
 * @param {Date | string | number | { toDate?: () => Date } | null | undefined} scheduled
 * @param {number} [nowMs]
 */
export function minutesVsScheduled(scheduled, nowMs = Date.now()) {
  if (scheduled == null) return null;
  let ms = null;
  if (typeof scheduled === 'number') ms = scheduled;
  else if (typeof scheduled === 'string') ms = Date.parse(scheduled);
  else if (scheduled instanceof Date) ms = scheduled.getTime();
  else if (typeof scheduled.toDate === 'function') {
    try {
      ms = scheduled.toDate().getTime();
    } catch {
      ms = null;
    }
  }
  if (!Number.isFinite(ms)) return null;
  return Math.round((nowMs - ms) / 60000);
}

/**
 * Track game start
 * @param {string} partyId - Party ID
 * @param {number} participantCount - Committed guest count (excludes empty invite-link seats)
 * @param {{ seatCount?: number, seatsWithoutGift?: number, minutesVsScheduled?: number | null }} [metrics]
 */
export const trackStartGame = (partyId, participantCount, metrics = {}) => {
  const payload = {
    party_id: partyId,
    participant_count: participantCount,
    game_status: 'started',
    ...priceLimitEventField(metrics.priceLimit ?? metrics.price_limit),
  };
  if (metrics.seatCount != null) payload.seat_count = metrics.seatCount;
  if (metrics.seatsWithoutGift != null) payload.seats_without_gift = metrics.seatsWithoutGift;
  if (metrics.minutesVsScheduled != null) payload.minutes_vs_scheduled = metrics.minutesVsScheduled;
  trackEvent('start_game', payload);
};

/**
 * Track game action (steal, reveal, etc.)
 * @param {string} action - Action type (steal, reveal, etc.)
 * @param {string} partyId - Party ID
 */
export const trackGameAction = (action, partyId) => {
  trackEvent('game_action', {
    action: action,
    party_id: partyId,
  });
};

/**
 * Track button click
 * @param {string} buttonName - Name of the button
 * @param {string} location - Location where button was clicked
 */
export const trackButtonClick = (buttonName, location) => {
  trackEvent('button_click', {
    button_name: buttonName,
    location: location,
  });
};

/**
 * Track game completion (host browser only; see useGameEngine)
 * @param {string} partyId - Party ID
 * @param {number} duration - Game duration in seconds
 * @param {number} totalActions - Total number of actions in the game
 * @param {number} stealCount - Total number of steals
 * @param {boolean} boomerangMode - Whether boomerang mode was enabled
 * @param {number} totalReactions - Total number of emoji reactions (hype level)
 * @param {number} participantCount - Final roster size
 */
export const trackGameComplete = (
  partyId,
  duration,
  totalActions,
  stealCount,
  boomerangMode,
  totalReactions = 0,
  participantCount = 0,
) => {
  trackEvent('game_complete', {
    party_id: partyId,
    duration_seconds: duration,
    total_actions: totalActions,
    steal_count: stealCount,
    boomerang_mode: boomerangMode,
    total_reactions: totalReactions,
    participant_count: participantCount,
    game_status: 'completed',
  });
};

/**
 * Track game abandonment
 * @param {string} partyId - Party ID
 * @param {string} phase - Phase where game was abandoned (lobby, setup, in_progress)
 * @param {number} participantCount - Number of participants when abandoned
 */
export const trackGameAbandoned = (partyId, phase, participantCount) => {
  trackEvent('game_abandoned', {
    party_id: partyId,
    phase: phase,
    participant_count: participantCount,
    game_status: 'abandoned',
  });
};

/**
 * Track participant invite
 * @param {string} partyId - Party ID
 * @param {string} method - Invite method (email, share_link, etc.)
 * @param {boolean} success - Whether invite was successfully sent
 */
export const trackInviteSent = (partyId, method, success) => {
  trackEvent('invite_sent', {
    party_id: partyId,
    method: method,
    success: success,
  });
};

/**
 * Track participant join via invite
 * @param {string} partyId - Party ID
 * @param {string} inviteMethod - How they joined (email, share_link, direct)
 */
export const trackParticipantJoin = (partyId, inviteMethod) => {
  trackEvent('participant_join', {
    party_id: partyId,
    invite_method: inviteMethod,
  });
};

/**
 * Track gift link scraping
 * @param {string} partyId - Party ID
 * @param {boolean} success - Whether scraping was successful
 * @param {string} error - Error message if failed
 */
export const trackGiftScrape = (partyId, success, error = null) => {
  trackEvent('gift_scrape', {
    party_id: partyId,
    success: success,
    error: error,
  });
};

/**
 * Track share action
 * @param {string} partyId - Party ID
 * @param {string} method - Share method (copy_link, email, social, etc.)
 */
export const trackShare = (partyId, method) => {
  trackEvent('share', {
    party_id: partyId,
    method: method,
  });
};

export const trackParticipantLeft = (partyId, method) => {
  trackEvent('participant_left', {
    party_id: partyId,
    method,
  });
};

/**
 * Host removed a lobby participant before the game started (no PII).
 * @param {string} partyId
 * @param {{ hadDisplayName: boolean, hadGift: boolean }} details
 */
export const trackParticipantRemovedPregame = (partyId, { hadDisplayName, hadGift }) => {
  try {
    trackEvent('participant_removed_pregame', {
      party_id: partyId,
      stage: 'lobby',
      had_display_name: Boolean(hadDisplayName),
      had_gift: Boolean(hadGift),
    });
  } catch (error) {
    console.error('Analytics trackParticipantRemovedPregame error:', error);
  }
};

export const trackHostTakeoverAvailable = (partyId, takeoverAction) => {
  trackEvent('host_takeover_available', {
    party_id: partyId,
    takeover_action: takeoverAction,
  });
};

export const trackHostTakeover = (partyId, takeoverAction) => {
  trackEvent('host_takeover', {
    party_id: partyId,
    takeover_action: takeoverAction,
  });
};

/**
 * Track reaction/emoji usage
 * @param {string} partyId - Party ID
 * @param {string} reactionType - Type of reaction (emoji, etc.)
 * @param {string} giftId - Gift ID that was reacted to
 */
export const trackReaction = (partyId, reactionType, giftId) => {
  trackEvent('reaction', {
    party_id: partyId,
    reaction_type: reactionType,
    gift_id: giftId,
  });
};

/**
 * Track fulfillment action
 * @param {string} partyId - Party ID
 * @param {string} action - Action type (address_added, fulfillment_confirmed)
 */
export const trackFulfillment = (partyId, action) => {
  trackEvent('fulfillment', {
    party_id: partyId,
    action: action,
  });
};

const EXPLICIT_ERROR_EVENT_CAP = 10;
const WINDOW_ERROR_EVENT_CAP = 5;
let explicitErrorEventsSent = 0;
let windowErrorEventsSent = 0;
const errorEventDedupeKeys = new Set();

/** Reset flood-guard state (unit tests). */
export function resetErrorEventFloodGuardForTests() {
  explicitErrorEventsSent = 0;
  windowErrorEventsSent = 0;
  errorEventDedupeKeys.clear();
}

/**
 * Track error
 * @param {string} errorType - Type of error
 * @param {string} errorMessage - Error message
 * @param {string} location - Where error occurred
 * @param {{ source?: 'window' | 'explicit' }} [options] - window = global listeners (smaller cap)
 */
export const trackError = (errorType, errorMessage, location, options = {}) => {
  let message;
  try {
    message = sanitizeErrorMessage(errorMessage);
  } catch {
    message = 'unknown';
  }
  const dedupeKey = `${errorType}:${message}`;
  if (errorEventDedupeKeys.has(dedupeKey)) {
    return;
  }
  const isWindow = options.source === 'window';
  if (isWindow) {
    if (windowErrorEventsSent >= WINDOW_ERROR_EVENT_CAP) {
      return;
    }
    windowErrorEventsSent += 1;
  } else if (explicitErrorEventsSent >= EXPLICIT_ERROR_EVENT_CAP) {
    return;
  } else {
    explicitErrorEventsSent += 1;
  }
  errorEventDedupeKeys.add(dedupeKey);
  trackEvent('error', {
    error_type: errorType,
    error_message: message,
    location: location,
  });
};

/**
 * Track feature usage
 * @param {string} featureName - Name of the feature
 * @param {object} featureData - Additional feature data
 */
export const trackFeatureUsage = (featureName, featureData = {}) => {
  trackEvent('feature_usage', {
    feature_name: featureName,
    ...featureData,
  });
};

/**
 * Track session duration
 * @param {string} page - Page name
 * @param {number} duration - Duration in seconds
 */
export const trackSessionDuration = (page, duration) => {
  trackEvent('session_duration', {
    page: page,
    duration_seconds: duration,
  });
};

/**
 * Track user engagement milestone
 * @param {string} milestone - Milestone name (first_party, first_game, etc.)
 */
export const trackMilestone = (milestone) => {
  trackEvent('milestone', {
    milestone: milestone,
  });
};