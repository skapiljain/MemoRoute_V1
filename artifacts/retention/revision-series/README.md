# Orange estimate line and blue revision points — 2026-12-09

Branch `feat/retention-decay-curve`. API commit `1b8ed8e`; web commit `fd771bc`. This follow-up supersedes the previous chart's blue connectors and light-only presentation.

## Behavior

- Orange is the continuous modeled retention curve. A shaded, labelled future section forecasts the next seven days without further revision, including when history contains just one estimate. The server computes 169 hourly samples using the existing topic anchors; it never invents earlier observations or writes future scores into saved history.
- Blue contains only completed-revision checkpoints, with no connecting path. Each checkpoint uses the same selected aggregate and exact timestamp as the orange post-review value. Completion snapshots now use the original immutable review timestamp as well.
- For multiple topics these are averages across the selected tested topics. For example, revising one topic back to 80% while another has faded to 40% produces a blue/orange checkpoint of 60%. The original last-test average of 80% remains unchanged in the data table. Revising one topic does not reset the others.
- Earlier raw snapshots remain in View graph data, labelled Last-test average. Legacy snapshots before model tracking do not become invented model checkpoints. A short hint explains where older test results are retained.
- The default dark canvas uses the site's panel/border tokens. Dark and Light controls retain the light design, persist the selection locally and expose pressed state/keyboard focus.
- A successful completed revision invalidates visible Analytics views immediately, including another same-origin tab. Partial answers do not broadcast. The signal contains only a nonce, and recipients check their current account. Hidden views defer requests until visible; the usual five-minute/focus refresh remains. Notification happens before optional follow-up note reads so a slow read cannot delay other views.

The memory formula, stored grades and review-date policy are unchanged. Forecasts remain heuristic model estimates and assume no additional completed revisions.

## Executed results

| Check | Final result | Evidence |
|---|---|---|
| Complete API regression | 167/167 pass, zero skipped | [JSON](api-final.json), [log](api-final.txt) |
| Frontend unit tests | 23/23 pass, including eight invalidation cases | [JSON](web-unit.json), [log](web-unit.txt) |
| Chrome | 23/23 defined cases pass | [JSON](chromium.json), [log](chromium.txt) |
| Firefox | 21/21 defined cases pass | [JSON](firefox.json), [log](firefox.txt) |
| Playwright WebKit | 21/21 defined cases pass | [JSON](webkit.json), [log](webkit.txt) |
| Accessibility scans | Zero scanned violations, eight pages and both chart themes | [Pages](accessibility.json), [Dark](chart-dark-accessibility.json), [Light](chart-light-accessibility.json) |
| Both builds and lint | Pass; existing 51 warnings, zero errors | [Build](build.txt), [lint](lint.txt) |
| Node 20 API/nginx web packages | Both build successfully | [API](api-docker-build.txt), [web](web-docker-build.txt) |
| OpenAPI | YAML parses; new schema references resolve | [Check](spec.json) |
| Local deployment | Served production package, API contract and both themes verified; database container/volume retained | [Check](local-deployment.json) |

**255 passing defined case/environment executions**: 167 API + 23 frontend + 65 browser. Chrome's raw lifecycle measurement row and operational deployment probes are excluded. This run did not recompute API coverage; older percentages remain historical snapshots.

API cases verify exact completion-time equality, selected multi-topic average semantics, ownership/subject isolation, zero and untested values, unchanged raw history/schedule, a monotone seven-day forecast and no forecast-induced database changes. MEM-02 completes a real three-question fixture quiz while a second Analytics page is open, checks no invalidation for partial answers, observes the actual storage-triggered HTTP refresh and updated blue point, and verifies hidden recipients defer reads. Headless document visibility is controlled to model two visible windows; this is not physical multi-window/device acceptance.

CHART-01–04 check blue-point-only rendering, orange history/forecast continuity, honest null gaps/single-reading history, keyboard focus, mobile overflow and Dark/Light persistence. Their data is a presentation fixture; the MEM cases independently exercise the actual API and temporary database. Inspected screenshots: [dark desktop](chromium-revision-dark-desktop.png), [dark mobile](chromium-revision-dark-mobile.png), [light desktop](chromium-revision-light-desktop.png), [actual quiz reset](chromium-after-review.png), [actual decay](chromium-decay-desktop.png).

All integration tests use temporary databases/files, synthetic accounts and a local AI HTTP fixture. No paid provider call was made. WebKit and automated accessibility do not replace real Safari/device or manual screen-reader checks; earlier external release gates remain.

## Retained failures and corrections

The pre-fix timestamp assertions failed by 7 ms and 69 ms because snapshots used a later wall-clock time: [JSON](api-timestamps-before.json), [log](api-timestamps-before.txt). Both now assert the original completion timestamp. The first Chrome run could not find capitalized Light because the control relied on CSS capitalization; explicit Dark/Light labels fix the accessible text. Its failure left the harness at desktop width, causing a subsequent mobile logout-control failure. The chart helper now restores its viewport in `finally`. [Initial Chrome results](chromium-first.json), [log](chromium-first.txt). The complete final three-engine matrix passes without disabling assertions. A final explanatory wording change was also compiled in the production image and checked in the deployed browser.

## Local running app

[Analytics](http://localhost/analytics), port 80. Both API and web were updated. Beforehand, rollback images were retained as `mindecho-api:before-revision-series` and `mindecho-web:before-revision-series`, and a database archive was saved under `/private/tmp/memoroute-revision.ZMfxE5/`. The backup is outside Git. MongoDB was not recreated. The production browser probe used a temporary demo session, blocked study/settings writes and external requests, and revoked its own refresh token afterward. Its screenshot stays outside Git; retained verification metadata contains no tokens or study content. No remote Git or registry push occurred.

Reproduce with fresh evidence directories and the existing cached browser tooling:

```sh
npm test
npm run test --workspace=@lector/web
npm run build
npm run lint
mkdir -p /tmp/revision-chart-qa
QA_EXTRA_CHECKS=true QA_RETENTION_CHECKS=true QA_CHART_CHECKS=true QA_BROWSER_OUTPUT=/tmp/revision-chart-qa/chromium.json node --import tsx scripts/qa/browser-smoke.mjs
QA_BROWSER=firefox QA_RETENTION_CHECKS=true QA_CHART_CHECKS=true QA_BROWSER_OUTPUT=/tmp/revision-chart-qa/firefox.json node --import tsx scripts/qa/browser-smoke.mjs
QA_BROWSER=webkit QA_RETENTION_CHECKS=true QA_CHART_CHECKS=true QA_BROWSER_OUTPUT=/tmp/revision-chart-qa/webkit.json node --import tsx scripts/qa/browser-smoke.mjs
```

Socket access is required. Prefer sequential engine runs when reproducing to avoid Vite optimizer-cache contention.
