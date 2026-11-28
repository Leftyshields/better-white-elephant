#!/usr/bin/env node
/**
 * After `vite build`, prerender marketing routes into dist/<path>/index.html
 * so Firebase Hosting serves full HTML before the SPA rewrite.
 *
 * Usage: node scripts/prerender-marketing.mjs
 * Requires: client build already in client/dist, playwright browsers installed.
 */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'client/dist');
const routesModule = join(root, 'client/src/seo/marketingRoutes.js');

if (!existsSync(join(dist, 'index.html'))) {
  console.error('client/dist/index.html missing — run vite build first');
  process.exit(1);
}

const { MARKETING_ROUTES } = await import(pathToFileURL(routesModule).href);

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
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = join(dist, urlPath === '/' ? 'index.html' : urlPath);
      if (!existsSync(filePath) || urlPath.endsWith('/')) {
        // SPA fallback for client router during prerender crawl
        filePath = join(dist, 'index.html');
      } else if (!extname(filePath) && existsSync(filePath) === false) {
        filePath = join(dist, 'index.html');
      }
      if (!existsSync(filePath)) {
        filePath = join(dist, 'index.html');
      }
      try {
        const body = readFileSync(filePath);
        res.writeHead(200, { 'Content-Type': contentType(filePath) });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end('not found');
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port });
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
      return await import(id.startsWith('/') ? pathToFileURL(id).href : id);
    } catch {
      /* try next */
    }
  }
  console.error(
    'playwright not found — from client/: npm i && npx playwright install chromium',
  );
  process.exit(1);
}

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
  const html = await page.content();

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
console.log('Prerender complete');
