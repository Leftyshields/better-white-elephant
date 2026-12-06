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
  const helmet = matches.filter((match) => /data-rh\s*=/.test(match[0]));
  const keep = helmet.length > 0 ? helmet[helmet.length - 1] : matches[matches.length - 1];
  let result = html;
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const match = matches[i];
    if (match.index === keep.index) continue;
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
    ['property', 'og:url'],
    ['property', 'og:image'],
    ['property', 'og:image:width'],
    ['property', 'og:image:height'],
    ['property', 'og:image:alt'],
    ['property', 'og:type'],
    ['property', 'og:site_name'],
    ['name', 'twitter:card'],
    ['name', 'twitter:image'],
    ['name', 'twitter:title'],
    ['name', 'twitter:description'],
  ];
  for (const [attr, value] of metas) {
    out = keepLastMatches(out, metaSelectorRe(attr, value));
  }
  return out;
}

export function countH1(html) {
  return (html.match(/<h1\b[^>]*>/gi) || []).length;
}

export function assertSingleH1(html, label) {
  const count = countH1(html);
  if (count !== 1) {
    throw new Error(`${label} must have exactly one <h1> (found ${count})`);
  }
}

export function metaDescriptionContent(html) {
  const tag = html.match(/<meta\b[^>]*\bname\s*=\s*["']description["'][^>]*>/i);
  if (!tag) return null;
  const content =
    tag[0].match(/\bcontent\s*=\s*"([^"]*)"/i) || tag[0].match(/\bcontent\s*=\s*'([^']*)'/i);
  return content ? content[1] : null;
}

export function hasRobotsNoindex(html) {
  const tag = html.match(/<meta\b[^>]*\bname\s*=\s*["']robots["'][^>]*>/i);
  if (!tag) return false;
  return /\bnoindex\b/i.test(tag[0]);
}

export function injectRobotsNoindex(html) {
  if (hasRobotsNoindex(html)) return html;
  const tag = '<meta name="robots" content="noindex, nofollow" />';
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (open) => `${open}\n    ${tag}`);
  }
  return `${tag}\n${html}`;
}

export function assertAppShellNoindex(html) {
  assertAppShell(html);
  if (!hasRobotsNoindex(html)) {
    throw new Error('app.html must include a robots noindex meta tag for /party/* and /profile');
  }
}

export function assertDescriptionEquals(html, expected, label) {
  assertSingleTitleAndDescription(html, label);
  const actual = metaDescriptionContent(html);
  if (actual !== expected) {
    throw new Error(`${label} description must be its own copy (expected the page description, got ${JSON.stringify(actual)})`);
  }
}

export function countMetaByAttr(html, attr, value) {
  const re = metaSelectorRe(attr, value);
  return (html.match(re) || []).length;
}

export function canonicalHref(html) {
  const tag = html.match(/<link\b[^>]*\brel\s*=\s*["']canonical["'][^>]*>/i);
  if (!tag) return null;
  const href =
    tag[0].match(/\bhref\s*=\s*"([^"]*)"/i) || tag[0].match(/\bhref\s*=\s*'([^']*)'/i);
  return href ? href[1] : null;
}

export function assertSingleOgUrlMatchesCanonical(html, label) {
  const ogUrlCount = countMetaByAttr(html, 'property', 'og:url');
  if (ogUrlCount !== 1) {
    throw new Error(`${label} must have exactly one og:url (found ${ogUrlCount})`);
  }
  const canonical = canonicalHref(html);
  const ogTag = html.match(/<meta\b[^>]*\bproperty\s*=\s*["']og:url["'][^>]*>/i);
  const ogMatch =
    ogTag?.[0].match(/\bcontent\s*=\s*"([^"]*)"/i) ||
    ogTag?.[0].match(/\bcontent\s*=\s*'([^']*)'/i);
  const ogUrl = ogMatch ? ogMatch[1] : null;
  if (!canonical || !ogUrl || canonical !== ogUrl) {
    throw new Error(
      `${label} og:url must equal canonical (canonical ${JSON.stringify(canonical)}, og:url ${JSON.stringify(ogUrl)})`,
    );
  }
}

export function assertNoDuplicateSocialMetas(html, label) {
  const checks = [
    ['property', 'og:image'],
    ['property', 'og:type'],
    ['property', 'og:site_name'],
    ['name', 'twitter:card'],
    ['name', 'twitter:image'],
  ];
  for (const [attr, value] of checks) {
    const count = countMetaByAttr(html, attr, value);
    if (count !== 1) {
      throw new Error(`${label} must have exactly one ${attr}=${value} (found ${count})`);
    }
  }
}

/** Inner text of a matched ld+json script element (no regex tag stripping). */
export function ldJsonScriptInnerText(scriptTag) {
  const openEnd = scriptTag.indexOf('>');
  if (openEnd === -1) return '';
  const closeStart = scriptTag.lastIndexOf('</script>');
  if (closeStart <= openEnd) return '';
  return scriptTag.slice(openEnd + 1, closeStart);
}

export function assertJsonLdTypes(html, types, label) {
  const scripts = html.match(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  const found = new Set();
  for (const script of scripts) {
    const body = ldJsonScriptInnerText(script);
    try {
      const parsed = JSON.parse(body);
      const nodes = parsed['@graph'] ? parsed['@graph'] : [parsed];
      for (const node of nodes) {
        if (node['@type']) found.add(node['@type']);
      }
    } catch {
      /* skip malformed */
    }
  }
  for (const type of types) {
    if (!found.has(type)) {
      throw new Error(`${label} prerender must include JSON-LD @type ${type} (found ${[...found].join(', ')})`);
    }
  }
}

export function assertHomeBodyLinks(html, links) {
  for (const { path, text } of links) {
    const escapedPath = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const hrefRe = new RegExp(`<a\\b[^>]*\\bhref=["']${escapedPath}["'][^>]*>`, 'i');
    if (!hrefRe.test(html)) {
      throw new Error(`home prerender must include a real <a href="${path}">`);
    }
    if (!html.includes(text)) {
      throw new Error(`home prerender must include the body link text: ${text}`);
    }
  }
}

export function verifyPrerenderArtifacts(distDir, routes, options = {}) {
  const appPath = join(distDir, 'app.html');
  if (!existsSync(appPath)) {
    throw new Error('client/dist/app.html missing — save the Vite shell before prerendering');
  }
  const appHtml = readFileSync(appPath, 'utf8');
  if (options.requireNoindex) {
    assertAppShellNoindex(appHtml);
  } else {
    assertAppShell(appHtml);
  }
  for (const route of routes) {
    const filePath = prerenderedHtmlPath(distDir, route.path);
    if (!existsSync(filePath)) {
      throw new Error(`missing prerender output: ${filePath}`);
    }
    const html = readFileSync(filePath, 'utf8');
    if (options.descriptions && options.descriptions[route.path]) {
      assertDescriptionEquals(html, options.descriptions[route.path], route.path);
    } else {
      assertSingleTitleAndDescription(html, route.path);
    }
    assertSingleH1(html, route.path);
    if (hasRobotsNoindex(html)) {
      throw new Error(`${route.path} must not be noindexed`);
    }
    assertSingleOgUrlMatchesCanonical(html, route.path);
    assertNoDuplicateSocialMetas(html, route.path);
    if (route.path === '/virtual-white-elephant') {
      assertJsonLdTypes(html, ['FAQPage', 'WebApplication', 'HowTo'], route.path);
    }
    if (route.path === '/how-to-play') {
      assertJsonLdTypes(html, ['FAQPage', 'HowTo'], route.path);
    }
  }
  if (options.homeLinks) {
    assertHomeBodyLinks(readFileSync(prerenderedHtmlPath(distDir, '/'), 'utf8'), options.homeLinks);
  }
}
