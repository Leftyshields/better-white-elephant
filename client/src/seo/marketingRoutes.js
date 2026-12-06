/**
 * Single registry for public marketing URLs.
 * Drives sitemap generation, prerender list, and route↔SEO sync tests.
 *
 * Keyword → URL map (v1):
 * - virtual white elephant / remote teams → /virtual-white-elephant (+ home)
 * - online white elephant → / + /virtual-white-elephant
 * - dirty santa online → /dirty-santa-online
 * - how to play white elephant virtually → /how-to-play
 * - white elephant rules → /rules
 */

export const SITE_ORIGIN = 'https://stealorreveal.com';

/** @typedef {{ path: string, changefreq: string, priority: number, lastmod?: string }} MarketingRoute */

/** @type {MarketingRoute[]} */
export const MARKETING_ROUTES = [
  { path: '/', changefreq: 'weekly', priority: 1.0, lastmod: '2026-12-06' },
  { path: '/virtual-white-elephant', changefreq: 'monthly', priority: 0.9, lastmod: '2026-12-06' },
  { path: '/dirty-santa-online', changefreq: 'monthly', priority: 0.9 },
  { path: '/how-to-play', changefreq: 'monthly', priority: 0.8, lastmod: '2026-12-06' },
  { path: '/rules', changefreq: 'monthly', priority: 0.8, lastmod: '2026-12-06' },
  { path: '/contact', changefreq: 'monthly', priority: 0.6 },
  { path: '/privacy', changefreq: 'yearly', priority: 0.5 },
  { path: '/terms', changefreq: 'yearly', priority: 0.5 },
];

export function absoluteUrl(path) {
  if (!path || path === '/') return `${SITE_ORIGIN}/`;
  return `${SITE_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}
