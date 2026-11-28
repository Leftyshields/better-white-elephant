# Instantiated App Feedback

Feedback from StealOrReveal / better-white-elephant Genesis runs for upstream Project Genesis and local workflow hardening.

## How to add entries
Append a dated section with issue id, friction, and proposed upstream or local fix. Open an app PR when committing; open a Genesis upstream PR when templates should change.

---

## 2026-11-28 — EPH-20261128-BFC7 (SEO/AEO autonomous)

### Friction
- Root `package.json` has no `genesis:run` or `test` scripts; `npm run genesis:run` and default genesis `npm test` fail.
- Playwright-backed prerender needs explicit CI `playwright install --with-deps chromium`.
- `react-helmet-async` dedupes multiple `application/ld+json` tags unless combined into `@graph`.

### Proposed local fixes
- Add root scripts: `"genesis:run": "node scripts/genesis-run.js"`, `"test": "npm run test --workspace=client"` (or documented equivalent).
- Keep CI Chromium install whenever client `build` includes prerender.

### Proposed Genesis upstream
- Document Helmet JSON-LD `@graph` pitfall in SEO/static-site guidance if any.
- Note that instantiated apps must wire npm aliases for genesis-run and test.

### Status
Feedback recorded; commit/PR deferred to product owner confirmation.
