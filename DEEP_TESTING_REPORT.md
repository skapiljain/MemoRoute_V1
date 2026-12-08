# Deep audit continuation

Completed 2026-12-06 on `audit/full-project-qa`, resuming checkpoint `b5ed08e`. Source fixes: `864c904` (asynchronous subject/auth state), `be76c81` (confirmed voice transcripts). All changes remain local. Existing user data and localhost containers were preserved.

## Result

Four additional root causes were reproduced, repaired and verified: **QA-031–034**. The audit now records **34 findings: 33 verified within documented scope and QA-020 awaiting real CI/registry acceptance**. The current regression matrix contains **149 API tests and 64 browser case/environment executions, all passing**, with zero final failures or skips. Builds, lint and both production Docker image builds pass. Lint retains the existing 51 warnings.

The reasonably achievable continuation is complete. **Release assessment remains: Requires target-environment acceptance.** Earlier paid-provider, storage-emulator, load and Kubernetes evidence remains in [FURTHER_TESTING_REPORT.md](FURTHER_TESTING_REPORT.md); those unchanged checks were not repeated.

## Reproductions, fixes and retests

| ID | Severity / priority | Before and root cause | Change | Verification |
|---|---|---|---|---|
| QA-031 | Medium / P2 | Hold the QA Slow subject request, select QA Fast, then release Slow. Slow topics/resources replace Fast under the Fast heading. Effects accepted responses without checking whether selection changed. | Ignore superseded responses, errors and loading updates; clear previous results when selection changes. Keep the resource selector disabled during an upload and its refresh. | DEEP-01/02 pass in Chrome, Firefox and WebKit. Corrected before-fix resource reproduction confirms the same failure. |
| QA-032 | Medium / P2 | Expired access plus refresh HTTP 503 produced SESSION_EXPIRED/401 and deleted credentials. Startup restoration also cleared sessions on any error. | Clear only definitive authentication rejection; retain credentials on service/network/malformed-response failure and propagate the failure. Startup shows a retry screen and authenticates only after a successful server response. | DEEP-03 covers 503, 429, null successful JSON and a network failure. DEEP-07 retries actual startup restoration successfully. Both pass across three engines; recovery screen has zero scanned WCAG A/AA violations. |
| QA-033 | High / P1 | Delay a successful refresh, clear local session, then release it: both credentials are restored. A response from an old login could also overwrite or clear a newer session. | Associate refresh work with its initiating refresh token; ignore obsolete responses and protect newer pending work. Clear local logout state before waiting for the logout network request. | DEEP-04 verifies logout storage remains empty; DEEP-09 verifies old success and rejection cannot change newer credentials. DEEP-08 proves genuine rejection still clears credentials. DEEP-10 proves six requests share one rotating refresh. All pass across three engines. |
| QA-034 | Medium / P2 | Record, transcribe, edit the displayed transcript and evaluate. The result contains the original recognition instead of the edited text. Client omitted the edit; service always overwrote supplied text. | Send the confirmed transcript with voice audio and use it for assessment and persistence after the existing STT validation stage. Trim the active practice screen's input before enabling submission. | Real Chrome MediaRecorder flow DEEP-05 passes, including retrying the same recording after synthetic 503. Two new API regressions verify confirmed wording reaches the LLM and database, and invalid audio still fails without an evaluation or note update. |

Before-fix evidence: [initial browser cases](artifacts/qa/deep/initial.json), [corrected voice reproduction](artifacts/qa/deep/reproductions-v2.json), [corrected resource/startup reproduction](artifacts/qa/deep/resources-restore-before.json), [failing API assertion](artifacts/qa/deep/voice-before.json). Initial method failures listed below are not product defects.

## Current verification matrix

| Check | Result | Evidence |
|---|---|---|
| Full API regression | 149/149, 28 files; zero failed/skipped | [API JSON](artifacts/qa/deep/api-final.json) |
| Chrome 158 | 24/24 defined cases, including ten deep cases | [Chrome JSON](artifacts/qa/deep/chromium-final.json) |
| Firefox 159 | 20/20 latest case results; eight portable deep cases | Earlier [19 valid passes](artifacts/qa/deep/firefox-before-probe-correction.json) plus [corrected refresh retest](artifacts/qa/deep/firefox-refresh-retest.json) |
| WebKit 27.2 | 20/20 latest case results; eight portable deep cases | Earlier [19 valid passes](artifacts/qa/deep/webkit-before-probe-correction.json) plus [corrected refresh retest](artifacts/qa/deep/webkit-refresh-retest.json) |
| MediaRecorder lifecycle | Actual browser capture with Chromium's synthetic audio device; retry reuses identical audio bytes; tracks end after stop and SPA unmount | DEEP-05/06 in Chrome |
| Automated accessibility | Eight existing pages plus the new recovery screen: zero scanned violations; recovery mobile screenshot reviewed | [Page scan](artifacts/qa/deep/accessibility.json), [recovery scan](artifacts/qa/deep/auth-recovery-accessibility.json), [screenshot](artifacts/qa/deep/auth-recovery.png) |
| Spotlight lifecycle regression | Ten mounts, 30 additions/removals, zero retained listeners | LIFE-01 and measurement row in Chrome JSON |
| Build/type checks | API and web production builds pass | [Build log](artifacts/qa/deep/build.txt) |
| Lint | Zero errors, 51 warnings; no suppressions added | [Lint log](artifacts/qa/deep/lint.txt) |
| Docker packaging | API Node 20 Alpine and nginx web QA images build; no running services replaced | [API build](artifacts/qa/deep/docker-api-build.txt), [web build](artifacts/qa/deep/docker-web-build.txt) |
| Diff/evidence hygiene | Whitespace and secret-value review completed | [Verification record](artifacts/qa/deep/verification.json) |

Measured API coverage: lines **72.29% (1811/2505)**, statements **70.47% (1941/2754)**, branches **57.61% (1040/1805)**, functions **78.57% (451/574)**. Previous checkpoint: 72.28%, 70.43%, 57.51%, 78.57%, respectively. These are API coverage measurements; frontend line coverage is not measured. [Coverage summary](artifacts/qa/deep/coverage/coverage-summary.json).

Counting: 149 API + 24 Chrome + 20 Firefox + 20 WebKit = **213** current defined case/environment executions; 213 pass, zero final failures/skips (100% within this matrix). Repeated setup cases, retests and raw measurement rows are excluded. Browser cases can include several assertions/fixtures, which are not counted as separate cases. The machine-readable [final status](artifacts/qa/deep/final-status.json) explicitly reconciles the retained runs, and the [case register](artifacts/qa/deep/case-register.md) links each case to its source. External/manual acceptance families are outside this denominator. Earlier live/container/Kubernetes results are retained separately and are not represented as new executions.

## Method corrections and limits

- Resource selection needed a combobox locator; resource titles omit the filename extension. The first two resource failures were locator errors. The corrected reproduction then showed a genuine stale-response assertion failure.
- The transcription endpoint is singular `/transcription`; the first recorder intercept used a plural URL. Once corrected, the test reached evaluation and exposed the discarded edit.
- An early interrupted rerun hit a delayed-route handler cleanup error. The harness now waits for registered page-route handlers to finish before removing them.
- The coalescing probe initially read `auth/me` as a bare user instead of `{user}`. The corrected assertion passes in Chrome and in targeted Firefox/WebKit retests. The original failures remain in evidence and are not counted as new defects.
- Browser tests use an ephemeral database, synthetic users, temporary storage and a local AI HTTP fixture. The audio is captured by a real MediaRecorder from Chromium's synthetic device. No physical microphone or real speech provider was used in this pass; the prior live synthesized-speech check is separate. Voice-specific deep cases were not executed in Firefox/WebKit.
- No paid provider requests, real billing operations, production data changes or production rollout were repeated. Docker build success for this source does not claim a new production runtime acceptance test. Earlier infrastructure acceptance was completed at its documented source checkpoint.

## Existing localhost deployment and remaining gates

Read-only checks show [the running localhost images differ from the earlier audited images](artifacts/qa/deep/deployed-snapshot.json): frontend `/` and API readiness return 200, while `/api/v1/health/live` returns 404. The app at **http://localhost:80** and direct API **http://localhost:3000/api/v1** therefore do not demonstrate these audit fixes. This is a deployment version observation; no application container or data was replaced.

Remaining acceptance still requires an authorized Jenkins/registry run (QA-020), a designated cloud S3 sandbox, real devices/microphone and assistive technology, representative provider-quality samples, and longer production-like capacity/proxy/backup/migration checks. Stripe checkout/signature handling and email delivery remain unimplemented integrations. See the detailed [release gates](FURTHER_TESTING_REPORT.md#remaining-release-gates). No remote push/merge occurred.

## Reproduce or resume

```sh
npm test -- --coverage --reporter=json --outputFile=../../artifacts/qa/deep/api-final.json --coverage.reportsDirectory=../../artifacts/qa/deep/coverage
QA_EXTRA_CHECKS=true QA_DEEP_CHECKS=true QA_BROWSER_OUTPUT=artifacts/qa/deep/chromium-final.json node --import tsx scripts/qa/browser-smoke.mjs
QA_BROWSER=firefox QA_DEEP_CHECKS=true QA_DEEP_CASES=DEEP-01,DEEP-02,DEEP-03,DEEP-04,DEEP-07,DEEP-08,DEEP-09,DEEP-10 QA_BROWSER_OUTPUT=artifacts/qa/deep/firefox-rerun.json node --import tsx scripts/qa/browser-smoke.mjs
npm run build
npm run lint
```

Use `QA_BROWSER=webkit` for the portable WebKit cases. The harness needs cached Playwright/axe packages described in the prior report and permission to bind loopback servers. `QA_DEEP_CASES` selects only the requested deep cases; the core synthetic account/topic setup still runs. All fixture servers, browser, database and temporary storage close in the harness's `finally`. Local QA images and external tooling caches remain available; no disposable QA runtime remains. Continue on this branch and do not repeat completed tests or paid requests without a relevant change or failure.
