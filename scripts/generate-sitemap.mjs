#!/usr/bin/env node
/**
 * Writes client/public/sitemap.xml from MARKETING_ROUTES (single source of truth).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const routesModule = join(root, 'client/src/seo/marketingRoutes.js');

const { MARKETING_ROUTES, absoluteUrl } = await import(pathToFileURL(routesModule).href);

const buildDate = new Date().toISOString().slice(0, 10);

const urls = MARKETING_ROUTES.map(
  (route) => `  <url>
    <loc>${absoluteUrl(route.path)}</loc>
    <lastmod>${route.lastmod ?? buildDate}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority.toFixed(1)}</priority>
  </url>`,
).join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

const outPath = join(root, 'client/public/sitemap.xml');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, xml, 'utf8');
console.log(`Wrote ${outPath} (${MARKETING_ROUTES.length} URLs)`);
