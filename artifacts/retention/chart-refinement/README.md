# Retention chart reference refinement — 2026-12-09

Implemented in `aa1c69c` on `feat/retention-decay-curve`, following the user's supplied line-chart reference: light canvas, solid blue/orange lines, outlined points, simple axes and horizontal grid lines.

The previous renderer used steps, carried recorded values toward now and reserved empty days before observations. Blue now uses bounded monotone cubic connectors through actual recorded aggregate readings, including topic/system changes and tests. It stops at the last record. Orange retains dense analytic memory samples. Equal-time resets remain exact; nulls split paths; zero values remain visible. A single estimate stays a point with its tracking-start explanation. Opening readings retain original timestamps in the table, including empty visible periods. No historical observations are invented. The memory model, grades and schedule are unchanged.

The chart also includes responsive ticks/markers, current-value badges, keyboard selection, a separate visible focus ring, live details and a scrollable table.

## Executed verification

| Check | Result | Evidence |
|---|---|---|
| Frontend geometry/domain tests | 15/15 pass | [JSON](web-unit.json), [log](web-unit.txt) |
| Chrome | 22/22 defined cases pass | [Results](chromium.json), [log](chromium.txt) |
| Firefox | 20/20 defined cases pass | [Results](firefox.json), [log](firefox.txt) |
| Playwright WebKit | 20/20 defined cases pass | [Results](webkit.json), [log](webkit.txt) |
| Automated accessibility | Zero scanned violations, eight-page scan and populated chart | [Pages](accessibility.json), [chart](chart-accessibility.json) |
| Web build / lint | Pass; existing 51 warnings, zero errors | [Build](web-build.txt), [lint](web-lint.txt) |
| API TypeScript | Pass | [Log](api-typecheck.txt) |
| Node 20/nginx frontend image | Pass | [Log](docker-build.txt) |
| Local frontend update | Served production package verified; API/database IDs unchanged; health/liveness pass | [Verification](local-deployment.json) |

**77 passing defined case/environment executions** (15 frontend tests + 62 browser checks), zero final failures/skips. Chrome's raw lifecycle measurement row is excluded. Earlier API coverage and 164 passing API tests remain historical results; the unchanged API suite, paid providers and external acceptance were not repeated.

CHART-01 uses an isolated presentation response matching the user's sparse screenshot: recorded 35%, 13%, 0%, 38%, with only a current 6% estimate. It checks bounded curves, original timestamps, no invented orange history, zero markers, focus and accessibility. CHART-02 checks null gaps, current zero, estimate-only and opening-only history. CHART-03 checks mobile controls and overflow. MEM-01–03 independently exercise real API/database integration, seven-day decay, completed-quiz reset/events and visible-only refresh using a local AI HTTP fixture.

Inspected screenshots: [desktop reference](chromium-reference-chart-desktop.png), [mobile reference](chromium-reference-chart-mobile.png), [actual-model desktop](chromium-decay-desktop.png), [actual-model mobile](chromium-decay-mobile.png), [quiz reset](chromium-after-review.png). Tests use synthetic accounts and temporary databases/files without changing running-user study data. WebKit and automated scans do not establish physical device or manual screen-reader acceptance.

## Verification corrections and deployment

Type checking caught an incorrect third `Array.from` callback argument and an API test importing outside its TypeScript root. The callback was corrected; frontend tests now have a web Vitest configuration with the same pinned existing version. Both type checks/builds pass without suppressions. The first production probe assumed host/Docker chunk names matched, although their API build URLs differ. The final probe resolves the deployed entry's own Analytics chunk and compares it byte-for-byte with the packaged production file.

Frontend verified at [local analytics](http://localhost/analytics), port 80. Only web was recreated; API/database IDs were checked before/after and health confirms a connected database. Rollback image: `mindecho-web:before-reference-chart`. No remote Git or registry push occurred. Original external/manual release gates remain open.

Reproduction (fresh directory; cached Playwright/axe tooling and loopback access required):

```sh
npm run test --workspace=@lector/web
npm run build:web
npm run lint
mkdir -p /tmp/chart-qa
QA_EXTRA_CHECKS=true QA_RETENTION_CHECKS=true QA_CHART_CHECKS=true QA_BROWSER_OUTPUT=/tmp/chart-qa/chromium.json node --import tsx scripts/qa/browser-smoke.mjs
QA_BROWSER=firefox QA_RETENTION_CHECKS=true QA_CHART_CHECKS=true QA_BROWSER_OUTPUT=/tmp/chart-qa/firefox.json node --import tsx scripts/qa/browser-smoke.mjs
QA_BROWSER=webkit QA_RETENTION_CHECKS=true QA_CHART_CHECKS=true QA_BROWSER_OUTPUT=/tmp/chart-qa/webkit.json node --import tsx scripts/qa/browser-smoke.mjs
```

Run engines sequentially when reproducing to avoid sharing Vite's optimizer cache during startup.
