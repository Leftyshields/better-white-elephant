/**
 * GA4 game_complete: host browser only, once per party (localStorage guard).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  markGameCompleteSent,
  shouldSendHostGameComplete,
} from '../../utils/analyticsContext.js';

describe('shouldSendHostGameComplete', () => {
  /** @type {{ store: Record<string, string>, getItem: (key: string) => string | null, setItem: (key: string, value: string) => void }} */
  let storage;

  beforeEach(() => {
    storage = {
      store: {},
      getItem(key) {
        return this.store[key] ?? null;
      },
      setItem(key, value) {
        this.store[key] = value;
      },
    };
  });

  it('allows the host once and blocks a second game-ended for the same party', () => {
    const args = { uid: 'host-1', adminId: 'host-1', partyId: 'party-a', storage };
    expect(shouldSendHostGameComplete(args)).toBe(true);
    markGameCompleteSent('party-a', storage);
    expect(shouldSendHostGameComplete(args)).toBe(false);
  });

  it('does not send from a non-host browser', () => {
    expect(
      shouldSendHostGameComplete({
        uid: 'guest-1',
        adminId: 'host-1',
        partyId: 'party-b',
        storage,
      }),
    ).toBe(false);
  });
});