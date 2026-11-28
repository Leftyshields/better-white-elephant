# Closure — EPH-20261128-BFC7 (SEO/AEO)

## Shipped (code, uncommitted until you commit)
- `client/src/seo/marketingRoutes.js`, `jsonLd.js`, `howToFaq.js`
- Extended `SEO.jsx` (JSON-LD / `@graph`)
- Differentiated `RulesContent` howto vs rules; updated HowTo/Rules pages
- Cornerstone pages: `/virtual-white-elephant`, `/dirty-santa-online`
- Footer Resource links; App routes
- `scripts/generate-sitemap.mjs`, `scripts/prerender-marketing.mjs`
- `client` build: sitemap → vite → prerender; `build:app` Vite-only
- CI + Firebase deploy: Playwright Chromium install
- README build/GSC notes
- Unit tests for SEO + marketingRoutes

## Deferred
- Full blog/CMS parity with whiteelephantonline.com
- Human production View Source / GSC submission
- Root `npm test` / `genesis:run` package.json aliases
- Git commit + PR (not auto-opened; confirm when ready)

## Ship commands
```bash
cd client
npx playwright install chromium   # once
npm run build
cd ..
firebase deploy --only hosting
```
Then submit `https://stealorreveal.com/sitemap.xml` in Search Console.

## Keyword → URL map (v1)
| Cluster | URL |
|---------|-----|
| Virtual WE / remote teams | `/virtual-white-elephant`, `/` |
| Online white elephant | `/`, `/virtual-white-elephant` |
| Dirty Santa online | `/dirty-santa-online` |
| How to play virtually | `/how-to-play` |
| Rules | `/rules` |
