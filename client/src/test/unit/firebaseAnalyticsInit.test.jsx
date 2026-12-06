import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const firebaseSrc = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../../utils/firebase.js'),
  'utf8',
);

describe('firebase analytics initialization', () => {
  it('wires sanitized init config from analytics into initializeAnalytics', () => {
    expect(firebaseSrc).toContain('buildFirebaseAnalyticsInitConfig');
    expect(firebaseSrc).toContain('const initConfig = mod.buildFirebaseAnalyticsInitConfig(pathname)');
    expect(firebaseSrc).toContain('config: initConfig');
    expect(firebaseSrc).not.toMatch(
      /initializeAnalytics\([^)]*config:\s*\{\s*send_page_view:\s*false\s*,?\s*\}/,
    );
  });
});