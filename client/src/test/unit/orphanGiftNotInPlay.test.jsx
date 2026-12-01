import { describe, expect, it } from 'vitest';
import { gameActions, gameReducer, initialState } from '../../reducers/gameReducer.js';

describe('gifts that are not in this game', () => {
  it('does not show a leftover gift as unwrapped', () => {
    const withState = gameReducer(initialState, gameActions.gameStarted({
      phase: 'ACTIVE',
      stateVersion: 1,
      wrappedGifts: ['g1', 'g2'],
      unwrappedGifts: [],
      turnOrder: ['host', 'guest'],
      turnQueue: ['host', 'guest', 'guest', 'host'],
      currentTurnIndex: 0,
      currentPlayerId: 'host',
    }, [], []));

    const next = gameReducer(withState, gameActions.giftsMetadataLoaded([
      { id: 'g1', title: 'Charger', submitterId: 'host' },
      { id: 'g2', title: 'Coffee', submitterId: 'guest' },
      { id: 'orphan', title: 'Amazon.com', submitterId: 'left' },
    ]));

    expect(Object.keys(next.gifts).sort()).toEqual(['g1', 'g2']);
    expect(next.gifts.g1.isWrapped).toBe(true);
    expect(next.gifts.g2.isWrapped).toBe(true);
  });
});
