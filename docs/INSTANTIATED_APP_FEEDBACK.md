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

## 2026-12-18 — EPH-20261217-8K4Q (active join code)

### Friction
- A finished run left `run_config.json` in place. The next issue had to delete it before `init`, or `expectedNextStep` was empty.
- `npm run genesis:run` is still missing. `node scripts/genesis-run.js` is the working entry.
- `test_results.json` appends attempts from older issues, so a later failed root `npm test` rewrites `final_passed` for the file as a whole.
- The working directory stayed in `server/` after that package's tests, and a later genesis command resolved `scripts/` from the wrong root.

### Proposed local fixes
- Reset `test_results.json` when `run_id` changes.
- Add the root aliases already proposed on 2026-11-28, when you want that harness change. Not part of this hotfix.

### Proposed Genesis upstream
- `genesis-run.js test` should key results by `run_id` instead of appending forever.
- Document that `init` on a completed nine-step config must start clean when the capture issue id differs.

### Status
Feedback recorded. Commit, PR, and Cloud Run deploy are waiting for product owner confirmation. The game-server workflow deploys `main` only.

## 2026-12-19 — EPH-20261219-H7C2 (GameRoom host join code)

### Friction
- Root `package.json` still has no `test` or `genesis:run` script, so `node scripts/genesis-run.js test` fails immediately.
- Client Vitest collects Playwright `src/test/e2e/tests/*.spec.js` files, which fail as suites with 0 tests.
- A GameRoom child that calls `doc(db, …)` crashes host room tests because the global Firebase mock sets `db: {}`.
- Full client `npm test` under load average ~77 timed out untouched files; the same copy tests failed on a clean tree.

### Proposed local fixes
- Add the root aliases already proposed on 2026-11-28, when you want that harness change.
- Exclude `src/test/e2e/**` from Vitest so unit runs do not load Playwright specs.
- Keep GameRoom Firebase readers fail-closed so a bad test `db` hides the control instead of crashing the room.

### Proposed Genesis upstream
- Instantiated apps should declare the real test command when root `npm test` is absent.
- QA should record machine load when a full suite fails in untouched files.

### Status
Feedback recorded. Hosting deploy is waiting for product owner confirmation. Local host lobby share and GameRoom HUD code were confirmed.
