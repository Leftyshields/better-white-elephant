/**
 * gameMetrics collection is denied to all clients.
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, beforeEach, describe, it } from 'node:test';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RULES_PATH = resolve(__dirname, '../firestore.rules');
const PROJECT_ID = 'better-white-elephant-rules-test';

const HOST_ID = 'metrics-host-fake';
const PARTY_ID = 'metrics-party-fake';
const METRICS_ID = PARTY_ID;

/** @type {import('@firebase/rules-unit-testing').RulesTestEnvironment} */
let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync(RULES_PATH, 'utf8') },
  });
});

after(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

const hostDb = () =>
  testEnv.authenticatedContext(HOST_ID, { firebase: { sign_in_provider: 'google.com' } }).firestore();

describe('gameMetrics rules', () => {
  it('denies read and write for signed-in host', async () => {
    const db = hostDb();
    const ref = doc(db, 'gameMetrics', METRICS_ID);
    await assertFails(getDoc(ref));
    await assertFails(
      setDoc(ref, { partyId: METRICS_ID, schemaVersion: 1 }),
    );
  });

  it('denies read and write when signed out', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    const ref = doc(db, 'gameMetrics', METRICS_ID);
    await assertFails(getDoc(ref));
    await assertFails(setDoc(ref, { schemaVersion: 1 }));
  });

  it('allows nothing — seed only via rules-disabled harness for other tests', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = doc(context.firestore(), 'gameMetrics', METRICS_ID);
      await assertSucceeds(setDoc(ref, { partyId: METRICS_ID, schemaVersion: 1 }));
    });
  });
});