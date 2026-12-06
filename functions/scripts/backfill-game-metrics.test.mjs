/**
 * CLI safety for backfill-game-metrics.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveBackfillProjectId,
  partiesFingerprintUnchanged,
} from './backfill-game-metrics-lib.mjs';

test('resolveBackfillProjectId: rejects missing --project', () => {
  const r = resolveBackfillProjectId(['--write'], {});
  assert.equal(r.error, 'missing');
});

test('resolveBackfillProjectId: rejects when env project disagrees', () => {
  const r = resolveBackfillProjectId(['--project', 'proj-a'], {
    GOOGLE_CLOUD_PROJECT: 'proj-b',
  });
  assert.equal(r.error, 'mismatch');
  assert.equal(r.projectId, 'proj-a');
  assert.equal(r.cloudProject, 'proj-b');
});

test('resolveBackfillProjectId: accepts matching --project and GOOGLE_CLOUD_PROJECT', () => {
  const r = resolveBackfillProjectId(['--project', 'my-prod'], {
    GOOGLE_CLOUD_PROJECT: 'my-prod',
  });
  assert.equal(r.projectId, 'my-prod');
});

test('partiesFingerprintUnchanged detects count or updatedAt drift', () => {
  assert.equal(
    partiesFingerprintUnchanged(
      { count: 2, latestUpdatedAtMs: 100 },
      { count: 2, latestUpdatedAtMs: 100 },
    ),
    true,
  );
  assert.equal(
    partiesFingerprintUnchanged(
      { count: 2, latestUpdatedAtMs: 100 },
      { count: 3, latestUpdatedAtMs: 100 },
    ),
    false,
  );
  assert.equal(
    partiesFingerprintUnchanged(
      { count: 2, latestUpdatedAtMs: 100 },
      { count: 2, latestUpdatedAtMs: 101 },
    ),
    false,
  );
});