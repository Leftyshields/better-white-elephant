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

vi.mock('../../utils/firebase.js', () => ({
  analytics: {},
}));

import {
  trackCreateParty,
  setOrganizerUserProperty,
  trackStartGame,
  setPartyAnalyticsHints,
  trackEvent,
  trackGameComplete,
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

const { logEvent, setUserProperties } = firebaseAnalyticsMocks;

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

  it('default event parameters include environment and is_test on production host', () => {
    const defaults = buildDefaultEventParameters();
    expect(defaults).toMatchObject({
      environment: 'production',
      is_test: 'false',
    });
  });
});