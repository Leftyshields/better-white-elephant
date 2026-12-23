import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHtml } from '../utils/domQuery.js';

test('parseHtml reads og/title meta and css selectors with domutils 4.x stack', () => {
  const html = `
    <html>
      <head>
        <meta property="og:title" content="Gift Title" />
        <meta property="og:image" content="https://example.com/img.jpg" />
        <title>Page Title</title>
      </head>
      <body>
        <div id="productTitle">Amazon Title</div>
        <span class="a-price"><span class="a-offscreen">$19.99</span></span>
      </body>
    </html>`;

  const $ = parseHtml(html);

  assert.equal($.attr($.one('meta[property="og:title"]'), 'content'), 'Gift Title');
  assert.equal($.text($.one('#productTitle')), 'Amazon Title');
  assert.equal($.text($.one('.a-price .a-offscreen')), '$19.99');
});