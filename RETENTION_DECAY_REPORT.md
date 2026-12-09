# Retention decay feature — implementation and verification

**Latest follow-up, 2026-12-09:** `f97862c` connects earlier readings to model coverage with a solid smooth orange curve. This is a visual guide through saved values, preserving actual model samples and the existing green current marker/dotted forecast. [27 frontend + 68 browser checks and local frontend verification](artifacts/retention/continuous-history/README.md). API/data/scheduling unchanged.

**Latest visual update, 2026-12-09:** `379845d` adds a green current point/Now boundary, orange dotted forecast and removes its final dot. [68 passing browser checks and local frontend verification](artifacts/retention/current-marker/README.md). Existing history, colours, model values and table data remain unchanged.

**Latest correction, 2026-12-09:** `6e478fb` restores older saved readings as outlined blue points and includes their dates in the timeline. Filled blue revision dots still meet orange at completion. [91 passing focused checks and verified frontend update](artifacts/retention/history-timeline/README.md). This supersedes the previous omission of legacy readings from the plot; original saved values and model boundaries remain intact. API/database unchanged by this frontend update.

**Latest user follow-up, 2026-12-09:** API `1b8ed8e` and web `fd771bc` implement orange estimated history/forecast, blue revision points with matching values/timestamps, immediate updates across visible tabs and persistent Dark/Light selection. [255 passing checks and local API/web deployment verification](artifacts/retention/revision-series/README.md). This supersedes blue connectors/light-only presentation below. Raw history and schedules remain unchanged; multi-topic values average the selected tested topics.

**Latest refinement, 2026-12-09:** `aa1c69c` implements the supplied visual reference: light canvas, smooth solid blue recorded history, orange modeled retention, outlined markers and cropped leading time. Sparse estimates, null gaps, review jumps and zero values remain truthful. [77 passing focused checks and deployment evidence](artifacts/retention/chart-refinement/README.md). Frontend updated at `http://localhost/analytics`; this supersedes the original no-deployment statement below. API/database unchanged by this chart update.

Completed on `feat/retention-decay-curve`, based on `origin/main` merge `9f22538`. Root design: [RETENTION_DECAY_PLAN.md](RETENTION_DECAY_PLAN.md). No feature branch push, merge, deployment or running-user database migration was performed. The earlier audit PR #12 is merged into main and is included in this baseline.

## Implemented behavior

Retention is now a versioned estimate: `lastTestScore * 2 ** (-fractionalElapsedDays / halfLifeDays)`. Half-life uses the uncompressed base review interval, or the existing score-based fallback, minimum one day. Stronger review history can lengthen this value through the existing review policy. Values remain between 0 and 100; untested topics are null/Not rated and excluded from estimated averages. Aggregates average topics before rounding rather than averaging subject averages.

The model is inspired by half-life memory research, but the mapping from this application's weighted test score and review interval is a **product heuristic**, not an empirically fitted probability of recall. [Research paper](https://aclanthology.org/P16-1174/), [memory-model research](https://learning.mpi-sws.org/memorize/).

Recorded scores/evaluations and existing scheduling rules remain separate. Inactivity never subtracts from stored grades or changes review dates. Completed quizzes and the existing standalone assessment path establish an achieved-score anchor, including low/zero scores; partial multi-question sessions do not reset it. Duplicate finalization retains the original timestamp. Completion identity guards prevent older work from replacing a newer cached anchor.

Dashboards, subject summaries, analytics and topic/calendar displays use the new estimates. Completed calendar events and quiz results retain measured/last-test labels. Estimates refresh on entry, focus, return to visibility and every five visible minutes. Hidden tabs also suppress the pre-existing day-change polling path. Analytics keeps the current graph visible during background refresh and avoids showing results from a previous subject/range under a new selection.

## Persistence, compatibility and migration

- `RetentionMemoryEvent` stores immutable, uniquely keyed review/baseline/membership events with event-time subject/title and model state. Its unique index is initialized before writes. `Note.memoryState` caches the current anchor for side-effect-free topic reads without per-topic database requests.
- Existing startup analytics initialization performs the idempotent baseline migration. Modern completed-review timestamps are used where reliable. Legacy standalone evaluations can recover an actual score/time; otherwise the existing stored value becomes a labeled baseline at activation time. Repeated migration does not restart the age.
- Existing recorded snapshots and response fields remain intact. APIs add `retentionEstimate: {score, asOf, modelVersion}` and analytics adds `estimatedPoints`, estimated changes and activation time. OpenAPI documents these additions.
- Moves and removals update modeled membership while preserving earlier subject history and the original memory anchor. Reconciliation runs after the database mutation, before unrelated embedding/storage cleanup, and during initialization/snapshot recording. An interrupted cross-document lifecycle write may be reconciled at its later detection time; the code does not invent an earlier event time. The application still uses standalone MongoDB operations, not multi-document transactions.
- The destructive retention-decay scheduler is retired. Its exported compatibility entry point returns zero updates; notifications and usage reset remain scheduled.

The modeled historical line begins at the first memory event. Reliable earlier timestamps can lower the current estimate immediately on migration, but earlier aggregate snapshots are not fabricated into per-topic historical curves. They remain accessible as recorded history. If deploying later, validate startup/index creation and baseline counts in an authorized staging copy first. Rolling back to older worker code requires keeping its destructive decay job disabled; existing added fields/events should be retained for review and reconciliation.

## Graph

The SVG plots approximately 600 regular samples plus exact event boundaries. Dense analytic samples make decay smooth without interpolation overshoot or moving averages. Pre/post event points preserve genuine changes. Subject filtering excludes other subjects' test markers. Current estimates, event markers and the recorded-results table remain keyboard accessible.

The responsive coordinate system keeps mobile axes readable. The data table scrolls horizontally rather than compressing its columns or overflowing the page. Desktop/mobile screenshots were reviewed. Time ranges and UTC labels remain available; the graph ends at now, with no new future-retention forecast.

## Actual verification

| Area | Result | Evidence |
|---|---|---|
| Full API regression | **164/164**, 29 files, zero failed/skipped | [API JSON](artifacts/retention/api-final.json) |
| New memory cases | 15 cases, included in the 164 | Math, migration/recovery, immutable scores/dates, deduplication/concurrency, membership/deletion, ranges, other-subject markers and account isolation |
| Existing quiz regressions | Pass, with added partial/completion/retry memory assertions | frequency.test.ts results in API JSON |
| Chrome | **19/19** defined cases, plus a raw listener measurement | [Chrome JSON](artifacts/retention/chromium.json) |
| Firefox | **17/17** | [Firefox JSON](artifacts/retention/firefox.json) |
| WebKit | **17/17** | [WebKit JSON](artifacts/retention/webkit.json) |
| Automated accessibility | Zero scanned violations across eight existing pages; graph keyboard activation also passes | [Axe results](artifacts/retention/accessibility.json) |
| Native build and lint | API/web build and type checks pass; lint zero errors and 51 existing warnings | build.txt, api-typecheck-final.txt, lint.txt |
| Production packaging | Node 20 API and nginx web QA images build | docker-api-build.txt, docker-web-build.txt |
| API specification | YAML parses; all 52 documented operations have responses | [Specification check](artifacts/retention/spec.json) |
| Evidence/diff hygiene | Secret-value and whitespace review completed | [Verification](artifacts/retention/verification.json) |

Current measured API coverage: **73.17% lines (1888/2580)**, **71.50% statements**, **59.89% branches**, **79.56% functions**. This is API coverage, not frontend line coverage. [Coverage](artifacts/retention/coverage/coverage-summary.json).

Counting: 164 API + 19 Chrome + 17 Firefox + 17 WebKit = **217 passing defined case/environment executions**, zero final failures/skips. Raw measurements and repeated runs are excluded. [Case register](artifacts/retention/case-register.md).

The browser scenarios seed an isolated topic with an 80% score, seven-day half-life and a review seven days earlier. They verify 40% estimates consistently across topic, subject and analytics responses, unchanged recorded 80% and review date, subject-specific counts/change, smooth-path samples, keyboard controls and mobile overflow. Completing an actual three-question quiz resets the curve to its achieved fixture score, below 100%, with one event per completion. Browser-clock checks verify five-minute refresh and no hidden API polling even across a day boundary. Only the browser clock is accelerated; mathematical elapsed-time cases use explicit API reference times.

All browser data uses ephemeral MongoDB, temporary storage, synthetic accounts and a local AI HTTP fixture. No paid provider requests were made. Playwright WebKit is not physical Safari/iOS. Final caches contain local QA images; fixture servers/browsers/databases close in the harness's `finally`. The user's running containers/data were not replaced or migrated.

## Retained failures and limits

- The first API run exposed an exact old subject-response expectation. The test now explicitly validates the additional estimate object while retaining its original expected fields.
- The initial model test expected seven elapsed days at the beginning of an inclusive seven-calendar-day API range. Its window expectation was corrected; direct half-life cases independently verify seven/fourteen elapsed days.
- The first browser reset probe assumed a score of 66. The local HTTP fixture actually achieved 80 for that answer. The corrected probe verifies the actual stored achieved score, its matching cache/UI value, an improvement over the inactive estimate, and a value below 100. No provider result or product score was changed to satisfy the test.
- Visual QA identified an unrelated-subject event marker and cramped mobile axes/table columns. These were corrected and the browser checks rerun.
- A final label-only API adjustment explicitly names migrated events as legacy baselines; API compilation and production packaging were rechecked after that wording change.

Longer production-like performance, real devices/assistive technology and empirical calibration on real learning outcomes remain outside this local feature acceptance. Existing audit release gates still apply. No automatic claim of individualized scientific accuracy is made.

## Local commits and reproduction

- `938be04`: requested root plan.
- `a09a529`: model/events/migration, additive API fields, worker retirement and API regressions.
- `32d165c`: graph, app-wide estimate displays, refresh logic and browser regressions.
- Final evidence/checkpoint commit follows these source commits.

```sh
npm test -- --coverage
npm run build
npm run lint
QA_EXTRA_CHECKS=true QA_RETENTION_CHECKS=true QA_BROWSER_OUTPUT=/tmp/retention-chromium.json node --import tsx scripts/qa/browser-smoke.mjs
QA_BROWSER=firefox QA_RETENTION_CHECKS=true QA_BROWSER_OUTPUT=/tmp/retention-firefox.json node --import tsx scripts/qa/browser-smoke.mjs
QA_BROWSER=webkit QA_RETENTION_CHECKS=true QA_BROWSER_OUTPUT=/tmp/retention-webkit.json node --import tsx scripts/qa/browser-smoke.mjs
```

The harness uses the cached external Playwright/axe tooling documented in the audit reports and requires permission to bind loopback sockets. Use a fresh output directory when retaining new evidence. Avoid overwriting historical tracked coverage artifacts during ordinary checks. Deployment and a live-data migration require a separate request.


## Completion review — 2026-12-09

The feature source was already committed and unchanged at resumption. The remaining work was the interrupted documentation/evidence commit: a trailing blank line in a retained build log blocked the staged whitespace check. Log endings were normalized, the 164 API and 53 browser passing results were read back, and report links were checked. No tests or paid-provider requests were unnecessarily repeated. Publication, deployment and a running-data migration remain outside this completed local implementation.
