# Restore earlier graph history — 2026-12-09

Source commit `6e478fb` on `feat/retention-decay-curve`. Fixes QA-039: the previous chart drew only modeled revision checkpoints and based its time domain on those points plus estimates/forecast. Accounts with older saved snapshots but recently activated tracking therefore appeared to have no history, despite the API/table retaining it.

Saved historical readings now appear as outlined blue points at their original timestamps and values. They participate in the continuous time domain, so the earliest available reading within the selected period is visible alongside current estimates and the seven-day forecast. Filled blue revision points still use the post-revision aggregate and meet orange exactly. A saved snapshot at the same timestamp as a modeled revision is represented by the revision dot; the raw last-test average remains in the table. Blue remains points only. Orange is drawn only where model samples exist, without retroactively inventing estimates.

The legend distinguishes Recorded history from Retention at revision. Earlier values, including zero, are accessible by keyboard with a live description. The top label uses Last recorded when no modeled revisions exist. Period boundaries still exclude out-of-range readings; the original opening timestamp remains available in the table. Dark/Light preference and immediate revision refresh are unchanged. The Now marker includes its date; narrow forecast bands omit the extra Forecast title to avoid label collisions while retaining shading and explanation.

## Verification

| Check | Result | Evidence |
|---|---|---|
| Frontend tests | 23/23 pass | [JSON](web-unit.json), [log](web-unit.txt) |
| Chrome | 24/24 defined cases pass | [JSON](chromium.json), [log](chromium.txt) |
| Firefox | 22/22 defined cases pass | [JSON](firefox.json), [log](firefox.txt) |
| Playwright WebKit | 22/22 defined cases pass | [JSON](webkit.json), [log](webkit.txt) |
| Automated accessibility | Zero scanned violations, eight pages and both chart themes | [Pages](accessibility.json), [dark](chart-dark-accessibility.json), [light](chart-light-accessibility.json) |
| Web build/lint | Pass; 51 existing warnings, zero errors | [Build](web-build.txt), [lint](web-lint.txt) |
| Node 20/nginx frontend package | Pass | [Log](web-docker-build.txt) |
| Local running frontend | Four actual historical readings restored; original dates/values match API; API/database IDs unchanged | [Verification](local-deployment.json) |

**91 passing focused case/environment executions**: 23 frontend + 68 browser. Chrome's raw listener measurement and operational probes are excluded. Zero final failures/skips. No API source changed, so the prior 167-test API regression/coverage was not rerun or recounted here.

CHART-05 reproduces the supplied sparse-history shape: saved readings 35%, 13%, 0%, 38%, no modeled revision points, and only a current 6% estimate plus forecast. It verifies all four old readings, original dates, the first point at the left edge, zero-point keyboard details, no fabricated historical orange line, mobile overflow, period clipping and history-only rendering without a model. CHART-01 also checks historical/revision timestamp deduplication. Existing MEM cases still verify real quiz reset equality, immediate cross-tab refresh and hidden-tab pause.

Inspected [desktop history](chromium-history-desktop.png) and [mobile history](chromium-history-mobile.png), plus the deployed chart. Retained browser screenshots use synthetic fixtures, temporary databases/files and a local AI fixture. No paid provider call was made. WebKit and automated scans do not replace physical device or manual screen-reader acceptance; prior external release gates remain open.

## Local update and reproduction

[Analytics](http://localhost/analytics), port 80. Only web was recreated; API and MongoDB IDs remain unchanged. Rollback image: `mindecho-web:before-history-timeline`. The deployed production asset matches its package. An initial health request immediately after recreation hit a connection reset; the readiness probe then passed. A temporary demo-session browser check compared the four plotted historical readings against the actual API, checked mobile overflow, blocked study/settings writes and external requests, and revoked its own refresh token. Its screenshot stays outside Git; verification metadata contains no tokens/study content. No remote push or registry publication occurred.

Use a fresh evidence directory, cached browser tools and loopback access:

```sh
npm run test --workspace=@lector/web
npm run build:web
npm run lint --workspace=@lector/web
mkdir -p /tmp/history-chart-qa
QA_EXTRA_CHECKS=true QA_RETENTION_CHECKS=true QA_CHART_CHECKS=true QA_BROWSER_OUTPUT=/tmp/history-chart-qa/chromium.json node --import tsx scripts/qa/browser-smoke.mjs
QA_BROWSER=firefox QA_RETENTION_CHECKS=true QA_CHART_CHECKS=true QA_BROWSER_OUTPUT=/tmp/history-chart-qa/firefox.json node --import tsx scripts/qa/browser-smoke.mjs
QA_BROWSER=webkit QA_RETENTION_CHECKS=true QA_CHART_CHECKS=true QA_BROWSER_OUTPUT=/tmp/history-chart-qa/webkit.json node --import tsx scripts/qa/browser-smoke.mjs
```
