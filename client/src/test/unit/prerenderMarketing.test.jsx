import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  assertAppShell,
  assertSingleTitleAndDescription,
  countHeadTags,
  dedupeHeadTags,
} from '../../../../scripts/prerender-html.mjs';

const firebaseJson = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../../firebase.json'), 'utf8'),
);

const SHELL = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>StealOrReveal: Virtual White Elephant for Remote Teams</title>
    <meta name="description" content="Home description." />
    <meta property="og:title" content="StealOrReveal: Virtual White Elephant for Remote Teams" />
    <meta property="og:description" content="Home description." />
    <meta name="twitter:title" content="StealOrReveal: Virtual White Elephant for Remote Teams" />
    <meta name="twitter:description" content="Home description." />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/assets/index.js"></script>
  </body>
</html>`;

const PRERENDERED_DUPES = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <title>StealOrReveal: Virtual White Elephant for Remote Teams</title>
    <meta name="description" content="Home description.">
    <meta property="og:title" content="StealOrReveal: Virtual White Elephant for Remote Teams">
    <meta property="og:description" content="Home description.">
    <meta name="twitter:title" content="StealOrReveal: Virtual White Elephant for Remote Teams">
    <meta name="twitter:description" content="Home description.">
    <title data-rh="true">White Elephant Rules | StealOrReveal</title>
    <meta name="description" content="Rules description." data-rh="true">
    <meta property="og:title" content="White Elephant Rules" data-rh="true">
    <meta property="og:description" content="Rules description." data-rh="true">
    <meta name="twitter:title" content="White Elephant Rules" data-rh="true">
    <meta name="twitter:description" content="Rules description." data-rh="true">
  </head>
  <body>
    <div id="root"><h1>White Elephant Rules</h1></div>
  </body>
</html>`;

describe('prerender marketing artifacts', () => {
  it('rewrites only /profile and /party/:id to /app.html so unknown paths can 404', () => {
    expect(firebaseJson.hosting.rewrites).toEqual([
      { source: '/profile', destination: '/app.html' },
      { regex: '^/party/[^/]+$', destination: '/app.html' },
    ]);
    expect((firebaseJson.hosting.rewrites ?? []).some((rule) => rule.source === '**')).toBe(false);
  });

  it('treats the untouched Vite shell as a valid app.html (empty #root, no H1)', () => {
    expect(() => assertAppShell(SHELL)).not.toThrow();
  });

  it('rejects a shell that was overwritten with the home prerender', () => {
    const homeFlash = SHELL.replace(
      '<div id="root"></div>',
      '<div id="root"><h1>The virtual White Elephant for remote teams</h1></div>',
    );
    expect(() => assertAppShell(homeFlash)).toThrow(/empty #root|H1/i);
  });

  it('fails when a prerendered page still has the shell description ahead of Helmet', () => {
    expect(countHeadTags(PRERENDERED_DUPES)).toEqual({ titles: 2, descriptions: 2 });
    expect(() => assertSingleTitleAndDescription(PRERENDERED_DUPES, '/rules')).toThrow(
      /exactly one/,
    );
  });

  it('dedupes shell title and description tags, keeping the Helmet (last) values', () => {
    const out = dedupeHeadTags(PRERENDERED_DUPES);
    expect(countHeadTags(out)).toEqual({ titles: 1, descriptions: 1 });
    expect(() => assertSingleTitleAndDescription(out, '/rules')).not.toThrow();
    expect(out).toContain('White Elephant Rules | StealOrReveal');
    expect(out).toContain('Rules description.');
    expect(out).not.toContain('StealOrReveal: Virtual White Elephant for Remote Teams');
    expect(out).not.toContain('Home description.');
    expect(out).toContain('property="og:title" content="White Elephant Rules"');
    expect(out).toContain('name="twitter:description" content="Rules description."');
  });

  it('dedupes description when name comes after content', () => {
    const html = `<head>
      <title>Shell</title>
      <meta content="Home description." name="description" />
      <title data-rh="true">Rules</title>
      <meta content="Rules description." name="description" data-rh="true" />
    </head>`;
    const out = dedupeHeadTags(html);
    expect(countHeadTags(out)).toEqual({ titles: 1, descriptions: 1 });
    expect(out).toContain('Rules description.');
    expect(out).not.toContain('Home description.');
  });
});
