import test from 'node:test';
import assert from 'node:assert/strict';
import { playersWithGiftsForStart } from '../utils/game-start-players.js';
import { validateGameStartGiftAssignment } from '../utils/game-start-validation.js';

test('drops empty invite-link seats so host + one gifted guest can start', () => {
  const going = [
    { id: 'host' },
    { id: 'ghost-no-gift' },
    { id: 'guest' },
  ];
  const gifts = [
    { id: 'g1', submitterId: 'host' },
    { id: 'g2', submitterId: 'guest' },
  ];
  const { players, playerGifts } = playersWithGiftsForStart(going, gifts);
  assert.deepEqual(players.map((p) => p.id).sort(), ['guest', 'host']);
  const result = validateGameStartGiftAssignment({
    goingParticipantIds: players.map((p) => p.id),
    gifts: playerGifts,
  });
  assert.equal(result.valid, true);
});

test('a gift from someone who left does not enter the wrapped pile', () => {
  const going = [{ id: 'host' }, { id: 'guest' }];
  const gifts = [
    { id: 'g1', submitterId: 'host' },
    { id: 'g2', submitterId: 'guest' },
    { id: 'orphan', submitterId: 'left-the-party' },
  ];
  const { players, playerGifts } = playersWithGiftsForStart(going, gifts);
  assert.deepEqual(players.map((p) => p.id).sort(), ['guest', 'host']);
  assert.deepEqual(playerGifts.map((g) => g.id).sort(), ['g1', 'g2']);
});

test('keeps bots that have gifts', () => {
  const bot = 'bot_party_1';
  const { players } = playersWithGiftsForStart(
    [{ id: 'host' }, { id: bot }],
    [{ submitterId: 'host' }, { submitterId: bot }],
  );
  assert.deepEqual(players.map((p) => p.id).sort(), [bot, 'host']);
});
