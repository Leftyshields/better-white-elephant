/**
 * Unit tests for gameMetricsLogic (pure functions).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ABANDONMENT_THRESHOLDS,
  GAME_METRICS_ALLOWED_KEYS,
  assertOnlyAllowedKeys,
  buildMetricsDoc,
  classifyOutcome,
  classifyTest,
  countEngagedSeats,
  mergeStickyIsTest,
} from './gameMetricsLogic.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const BASE = Date.UTC(2026, 11, 1, 12, 0, 0);

function ts(ms) {
  return { toMillis: () => ms };
}

function seat(id, fields = {}) {
  return { id, data: () => fields };
}

const NOW = ts(BASE);

test('classifyTest: bot seat is test', () => {
  const r = classifyTest({ title: 'Holiday Party', adminId: 'host-fake-001' }, ['bot_party_x_1']);
  assert.equal(r.isTest, true);
  assert.ok(r.testReasons.includes('bot'));
});

test('classifyTest: test-admin- host fixture', () => {
  const r = classifyTest({ title: 'Real Night', adminId: 'test-admin-12345' }, []);
  assert.equal(r.isTest, true);
  assert.ok(r.testReasons.includes('fixture'));
});

test('classifyTest: title variants', () => {
  for (const title of ['Test Party', 'Playtest 1121 D', 'Testy', 'TEST GAME']) {
    const r = classifyTest({ title, adminId: 'host-fake-002' }, []);
    assert.equal(r.isTest, true, title);
    assert.ok(r.testReasons.includes('title'), title);
  }
});

test('classifyTest: production titles', () => {
  for (const title of [
    'Contest night',
    'Latest gifts',
    'AKS White Elephant 2026',
    'Draft Holiday',
  ]) {
    const r = classifyTest({ title, adminId: 'host-fake-003' }, []);
    assert.equal(r.isTest, false, title);
  }
});

test('classifyTest: internal host list', () => {
  const fakeInternal = 'fake-internal-host-uid-abc';
  const r = classifyTest(
    { title: 'Office party', adminId: fakeInternal },
    [],
    { internalHostUids: [fakeInternal] },
  );
  assert.equal(r.isTest, true);
  assert.ok(r.testReasons.includes('internal_host'));
});

test('classifyTest: sticky isTest survives clean title on second call', () => {
  const first = classifyTest({ title: 'Test Party', adminId: 'host-fake-004' }, []);
  const merged = mergeStickyIsTest({ isTest: true, testReasons: first.testReasons }, classifyTest(
    { title: 'Office party', adminId: 'host-fake-004' },
    [],
  ));
  assert.equal(merged.isTest, true);
});

test('countEngagedSeats: 30 seats with 14 empty (scanner shape)', () => {
  const host = 'host-fake-005';
  const seats = [seat(host, { hasGift: true, ready: true })];
  for (let i = 0; i < 15; i += 1) {
    seats.push(seat(`guest-gift-${i}`, { hasGift: true, ready: true }));
  }
  for (let i = 0; i < 14; i += 1) {
    seats.push(seat(`guest-empty-${i}`, { hasGift: false, ready: false }));
  }
  assert.equal(seats.length, 30);
  assert.equal(countEngagedSeats(host, seats), 16);
});

test('buildMetricsDoc: peakSeats running max (20 then 18 stays 20)', () => {
  const host = 'host-fake-006';
  const party1 = {
    id: 'party-peak-1',
    adminId: host,
    status: 'LOBBY',
    participantCount: 20,
    createdAt: NOW,
    updatedAt: NOW,
    config: {},
  };
  const doc1 = buildMetricsDoc(null, party1, [seat(host)], NOW, { source: 'trigger' });
  assert.equal(doc1.peakSeats, 20);

  const party2 = { ...party1, participantCount: 18 };
  const doc2 = buildMetricsDoc(doc1, party2, [seat(host)], NOW, { source: 'trigger' });
  assert.equal(doc2.peakSeats, 20);
});

test('buildMetricsDoc: completion recorded once when ENDED applied twice', () => {
  const host = 'host-fake-007';
  const started = ts(BASE - 3600_000);
  const ended = ts(BASE);
  const party = {
    id: 'party-end-once',
    adminId: host,
    status: 'ENDED',
    participantCount: 4,
    createdAt: ts(BASE - 7200_000),
    updatedAt: ended,
    endedAt: ended,
    config: { returnToStart: true },
    gameState: {
      turnOrder: ['a', 'b', 'c', 'd'],
      history: [{ type: 'STEAL' }, { type: 'PICK' }],
    },
  };
  const seats = [seat(host)];
  const first = buildMetricsDoc(null, party, seats, NOW, {
    source: 'trigger',
    eventStartedAt: started,
  });
  assert.equal(first.completionRecorded, true);
  assert.equal(first.playersAtEnd, 4);

  const second = buildMetricsDoc(first, party, seats, NOW, { source: 'trigger' });
  assert.equal(second.completionRecorded, true);
  assert.equal(second.durationSeconds, 3600);
});

test('buildMetricsDoc: startedAt set once', () => {
  const host = 'host-fake-008';
  const started = ts(BASE - 1000);
  const partyActive = {
    id: 'party-start-once',
    adminId: host,
    status: 'ACTIVE',
    participantCount: 2,
    createdAt: NOW,
    updatedAt: NOW,
    config: {},
    gameState: { turnOrder: ['a', 'b'], history: [] },
  };
  const first = buildMetricsDoc(null, partyActive, [seat(host)], NOW, {
    source: 'trigger',
    eventStartedAt: started,
  });
  assert.equal(timestampMs(first.startedAt), BASE - 1000);

  const second = buildMetricsDoc(first, { ...partyActive, updatedAt: ts(BASE + 1000) }, [seat(host)], NOW, {
    source: 'trigger',
    eventStartedAt: ts(BASE + 5000),
  });
  assert.equal(timestampMs(second.startedAt), BASE - 1000);
});

function timestampMs(t) {
  return t?.toMillis?.() ?? null;
}

test('buildMetricsDoc: deleted path uses sticky isTest, not prev.adminId', () => {
  const prev = {
    partyId: 'party-deleted',
    isTest: true,
    testReasons: ['title_test_prefix'],
    peakSeats: 3,
    peakEngagedSeats: 2,
    status: 'LOBBY',
    outcome: 'open',
    completionRecorded: false,
    source: 'trigger',
    createdAt: NOW,
    updatedAt: NOW,
    lastActivityAt: NOW,
    partyDate: null,
    startedAt: null,
    endedAt: null,
    abandonmentCheckedAt: null,
    abandonmentReason: null,
    peakRecordedAt: NOW,
    metricsWrittenAt: NOW,
    startedAtApprox: false,
    deleted: false,
    adminId: 'should-not-be-used',
  };
  const doc = buildMetricsDoc(prev, null, [], NOW, { source: 'retention_pre_delete', deleted: true });
  assert.equal(doc.isTest, true);
  assert.equal(doc.testReasons.includes('title_test_prefix'), true);
  assert.equal(doc.status, 'DELETED');
});

test('buildMetricsDoc: document keys match allowlist only (no personal fields)', () => {
  const host = 'host-fake-009';
  const party = {
    id: 'party-keys',
    adminId: host,
    title: 'Secret Title',
    hostDisplayName: 'Secret Name',
    status: 'LOBBY',
    participantCount: 1,
    createdAt: NOW,
    updatedAt: NOW,
    config: {},
  };
  const doc = buildMetricsDoc(null, party, [seat(host)], NOW, { source: 'trigger' });
  for (const key of Object.keys(doc)) {
    assert.ok(GAME_METRICS_ALLOWED_KEYS.has(key), `unexpected key ${key}`);
  }
  assert.ok(!('title' in doc));
  assert.ok(!('adminId' in doc));
  assert.ok(!('organizerKey' in doc));
  assert.throws(() => assertOnlyAllowedKeys({ ...doc, organizerKey: 'deadbeef' }));
});

test('classifyOutcome: LOBBY idle without date — open at 6d23h, abandoned at 7d', () => {
  const sixDays23hMs = 6 * MS_PER_DAY + 23 * 3600 * 1000;
  const created = BASE - sixDays23hMs;
  const metrics = {
    status: 'LOBBY',
    createdAt: ts(created),
    lastActivityAt: ts(created),
    updatedAt: ts(created),
    partyDate: null,
  };
  const open = classifyOutcome(metrics, BASE, ABANDONMENT_THRESHOLDS);
  assert.equal(open.outcome, 'open');

  const abandoned = classifyOutcome(
    metrics,
    created + ABANDONMENT_THRESHOLDS.LOBBY_IDLE_NO_DATE_MS,
    ABANDONMENT_THRESHOLDS,
  );
  assert.equal(abandoned.outcome, 'abandoned');
  assert.equal(abandoned.abandonReason, 'lobby_stale');
});

test('classifyOutcome: LOBBY more than 3 days past partyDate', () => {
  const partyDate = ts(BASE - 4 * MS_PER_DAY);
  const metrics = {
    status: 'LOBBY',
    partyDate,
    createdAt: partyDate,
    lastActivityAt: partyDate,
    updatedAt: partyDate,
  };
  const r = classifyOutcome(metrics, BASE, ABANDONMENT_THRESHOLDS);
  assert.equal(r.outcome, 'abandoned');
  assert.equal(r.abandonReason, 'lobby_stale');
});

test('classifyOutcome: ACTIVE idle 24 hours', () => {
  const last = BASE - ABANDONMENT_THRESHOLDS.ACTIVE_IDLE_MS;
  const metrics = {
    status: 'ACTIVE',
    createdAt: ts(last - MS_PER_DAY),
    lastActivityAt: ts(last),
    updatedAt: ts(last),
    partyDate: null,
  };
  const r = classifyOutcome(metrics, BASE, ABANDONMENT_THRESHOLDS);
  assert.equal(r.outcome, 'abandoned');
  assert.equal(r.abandonReason, 'active_stale');
});

test('classifyOutcome: CANCELLED is outcome cancelled, not abandoned', () => {
  const metrics = {
    status: 'CANCELLED',
    createdAt: NOW,
    lastActivityAt: NOW,
    updatedAt: NOW,
  };
  const r = classifyOutcome(metrics, BASE, ABANDONMENT_THRESHOLDS);
  assert.equal(r.outcome, 'cancelled');
  assert.notEqual(r.outcome, 'abandoned');
  assert.equal(r.abandonedAt, null);
  assert.equal(r.abandonReason, null);
});

test('classifyOutcome: ENDED is completed', () => {
  const r = classifyOutcome({ status: 'ENDED' }, BASE, ABANDONMENT_THRESHOLDS);
  assert.equal(r.outcome, 'completed');
});