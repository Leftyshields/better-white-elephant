#!/usr/bin/env node
/**
 * After prerender, start the Firebase Hosting emulator and check that
 * marketing URLs return 200 without a trailing slash, and that the
 * slash form 301s to the no-slash URL.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'client/dist');
const PORT = process.env.HOSTING_CHECK_PORT || '8098';
const ORIGIN = process.env.HOSTING_CHECK_ORIGIN;

const MARKETING_NO_SLASH = [
  '/virtual-white-elephant',
  '/dirty-santa-online',
  '/how-to-play',
  '/rules',
];

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

async function request(url) {
  const res = await fetch(url, { redirect: 'manual' });
  const location = res.headers.get('location');
  const body = res.status === 200 || res.status === 404 ? await res.text() : '';
  return { status: res.status, location, body };
}

function locationPath(location, origin) {
  if (!location) return null;
  if (location.startsWith('http://') || location.startsWith('https://')) {
    return new URL(location).pathname;
  }
  return location;
}

async function runAssertions(origin) {
  let failed = 0;
  const home = await request(`${origin}/`);
  if (home.status !== 200) {
    fail(`GET / expected 200, got ${home.status}`);
    failed += 1;
  }

  for (const path of MARKETING_NO_SLASH) {
    const ok = await request(`${origin}${path}`);
    if (ok.status !== 200) {
      fail(`GET ${path} expected 200, got ${ok.status}`);
      failed += 1;
    } else {
      const canonical = ok.body.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/i);
      const href = canonical && canonical[0].match(/\bhref=["']([^"']+)["']/i);
      if (!href || href[1].endsWith('/') && href[1] !== `${origin}/` && !href[1].endsWith('stealorreveal.com/')) {
        // allow only the site root to end with /
        if (!href) {
          fail(`${path} is missing a canonical`);
          failed += 1;
        } else if (href[1].endsWith('/') && !/stealorreveal\.com\/$/.test(href[1])) {
          fail(`${path} canonical should have no trailing slash: ${href[1]}`);
          failed += 1;
        }
      }
    }

    const slashed = await request(`${origin}${path}/`);
    if (slashed.status !== 301) {
      fail(`GET ${path}/ expected 301, got ${slashed.status}`);
      failed += 1;
    } else {
      const dest = locationPath(slashed.location, origin);
      if (dest !== path) {
        fail(`GET ${path}/ 301 Location should be ${path}, got ${slashed.location}`);
        failed += 1;
      }
    }
  }

  for (const path of ['/party/demo-party', '/profile']) {
    const res = await request(`${origin}${path}`);
    if (res.status !== 200) {
      fail(`GET ${path} expected 200 (app shell), got ${res.status}`);
      failed += 1;
    } else if (!/\bnoindex\b/i.test(res.body)) {
      fail(`${path} first HTML must include robots noindex`);
      failed += 1;
    }
  }

  const holiday = await request(`${origin}/holiday`);
  if (holiday.status !== 302) {
    fail(`GET /holiday expected 302, got ${holiday.status}`);
    failed += 1;
  } else if (!holiday.location || !holiday.location.includes('utm_source=linkedin&utm_medium=social&utm_campaign=holiday2026')) {
    fail(`GET /holiday should redirect to the LinkedIn campaign, got ${holiday.location}`);
    failed += 1;
  }

  const extraOk = ['/terms', '/privacy', '/contact', '/robots.txt', '/sitemap.xml'];
  for (const path of extraOk) {
    const res = await request(`${origin}${path}`);
    if (res.status !== 200) {
      fail(`GET ${path} expected 200, got ${res.status}`);
      failed += 1;
    }
  }

  const unknownPaths = [
    '/this-page-does-not-exist',
    '/not-a-real-page/either',
    '/party',
    '/index.php',
  ];
  for (const path of unknownPaths) {
    const res = await request(`${origin}${path}`);
    if (res.status !== 404) {
      fail(`GET ${path} expected 404, got ${res.status}`);
      failed += 1;
    } else if (!/Page not found/i.test(res.body) || !/<h1\b[^>]*>Page not found<\/h1>/i.test(res.body)) {
      fail(`${path} 404 body should be the branded 404 page`);
      failed += 1;
    } else if (!/\bnoindex\b/i.test(res.body)) {
      fail(`${path} 404 HTML must include robots noindex`);
      failed += 1;
    }
  }

  if (failed > 0) {
    throw new Error(`${failed} hosting URL check(s) failed`);
  }
  console.log('Hosting URL checks passed (no-slash 200, slash 301, app routes noindex, unknown paths 404)');
}

async function startEmulatorAndCheck() {
  if (!existsSync(join(dist, 'app.html')) || !existsSync(join(dist, 'how-to-play/index.html'))) {
    console.error('client/dist is missing prerendered files — run the client build first');
    process.exit(1);
  }

  const firebaseBin = existsSync(join(root, 'node_modules/.bin/firebase'))
    ? join(root, 'node_modules/.bin/firebase')
    : 'firebase';

  const inner = `HOSTING_CHECK_ORIGIN=http://127.0.0.1:${PORT} node scripts/check-hosting-urls.mjs`;
  const child = spawn(
    firebaseBin,
    ['emulators:exec', '--only', 'hosting', '--project', 'better-white-elephant', inner],
    { cwd: root, stdio: 'inherit', env: { ...process.env } },
  );

  const exitCode = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
  process.exit(exitCode);
}

if (ORIGIN) {
  try {
    await runAssertions(ORIGIN);
  } catch (error) {
    console.error(error.message || error);
    process.exit(1);
  }
} else {
  await startEmulatorAndCheck();
}
