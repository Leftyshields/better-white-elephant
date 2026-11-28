#!/usr/bin/env node
/**
 * Pure HTML helpers for marketing prerender: dedupe shell vs Helmet tags
 * and assert the dist artifacts. Shared by the prerender script and tests.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export function prerenderedHtmlPath(distDir, path) {
  if (path === '/') return join(distDir, 'index.html');
  return join(distDir, path.replace(/^\//, ''), 'index.html');
}

export function assertAppShell(html) {
  if (!/<div id="root">\s*<\/div>/.test(html)) {
    throw new Error('app.html must keep an empty #root (the Vite shell)');
  }
  if (/<h1[\s>]/i.test(html)) {
    throw new Error('app.html must not contain a home (or any) H1');
  }
}

export function countHeadTags(html) {
  const titles = html.match(/<title\b[^>]*>[\s\S]*?<\/title>/gi) || [];
  const descriptions = html.match(/<meta\b[^>]*\bname\s*=\s*["']description["'][^>]*>/gi) || [];
  return { titles: titles.length, descriptions: descriptions.length };
}

export function assertSingleTitleAndDescription(html, label) {
  const { titles, descriptions } = countHeadTags(html);
  if (titles !== 1 || descriptions !== 1) {
    throw new Error(
      `${label} must have exactly one <title> and one meta description (found ${titles} title(s), ${descriptions} description(s))`,
    );
  }
}

function keepLastMatches(html, regex) {
  const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
  const matches = [...html.matchAll(re)];
  if (matches.length <= 1) return html;
  let result = html;
  for (let i = matches.length - 2; i >= 0; i -= 1) {
    const match = matches[i];
    result = result.slice(0, match.index) + result.slice(match.index + match[0].length);
  }
  return result;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function metaSelectorRe(attr, value) {
  return new RegExp(
    `<meta\\b[^>]*\\b${escapeRegExp(attr)}\\s*=\\s*["']${escapeRegExp(value)}["'][^>]*>`,
    'gi',
  );
}

/** Drop earlier shell copies of title/description tags; keep the last (Helmet) ones. */
export function dedupeHeadTags(html) {
  let out = keepLastMatches(html, /<title\b[^>]*>[\s\S]*?<\/title>/gi);
  const metas = [
    ['name', 'description'],
    ['property', 'og:title'],
    ['property', 'og:description'],
    ['name', 'twitter:title'],
    ['name', 'twitter:description'],
  ];
  for (const [attr, value] of metas) {
    out = keepLastMatches(out, metaSelectorRe(attr, value));
  }
  return out;
}

export function verifyPrerenderArtifacts(distDir, routes) {
  const appPath = join(distDir, 'app.html');
  if (!existsSync(appPath)) {
    throw new Error('client/dist/app.html missing — save the Vite shell before prerendering');
  }
  assertAppShell(readFileSync(appPath, 'utf8'));
  for (const route of routes) {
    const filePath = prerenderedHtmlPath(distDir, route.path);
    if (!existsSync(filePath)) {
      throw new Error(`missing prerender output: ${filePath}`);
    }
    assertSingleTitleAndDescription(readFileSync(filePath, 'utf8'), route.path);
  }
}
