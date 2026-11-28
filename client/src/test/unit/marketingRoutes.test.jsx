import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { MARKETING_ROUTES, absoluteUrl, SITE_ORIGIN } from '../../seo/marketingRoutes.js';

const clientRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const appSource = readFileSync(join(clientRoot, 'src/App.jsx'), 'utf8');
const sitemap = readFileSync(join(clientRoot, 'public/sitemap.xml'), 'utf8');

describe('marketingRoutes registry', () => {
  it('maps absoluteUrl for home and nested paths', () => {
    expect(absoluteUrl('/')).toBe(`${SITE_ORIGIN}/`);
    expect(absoluteUrl('/rules')).toBe(`${SITE_ORIGIN}/rules`);
  });

  it('every marketing path is registered in App.jsx (except / which is Home)', () => {
    for (const route of MARKETING_ROUTES) {
      if (route.path === '/') {
        expect(appSource).toMatch(/path="\/"/);
        continue;
      }
      expect(appSource).toContain(`path="${route.path}"`);
    }
  });

  it('sitemap lists every marketing loc', () => {
    for (const route of MARKETING_ROUTES) {
      expect(sitemap).toContain(`<loc>${absoluteUrl(route.path)}</loc>`);
    }
  });
});
