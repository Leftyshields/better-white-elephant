import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
  dispatchAnalyticsEvent,
  minutesVsScheduled,
  resetErrorEventFloodGuardForTests,
  trackError,
  trackEvent,
  trackHostTakeover,
  trackHostTakeoverAvailable,
  trackInviteSent,
  trackParticipantLeft,
  trackShare,
  trackStartGame,
} from '../../utils/analytics.js';
import { installClientErrorReporting } from '../../utils/reportClientError.js';
import { sanitizeErrorMessage } from '../../utils/sanitizeErrorMessage.js';

const { logEvent } = firebaseAnalyticsMocks;

describe('instrumentation telemetry', () => {
  beforeEach(() => {
    logEvent.mockReset();
    logEvent.mockImplementation(() => {});
    resetErrorEventFloodGuardForTests();
    vi.stubGlobal('window', {
      location: { hostname: 'stealorreveal.com', pathname: '/party/p1', search: '', origin: 'https://stealorreveal.com' },
      gtag: vi.fn(),
      localStorage: {
        store: {},
        getItem(key) {
          return this.store[key] ?? null;
        },
        setItem(key, value) {
          this.store[key] = value;
        },
      },
      addEventListener: vi.fn(),
      __sorClientErrorsInstalled: false,
    });
    vi.stubGlobal('document', { title: 'Party | StealOrReveal', referrer: '' });
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true })));
    delete import.meta.env.VITE_POSTHOG_KEY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('minutesVsScheduled: negative early, positive late, null without date', () => {
    const scheduled = new Date('2025-12-20T20:00:00Z');
    expect(minutesVsScheduled(scheduled, Date.parse('2025-12-20T19:30:00Z'))).toBe(-30);
    expect(minutesVsScheduled(scheduled, Date.parse('2025-12-20T20:15:00Z'))).toBe(15);
    expect(minutesVsScheduled(null)).toBeNull();
  });

  it('fires invite_sent and share with expected params', () => {
    trackInviteSent('party-a', 'email', true);
    expect(logEvent).toHaveBeenCalledWith(
      expect.anything(),
      'invite_sent',
      expect.objectContaining({ party_id: 'party-a', method: 'email', success: true }),
    );

    trackShare('party-a', 'copy_link');
    expect(logEvent).toHaveBeenCalledWith(
      expect.anything(),
      'share',
      expect.objectContaining({ party_id: 'party-a', method: 'copy_link' }),
    );
  });

  it('start_game includes schedule and seat metrics', () => {
    trackStartGame('party-a', 4, {
      seatCount: 5,
      seatsWithoutGift: 1,
      minutesVsScheduled: -10,
      priceLimit: 35,
    });
    expect(logEvent).toHaveBeenCalledWith(
      expect.anything(),
      'start_game',
      expect.objectContaining({
        party_id: 'party-a',
        participant_count: 4,
        seat_count: 5,
        seats_without_gift: 1,
        minutes_vs_scheduled: -10,
        price_limit: 35,
      }),
    );
  });

  it('logs host takeover availability and execution', () => {
    trackHostTakeoverAvailable('party-a', 'steal');
    trackHostTakeover('party-a', 'steal');
    expect(logEvent).toHaveBeenCalledWith(
      expect.anything(),
      'host_takeover_available',
      expect.objectContaining({ party_id: 'party-a', takeover_action: 'steal' }),
    );
    expect(logEvent).toHaveBeenCalledWith(
      expect.anything(),
      'host_takeover',
      expect.objectContaining({ party_id: 'party-a', takeover_action: 'steal' }),
    );
  });

  it('participant_left uses page_hide method', () => {
    trackParticipantLeft('party-a', 'page_hide');
    expect(logEvent).toHaveBeenCalledWith(
      expect.anything(),
      'participant_left',
      expect.objectContaining({ party_id: 'party-a', method: 'page_hide' }),
    );
  });

  it('sanitizes emails, urls, and token-like strings', () => {
    expect(sanitizeErrorMessage('failed for user@example.com now')).toBe('failed for [email] now');
    expect(sanitizeErrorMessage('load https://secret.example.com/path failed')).toBe('load [url] failed');
    const token = 'a'.repeat(32);
    expect(sanitizeErrorMessage(`bad token ${token} here`)).toBe('bad token [redacted] here');
  });

  it('sanitizes a 100k-character string quickly', () => {
    const huge = 'x'.repeat(100_000);
    const start = performance.now();
    const out = sanitizeErrorMessage(huge);
    expect(performance.now() - start).toBeLessThan(100);
    expect(out.length).toBeLessThanOrEqual(201);
  });

  it('tracks client errors and logs to the console', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    installClientErrorReporting();
    const errorHandler = window.addEventListener.mock.calls.find(([type]) => type === 'error')?.[1];
    const rejectionHandler = window.addEventListener.mock.calls.find(
      ([type]) => type === 'unhandledrejection',
    )?.[1];
    expect(errorHandler).toBeTypeOf('function');
    const err = new Error('inner');
    errorHandler({ message: 'boom@x.com', error: err });
    expect(consoleError).toHaveBeenCalledWith('❌ Global error:', err);
    rejectionHandler({ reason: 'rejected' });
    expect(consoleError).toHaveBeenCalledWith('❌ Unhandled promise rejection:', 'rejected');
    expect(logEvent).toHaveBeenCalledWith(
      expect.anything(),
      'error',
      expect.objectContaining({ error_type: 'uncaught_error', location: 'window' }),
    );
    consoleError.mockRestore();
  });

  it('caps explicit error events per session and dedupes type:message', () => {
    for (let i = 0; i < 12; i += 1) {
      trackError('dup_type', `unique-${i}`, 'unit');
    }
    expect(logEvent).toHaveBeenCalledTimes(10);

    resetErrorEventFloodGuardForTests();
    logEvent.mockClear();
    trackError('repeat', 'same msg', 'unit');
    trackError('repeat', 'same msg', 'unit');
    expect(logEvent).toHaveBeenCalledTimes(1);
  });

  it('window errors use a separate smaller cap so explicit failures still fire', () => {
    for (let i = 0; i < 8; i += 1) {
      trackError('uncaught_error', `noise-${i}`, 'window', { source: 'window' });
    }
    expect(logEvent).toHaveBeenCalledTimes(5);
    logEvent.mockClear();
    trackError('start_game_failed', 'Server said no', 'PartyLobby');
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(logEvent).toHaveBeenCalledWith(
      expect.anything(),
      'error',
      expect.objectContaining({ error_type: 'start_game_failed' }),
    );
  });

  it('does not throw when Firebase and gtag both fail during trackEvent', () => {
    logEvent.mockImplementation(() => {
      throw new Error('firebase down');
    });
    window.gtag = vi.fn(() => {
      throw new Error('gtag down');
    });
    expect(() =>
      trackEvent('submit_gift', { party_id: 'party-a' }),
    ).not.toThrow();
  });

  it('does not throw when analytics throws after a successful action simulation', () => {
    logEvent.mockImplementation(() => {
      throw new Error('analytics exploded');
    });
    let committed = false;
    const simulateGiftCommit = () => {
      committed = true;
      trackEvent('submit_gift', { party_id: 'party-z' });
      return committed;
    };
    expect(simulateGiftCommit()).toBe(true);
    expect(committed).toBe(true);
  });

  it('mirrors core events to PostHog when VITE_POSTHOG_KEY is set', () => {
    import.meta.env.VITE_POSTHOG_KEY = 'phc_test_public_key';
    dispatchAnalyticsEvent('create_party', { party_id: 'party-a', has_title: true });
    expect(fetch).toHaveBeenCalledWith(
      'https://us.i.posthog.com/capture/',
      expect.objectContaining({
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'text/plain' },
      }),
    );
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.event).toBe('create_party');
    expect(body.api_key).toBe('phc_test_public_key');
  });

  it('trackError reuses sanitizeErrorMessage for all paths', () => {
    logEvent.mockClear();
    trackError('test', 'Problem for alice@corp.test at https://x.test/y', 'unit');
    expect(logEvent).toHaveBeenCalledWith(
      expect.anything(),
      'error',
      expect.objectContaining({ error_message: 'Problem for [email] at [url]' }),
    );
  });
});