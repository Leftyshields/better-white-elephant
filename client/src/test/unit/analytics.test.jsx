import { beforeEach, describe, expect, it, vi } from 'vitest';

const firebaseAnalyticsMocks = vi.hoisted(() => ({
  logEvent: vi.fn(),
  setDefaultEventParameters: vi.fn(),
  setUserProperties: vi.fn(),
}));

vi.mock('firebase/analytics', () => ({
  logEvent: firebaseAnalyticsMocks.logEvent,
  setDefaultEventParameters: firebaseAnalyticsMocks.setDefaultEventParameters,
  setUserProperties: firebaseAnalyticsMocks.setUserProperties,
}));

const firebaseState = vi.hoisted(() => ({ analytics: {} }));

vi.mock('../../utils/firebase.js', () => ({
  get analytics() {
    return firebaseState.analytics;
  },
}));

import {
  trackCreateParty,
  setOrganizerUserProperty,
  trackStartGame,
  setPartyAnalyticsHints,
  trackEvent,
  trackGameComplete,
  trackPageView,
  trackParticipantJoin,
  trackParticipantRemovedPregame,
  normalizeAnalyticsPriceLimit,
  resetAnalyticsPageViewState,
  syncAnalyticsPageContext,
  notifyFirebaseAnalyticsSupport,
  flushPendingPageViews,
  buildFirebaseAnalyticsInitConfig,
} from '../../utils/analytics.js';
import {
  buildDefaultEventParameters,
  captureInternalTrafficFlag,
  computeClientIsTest,
  hasGameCompleteBeenSent,
  isInternalTraffic,
  markGameCompleteSent,
  resolveEnvironment,
} from '../../utils/analyticsContext.js';

const { logEvent, setUserProperties, setDefaultEventParameters } = firebaseAnalyticsMocks;

describe('analyticsContext', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      location: { hostname: 'stealorreveal.com', search: '' },
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
    });
  });

  it("computeClientIsTest matches test and playtest titles, not unrelated titles", () => {
    expect(computeClientIsTest({ title: 'Playtest 1121 D' })).toBe('true');
    expect(computeClientIsTest({ title: 'Test Party' })).toBe('true');
    expect(computeClientIsTest({ title: 'Latest gifts' })).toBe('false');
    expect(computeClientIsTest({ title: 'Simon party' })).toBe('false');
  });

  it('computeClientIsTest is true for bot seats and ?sim=true, not bare sim in title', () => {
    window.location.search = '?sim=true';
    expect(computeClientIsTest({})).toBe('true');
    window.location.search = '';
    expect(computeClientIsTest({ participants: [{ uid: 'bot_party_1' }] })).toBe('true');
    expect(computeClientIsTest({ title: 'Simon party' })).toBe('false');
  });

  it('resolveEnvironment is production on stealorreveal.com', () => {
    expect(resolveEnvironment('stealorreveal.com')).toBe('production');
    expect(resolveEnvironment('localhost')).toBe('development');
    expect(resolveEnvironment('better-white-elephant.web.app')).toBe('preview');
  });

  it('storage helpers do not throw when localStorage throws', () => {
    const deny = () => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    };
    const throwingStorage = { getItem: deny, setItem: deny };
    vi.stubGlobal('localStorage', throwingStorage);
    window.localStorage = throwingStorage;

    expect(() => captureInternalTrafficFlag()).not.toThrow();
    window.location.search = '?internal=1';
    expect(() => captureInternalTrafficFlag()).not.toThrow();
    expect(isInternalTraffic('stealorreveal.com')).toBe(false);
    expect(hasGameCompleteBeenSent('party-x', throwingStorage)).toBe(false);
    expect(() => markGameCompleteSent('party-x', throwingStorage)).not.toThrow();
    expect(() => trackCreateParty({ party_id: 'p', title: 'Latest gifts', date: '' })).not.toThrow();
    expect(() => setOrganizerUserProperty()).not.toThrow();
  });

  it('traffic_type internal for localhost and after /?internal=1', () => {
    window.location.hostname = 'localhost';
    expect(isInternalTraffic()).toBe(true);
    const params = buildDefaultEventParameters();
    expect(params.traffic_type).toBe('internal');

    window.location.hostname = 'stealorreveal.com';
    window.location.search = '?internal=1';
    captureInternalTrafficFlag();
    expect(isInternalTraffic()).toBe(true);
  });
});

describe('trackCreateParty and organizer property', () => {
  beforeEach(() => {
    logEvent.mockClear();
    setUserProperties.mockClear();
    setPartyAnalyticsHints({ title: null, participants: null });
    vi.stubGlobal('window', {
      location: { hostname: 'stealorreveal.com', search: '' },
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
    });
  });

  it('trackCreateParty includes party_id and is_test from title', () => {
    trackCreateParty({
      party_id: 'abc123',
      title: 'Test Party',
      date: '2026-12-01',
    });
    const createParams = logEvent.mock.calls.find((call) => call[1] === 'create_party')?.[2];
    expect(createParams).toEqual(
      expect.objectContaining({
        party_id: 'abc123',
        is_test: 'true',
        has_title: true,
        has_date: true,
      }),
    );
    expect(createParams).not.toHaveProperty('title');
  });

  it('logEvent strips disallowed keys such as title from create_party and game_complete', () => {
    setPartyAnalyticsHints({ title: 'Secret Title', participants: [{ uid: 'u1' }] });
    trackEvent('create_party', {
      party_id: 'x',
      title: 'Secret Title',
      participants: [{ uid: 'u1' }],
      has_title: true,
      has_date: false,
    });
    const createParams = logEvent.mock.calls.find((call) => call[1] === 'create_party')?.[2];
    expect(createParams).not.toHaveProperty('title');
    expect(createParams).not.toHaveProperty('participants');

    logEvent.mockClear();
    trackGameComplete('party-1', 60, 5, 2, true, 1, 4);
    const completeParams = logEvent.mock.calls.find((call) => call[1] === 'game_complete')?.[2];
    expect(completeParams).not.toHaveProperty('title');
  });

  it('setOrganizerUserProperty sets is_organizer', () => {
    setOrganizerUserProperty();
    expect(setUserProperties).toHaveBeenCalledWith({}, { is_organizer: 'true' });
  });

  it('start_game sends game_status started', () => {
    trackStartGame('party-1', 4);
    expect(logEvent).toHaveBeenCalledWith(
      {},
      'start_game',
      expect.objectContaining({
        party_id: 'party-1',
        game_status: 'started',
        is_test: 'false',
      }),
    );
  });

  it('normalizeAnalyticsPriceLimit omits null, empty, NaN, and non-positive values', () => {
    expect(normalizeAnalyticsPriceLimit(null)).toBeUndefined();
    expect(normalizeAnalyticsPriceLimit('')).toBeUndefined();
    expect(normalizeAnalyticsPriceLimit('not-a-number')).toBeUndefined();
    expect(normalizeAnalyticsPriceLimit(0)).toBeUndefined();
    expect(normalizeAnalyticsPriceLimit(-5)).toBeUndefined();
    expect(normalizeAnalyticsPriceLimit('25.5')).toBe(25.5);
    expect(normalizeAnalyticsPriceLimit(40)).toBe(40);
  });

  it('create_party and start_game include price_limit only when set to a positive number', () => {
    logEvent.mockClear();
    trackCreateParty({ party_id: 'p1', title: 'Holiday', date: '' });
    const createWithoutLimit = logEvent.mock.calls.find((call) => call[1] === 'create_party')?.[2];
    expect(createWithoutLimit).not.toHaveProperty('price_limit');

    logEvent.mockClear();
    trackCreateParty({ party_id: 'p2', title: 'Holiday', date: '', priceLimit: 50 });
    expect(logEvent.mock.calls.find((call) => call[1] === 'create_party')?.[2]).toEqual(
      expect.objectContaining({ party_id: 'p2', price_limit: 50 }),
    );

    logEvent.mockClear();
    trackStartGame('p3', 3, { priceLimit: null });
    expect(logEvent.mock.calls.find((call) => call[1] === 'start_game')?.[2]).not.toHaveProperty(
      'price_limit',
    );

    logEvent.mockClear();
    trackStartGame('p4', 3, { priceLimit: 75 });
    expect(logEvent.mock.calls.find((call) => call[1] === 'start_game')?.[2]).toEqual(
      expect.objectContaining({ party_id: 'p4', price_limit: 75 }),
    );
  });

  it('participant_removed_pregame sends lobby stage booleans without PII keys', () => {
    trackParticipantRemovedPregame('party-lobby', {
      hadDisplayName: true,
      hadGift: false,
    });
    const params = logEvent.mock.calls.find((call) => call[1] === 'participant_removed_pregame')?.[2];
    expect(params).toEqual(
      expect.objectContaining({
        party_id: 'party-lobby',
        stage: 'lobby',
        had_display_name: true,
        had_gift: false,
      }),
    );
    expect(params).not.toHaveProperty('displayName');
    expect(params).not.toHaveProperty('display_name');
    expect(params).not.toHaveProperty('email');
    expect(params).not.toHaveProperty('user_id');
    expect(params).not.toHaveProperty('participant_id');
  });

  it('trackParticipantRemovedPregame swallows trackEvent failures', () => {
    logEvent.mockImplementationOnce(() => {
      throw new Error('analytics down');
    });
    expect(() =>
      trackParticipantRemovedPregame('party-x', { hadDisplayName: false, hadGift: true }),
    ).not.toThrow();
  });

  it('default event parameters include environment and is_test on production host', () => {
    const defaults = buildDefaultEventParameters();
    expect(defaults).toMatchObject({
      environment: 'production',
      is_test: 'false',
    });
  });
});

describe('trackPageView', () => {
  const gtagMock = vi.fn();
  let documentReferrer = '';

  beforeEach(() => {
    firebaseState.analytics = {};
    resetAnalyticsPageViewState();
    logEvent.mockClear();
    setDefaultEventParameters.mockClear();
    gtagMock.mockClear();
    documentReferrer = '';
    vi.spyOn(document, 'referrer', 'get').mockImplementation(() => documentReferrer);
    document.title = "You're invited to Leaked Name | StealOrReveal";
    vi.stubGlobal('window', {
      location: {
        hostname: 'stealorreveal.com',
        origin: 'https://stealorreveal.com',
        pathname: '/',
        search: '',
      },
      gtag: gtagMock,
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
    });
  });

  it('uses a fixed analytics title on /party/ paths even when document.title has the party name', () => {
    trackPageView('/party/abc123');
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(logEvent).toHaveBeenCalledWith(
      {},
      'page_view',
      expect.objectContaining({
        page_title: 'Party | StealOrReveal',
        page_location: 'https://stealorreveal.com/party/abc123',
      }),
    );
    const params = logEvent.mock.calls[0][2];
    expect(params.page_title).not.toContain('Leaked Name');
  });

  it('uses document.title on non-party paths', () => {
    document.title = 'Rules | StealOrReveal';
    trackPageView('/rules');
    expect(logEvent).toHaveBeenCalledWith(
      {},
      'page_view',
      expect.objectContaining({
        page_title: 'Rules | StealOrReveal',
        page_location: 'https://stealorreveal.com/rules',
      }),
    );
  });

  it('keeps allowlisted campaign query params on party paths and drops invite tokens and hash', () => {
    window.location.search = '?utm_source=newsletter&t=secret-invite-token';
    window.location.hash = '#t=tok';
    trackPageView('/party/abc123');
    const params = logEvent.mock.calls[0][2];
    expect(params.page_location).toBe(
      'https://stealorreveal.com/party/abc123?utm_source=newsletter',
    );
    expect(params.page_location).not.toContain('t=secret');
    expect(params.page_location).not.toContain('#');
  });

  it('strips query from external document.referrer on the first page_view', () => {
    documentReferrer = 'https://www.bing.com/search?q=x';
    trackPageView('/rules');
    expect(logEvent.mock.calls[0][2].page_referrer).toBe('https://www.bing.com/search');
  });

  it('sanitizes a same-origin party document.referrer and drops invite params', () => {
    documentReferrer = 'https://stealorreveal.com/party/abc?t=secret#t=tok';
    trackPageView('/rules');
    expect(logEvent.mock.calls[0][2].page_referrer).toBe('https://stealorreveal.com/party/abc');
  });

  it('uses the previous sanitized page_location as page_referrer on SPA navigation', () => {
    window.location.search = '?utm_source=email';
    trackPageView('/party/p1');
    window.location.search = '';
    trackPageView('/rules');
    expect(logEvent.mock.calls[1][2].page_referrer).toBe(
      'https://stealorreveal.com/party/p1?utm_source=email',
    );
  });

  it('keeps msclkid on page_location', () => {
    window.location.search = '?msclkid=ms123&t=secret';
    trackPageView('/rules');
    expect(logEvent.mock.calls[0][2].page_location).toBe(
      'https://stealorreveal.com/rules?msclkid=ms123',
    );
  });

  it('keeps utm and gclid params on non-party paths', () => {
    window.location.search =
      '?utm_source=google&utm_medium=cpc&utm_campaign=holiday&gclid=clickid&foo=bar';
    document.title = 'Rules | StealOrReveal';
    trackPageView('/rules');
    const params = logEvent.mock.calls[0][2];
    expect(params.page_location).toBe(
      'https://stealorreveal.com/rules?utm_source=google&utm_medium=cpc&utm_campaign=holiday&gclid=clickid',
    );
    expect(params.page_location).not.toContain('foo=bar');
  });

  it('sends page_view only through Firebase when analytics is ready and measurement ids match', async () => {
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', 'G-SAME');
    vi.stubEnv('VITE_FIREBASE_MEASUREMENT_ID', 'G-SAME');
    vi.resetModules();
    const gtagFn = vi.fn();
    firebaseState.analytics = {};
    document.head.appendChild = vi.fn();
    vi.stubGlobal('window', {
      location: { hostname: 'stealorreveal.com', origin: 'https://stealorreveal.com', search: '' },
      gtag: gtagFn,
      dataLayer: [],
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
    });
    const { trackPageView: trackPageViewFresh } = await import('../../utils/analytics.js');
    gtagFn.mockClear();
    trackPageViewFresh('/rules');
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(gtagFn.mock.calls.filter((call) => call[0] === 'event')).toHaveLength(0);
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('sends the first page_view through gtag when Firebase is not ready and measurement ids match', async () => {
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', 'G-SAME');
    vi.stubEnv('VITE_FIREBASE_MEASUREMENT_ID', 'G-SAME');
    vi.resetModules();
    const gtagFn = vi.fn();
    firebaseState.analytics = null;
    document.head.appendChild = vi.fn();
    vi.stubGlobal('window', {
      location: { hostname: 'stealorreveal.com', origin: 'https://stealorreveal.com', search: '' },
      gtag: gtagFn,
      dataLayer: [],
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
    });
    const { trackPageView: trackPageViewFresh } = await import('../../utils/analytics.js');
    window.gtag = gtagFn;
    trackPageViewFresh('/rules');
    expect(logEvent).not.toHaveBeenCalled();
    const pageViewEvents = gtagFn.mock.calls.filter((call) => call[0] === 'event' && call[1] === 'page_view');
    expect(pageViewEvents.length).toBe(1);
    expect(pageViewEvents[0]).toEqual([
      'event',
      'page_view',
      expect.objectContaining({
        page_location: 'https://stealorreveal.com/rules',
      }),
    ]);
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('flushes a queued landing page_view once Firebase analytics becomes available', async () => {
    vi.stubEnv('VITE_FIREBASE_MEASUREMENT_ID', 'G-FBONLY');
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', '');
    vi.resetModules();
    firebaseState.analytics = null;
    document.head.appendChild = vi.fn();
    vi.stubGlobal('window', {
      location: { hostname: 'stealorreveal.com', origin: 'https://stealorreveal.com', search: '' },
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
    });
    const { trackPageView: trackPageViewFresh, flushPendingPageViews: flushFresh } = await import(
      '../../utils/analytics.js'
    );
    trackPageViewFresh('/party/p1');
    expect(logEvent).not.toHaveBeenCalled();

    firebaseState.analytics = {};
    flushFresh();
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(logEvent.mock.calls[0][2].page_title).toBe('Party | StealOrReveal');
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('forwards page_view to gtag with the same params when a measurement id is set', async () => {
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', 'G-TESTID');
    vi.resetModules();
    const gtagFn = vi.fn();
    document.head.appendChild = vi.fn();
    vi.stubGlobal('window', {
      location: { hostname: 'stealorreveal.com', origin: 'https://stealorreveal.com', search: '' },
      gtag: gtagFn,
      dataLayer: [],
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
    });
    const { trackPageView: trackPageViewWithGa } = await import('../../utils/analytics.js');
    window.gtag = gtagFn;
    trackPageViewWithGa('/party/secret-id');
    expect(gtagFn).toHaveBeenCalledWith(
      'event',
      'page_view',
      expect.objectContaining({
        page_title: 'Party | StealOrReveal',
        page_location: 'https://stealorreveal.com/party/secret-id',
      }),
    );
    vi.unstubAllEnvs();
    vi.resetModules();
  });
});

describe('global sanitized page context', () => {
  const gtagMock = vi.fn();
  let documentReferrer = '';

  beforeEach(() => {
    firebaseState.analytics = {};
    resetAnalyticsPageViewState();
    logEvent.mockClear();
    setDefaultEventParameters.mockClear();
    gtagMock.mockClear();
    documentReferrer = '';
    vi.spyOn(document, 'referrer', 'get').mockImplementation(() => documentReferrer);
    document.title = "You're invited to SecretPartyNameXYZ | StealOrReveal";
    vi.stubGlobal('window', {
      location: {
        hostname: 'stealorreveal.com',
        origin: 'https://stealorreveal.com',
        pathname: '/party/party-1',
        search: '?t=secret#ignored',
      },
      gtag: gtagMock,
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
    });
    syncAnalyticsPageContext('/party/party-1');
    logEvent.mockClear();
    setDefaultEventParameters.mockClear();
    gtagMock.mockClear();
  });

  it('sanitizes page fields on custom events after Helmet sets a party title', () => {
    documentReferrer = 'https://stealorreveal.com/party/abc?t=secret#t=tok';
    syncAnalyticsPageContext('/party/party-1');
    logEvent.mockClear();
    trackParticipantJoin('party-1', 'share_link');
    const params = logEvent.mock.calls.find((call) => call[1] === 'participant_join')?.[2];
    expect(params.page_title).toBe('Party | StealOrReveal');
    expect(params.page_title).not.toContain('SecretPartyNameXYZ');
    expect(params.page_location).toBe('https://stealorreveal.com/party/party-1');
    expect(params.page_location).not.toContain('t=');
    expect(params.page_location).not.toContain('#');
    expect(params.page_referrer).toBe('https://stealorreveal.com/party/abc');
  });

  it('refreshes gtag set and Firebase defaults on route change', () => {
    syncAnalyticsPageContext('/rules');
    expect(gtagMock).toHaveBeenCalledWith(
      'set',
      expect.objectContaining({
        page_location: 'https://stealorreveal.com/rules',
      }),
    );
    expect(setDefaultEventParameters).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        page_location: 'https://stealorreveal.com/rules',
      }),
    );

    gtagMock.mockClear();
    setDefaultEventParameters.mockClear();
    syncAnalyticsPageContext('/party/refresh-id');
    expect(gtagMock).toHaveBeenCalledWith(
      'set',
      expect.objectContaining({
        page_title: 'Party | StealOrReveal',
        page_location: 'https://stealorreveal.com/party/refresh-id',
      }),
    );
    expect(setDefaultEventParameters).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        page_title: 'Party | StealOrReveal',
      }),
    );
  });

  it('sets sanitized gtag fields before the first config on module load', async () => {
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', 'G-ABC123XYZ');
    vi.resetModules();
    document.head.appendChild = vi.fn();
    const dataLayer = [];
    vi.stubGlobal('window', {
      location: {
        hostname: 'stealorreveal.com',
        origin: 'https://stealorreveal.com',
        pathname: '/party/x',
        search: '?t=secret',
        hash: '#t=tok',
      },
      dataLayer,
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
    });
    document.title = "You're invited to DistinctiveLeakTitleXYZ | StealOrReveal";
    await import('../../utils/analytics.js');

    const sanitizedTitle = 'Party | StealOrReveal';
    const sanitizedLocation = 'https://stealorreveal.com/party/x';

    const layerCommand = (entry, command) => entry?.[0] === command;
    const firstSetIndex = dataLayer.findIndex((entry) => layerCommand(entry, 'set'));
    const firstConfigIndex = dataLayer.findIndex((entry) => layerCommand(entry, 'config'));
    expect(firstSetIndex).toBeGreaterThanOrEqual(0);
    expect(firstConfigIndex).toBeGreaterThan(firstSetIndex);

    const firstSetFields = dataLayer[firstSetIndex][1];
    expect(firstSetFields.page_title).toBe(sanitizedTitle);
    expect(firstSetFields.page_location).toBe(sanitizedLocation);
    expect(firstSetFields.page_title).not.toContain('DistinctiveLeakTitleXYZ');

    for (const entry of dataLayer) {
      if (!layerCommand(entry, 'config')) {
        continue;
      }
      expect(entry[1]).toBe('G-ABC123XYZ');
      expect(entry[2]).toEqual(
        expect.objectContaining({
          send_page_view: false,
          page_title: sanitizedTitle,
          page_location: sanitizedLocation,
        }),
      );
      expect(entry[2].page_location).not.toContain('t=secret');
      expect(entry[2].page_title).not.toContain('DistinctiveLeakTitleXYZ');
    }

    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('buildFirebaseAnalyticsInitConfig returns sanitized fields for initializeAnalytics', () => {
    document.title = "You're invited to DistinctiveLeakTitleXYZ | StealOrReveal";
    window.location.pathname = '/party/x';
    window.location.search = '?t=secret';
    const config = buildFirebaseAnalyticsInitConfig('/party/x');
    expect(config).toEqual({
      send_page_view: false,
      page_title: 'Party | StealOrReveal',
      page_location: 'https://stealorreveal.com/party/x',
    });
    expect(config.page_title).not.toContain('DistinctiveLeakTitleXYZ');
    expect(config.page_location).not.toContain('t=secret');
  });

  it('chains page_referrer from enqueued page_location while Firebase analytics is pending', async () => {
    vi.stubEnv('VITE_FIREBASE_MEASUREMENT_ID', 'G-FBONLY');
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', '');
    vi.resetModules();
    firebaseState.analytics = null;
    vi.stubGlobal('window', {
      location: {
        hostname: 'stealorreveal.com',
        origin: 'https://stealorreveal.com',
        pathname: '/',
        search: '',
      },
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
    });
    const mod = await import('../../utils/analytics.js');
    mod.trackPageView('/party/enqueued-a');
    mod.trackPageView('/party/enqueued-b');
    firebaseState.analytics = {};
    mod.flushPendingPageViews();
    expect(logEvent.mock.calls[1][2].page_referrer).toBe('https://stealorreveal.com/party/enqueued-a');
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('stops queueing pending page views when Firebase analytics is unsupported', async () => {
    vi.stubEnv('VITE_FIREBASE_MEASUREMENT_ID', 'G-FBONLY');
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', '');
    vi.resetModules();
    firebaseState.analytics = null;
    const mod = await import('../../utils/analytics.js');
    mod.trackPageView('/party/q');
    expect(logEvent).not.toHaveBeenCalled();
    mod.notifyFirebaseAnalyticsSupport(false);
    mod.trackPageView('/party/q2');
    expect(logEvent).not.toHaveBeenCalled();
    firebaseState.analytics = {};
    mod.flushPendingPageViews();
    expect(logEvent).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('drops oldest pending page views beyond the cap', async () => {
    vi.stubEnv('VITE_FIREBASE_MEASUREMENT_ID', 'G-FBONLY');
    vi.stubEnv('VITE_GA_MEASUREMENT_ID', '');
    vi.resetModules();
    firebaseState.analytics = null;
    vi.stubGlobal('window', {
      location: {
        hostname: 'stealorreveal.com',
        origin: 'https://stealorreveal.com',
        pathname: '/',
        search: '',
      },
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
    });
    const mod = await import('../../utils/analytics.js');
    for (let i = 0; i < 12; i += 1) {
      mod.trackPageView(`/queued/${i}`);
    }
    firebaseState.analytics = {};
    mod.flushPendingPageViews();
    expect(logEvent).toHaveBeenCalledTimes(10);
    expect(logEvent.mock.calls[0][2].page_location).toBe('https://stealorreveal.com/queued/2');
    expect(logEvent.mock.calls[9][2].page_location).toBe('https://stealorreveal.com/queued/11');
    vi.unstubAllEnvs();
    vi.resetModules();
  });
});