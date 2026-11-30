#!/usr/bin/env node
/**
 * After `vite build`, prerender marketing routes into dist/<path>/index.html
 * so Firebase Hosting serves full HTML before the SPA rewrite.
 *
 * The untouched Vite shell (empty #root) is saved as dist/app.html and is
 * the Hosting catch-all target, so /party/* and /profile are not served
 * the prerendered home page. Home stays at dist/index.html.
 *
 * Usage: node scripts/prerender-marketing.mjs
 * Requires: client build already in client/dist, playwright browsers installed.
 */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, extname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  dedupeHeadTags,
  injectRobotsNoindex,
  verifyPrerenderArtifacts,
} from './prerender-html.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'client/dist');
const routesModule = join(root, 'client/src/seo/marketingRoutes.js');

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
};

function contentType(filePath) {
  return mime[extname(filePath)] || 'application/octet-stream';
}

function startStaticServer() {
  return new Promise((resolveServer) => {
    const shell = join(dist, 'app.html');
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const candidate = resolve(join(dist, urlPath));
      const escaped = relative(dist, candidate).startsWith('..') || resolve(candidate) === resolve(join(dist, '..'));
      const serveFile = (filePath) => {
        try {
          const body = readFileSync(filePath);
          res.writeHead(200, { 'Content-Type': contentType(filePath) });
          res.end(body);
        } catch {
          res.writeHead(404);
          res.end('not found');
        }
      };

      if (
        !escaped &&
        urlPath !== '/' &&
        extname(candidate) &&
        existsSync(candidate)
      ) {
        serveFile(candidate);
        return;
      }
      serveFile(shell);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolveServer({ server, port });
    });
  });
}

async function loadPlaywright() {
  const candidates = [
    join(root, 'client/node_modules/playwright/index.mjs'),
    join(root, 'client/node_modules/playwright/index.js'),
    'playwright',
  ];
  for (const id of candidates) {
    try {
      return await import(/* @vite-ignore */ id.startsWith('/') ? pathToFileURL(id).href : id);
    } catch {
      /* try next */
    }
  }
  console.error(
    'playwright not found — from client/: npm i && npx playwright install chromium',
  );
  process.exit(1);
}

async function main() {
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('client/dist/index.html missing — run vite build first');
    process.exit(1);
  }

  const { MARKETING_ROUTES } = await import(/* @vite-ignore */ pathToFileURL(routesModule).href);

  // Save the empty Vite shell before overwriting dist/index.html with home.
  writeFileSync(join(dist, 'app.html'), readFileSync(join(dist, 'index.html'), 'utf8'), 'utf8');
  console.log('saved Vite shell → dist/app.html');

  const { chromium } = await loadPlaywright();
  const { server, port } = await startStaticServer();
  const base = `http://127.0.0.1:${port}`;

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  for (const route of MARKETING_ROUTES) {
    const path = route.path === '/' ? '/' : route.path;
    const url = `${base}${path}`;
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForSelector('h1', { timeout: 15000 });
    const html = dedupeHeadTags(await page.content());

    if (path === '/') {
      writeFileSync(join(dist, 'index.html'), html, 'utf8');
      console.log('prerendered / → dist/index.html');
    } else {
      const outDir = join(dist, path.replace(/^\//, ''));
      mkdirSync(outDir, { recursive: true });
      writeFileSync(join(outDir, 'index.html'), html, 'utf8');
      console.log(`prerendered ${path} → ${outDir}/index.html`);
    }
  }

  await browser.close();
  server.close();

  const appPath = join(dist, 'app.html');
  writeFileSync(appPath, injectRobotsNoindex(readFileSync(appPath, 'utf8')), 'utf8');
  console.log('added noindex robots tag → dist/app.html');

  const copyModule = join(root, 'client/src/utils/landingMarketingCopy.js');
  const {
    DIRTY_SANTA_SEO,
    HOME_BODY_LINKS,
    RULES_SEO,
    SEO_DEFAULT_DESCRIPTION,
    VIRTUAL_WE_SEO,
  } = await import(/* @vite-ignore */ pathToFileURL(copyModule).href);

  verifyPrerenderArtifacts(dist, MARKETING_ROUTES, {
    requireNoindex: true,
    homeLinks: HOME_BODY_LINKS,
    descriptions: {
      '/': SEO_DEFAULT_DESCRIPTION,
      '/dirty-santa-online': DIRTY_SANTA_SEO.description,
      '/virtual-white-elephant': VIRTUAL_WE_SEO.description,
      '/how-to-play': RULES_SEO.howToPlayDescription,
      '/rules': RULES_SEO.rulesDescription,
    },
  });
  console.log('Prerender complete');
}

await main();
