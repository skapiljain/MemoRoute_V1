# Solid start-to-current curve — latest checkpoint

2026-12-09, source `f97862c` on `feat/retention-decay-curve`: solid smooth orange connectors now join earlier saved readings to the actual modeled history/current estimate, as requested. Original samples and null gaps are preserved; interpolation is bounded. Green now marker, dotted forecast, removed final circle, blue markers, timeline and themes remain unchanged.

27 frontend tests and 68 browser checks pass (Chrome 24, Firefox 22, WebKit 22), zero scanned accessibility violations, web build/lint/package pass. Existing 51 lint warnings, zero errors. [Evidence](artifacts/retention/continuous-history/README.md). No API code changed or API-suite rerun.

Frontend updated at `http://localhost/analytics` (port 80); production package verified, API/MongoDB IDs unchanged and health/database connected. Rollback `mindecho-web:before-continuous-history`. No remote publishing or paid requests. Task complete; previous external/manual gates remain. Preserve untracked `photos/` and `testing_prompt.txt`.

# Current-day marker and dotted forecast — previous checkpoint

2026-12-09, source `379845d` on `feat/retention-decay-curve`: Now point/label/boundary green in both themes; future orange forecast dotted; final forecast dot removed while its table value stays available. All historical data, other colours and model behavior preserved.

68/68 browser checks (Chrome 24, Firefox 22, WebKit 22), zero scanned accessibility violations, web build/lint/package pass. Existing 51 lint warnings, zero errors. [Evidence](artifacts/retention/current-marker/README.md). API/unit suites were not unnecessarily repeated for styling.

Local frontend updated and package verified at `http://localhost/analytics`, port 80. API/MongoDB IDs unchanged, health/database connected. Rollback `mindecho-web:before-current-marker`. No remote push or registry publication. Current task complete; earlier external/manual gates remain. Preserve untracked `photos/` and `testing_prompt.txt`.

# Historical graph readings restored — previous checkpoint

2026-12-09 on `feat/retention-decay-curve`, source `6e478fb`: earlier saved readings now appear as outlined blue points and extend the timeline back to their original dates. Filled revision dots continue matching the orange post-review curve; matching timestamps are deduplicated. Selected period limits, zero readings, original table values, the forecast and both themes are preserved.

Completed: 23 frontend tests and 68 browser checks (Chrome 24, Firefox 22, WebKit 22), zero scanned accessibility violations in both themes, web build/lint and production package pass. Lint retains 51 warnings, zero errors. [Evidence/reproduction](artifacts/retention/history-timeline/README.md). The unchanged API suite was not repeated.

Frontend updated at `http://localhost/analytics` (port 80). A read-only production browser check confirms all four older readings at their original dates/values, with no horizontal overflow; temporary verification session revoked. API/MongoDB IDs unchanged. Rollback image `mindecho-web:before-history-timeline`. No paid calls, remote push/merge or registry publication. This correction is complete; prior external/manual gates remain. Preserve untracked `photos/` and `testing_prompt.txt`.

Earlier chart/deployment statements below are historical and superseded by this checkpoint.

# Revision points and estimate line — previous checkpoint

2026-12-09 on `feat/retention-decay-curve`: API `1b8ed8e`, web `fd771bc`. Orange now shows the modeled line plus a labelled seven-day no-revision forecast; blue shows only completed-revision checkpoints. Their values and timestamps match at each completion. The view averages selected tested topics; raw last-test averages remain in the table. Dark blends with the site; Light remains available and the preference persists. Completed revisions refresh visible views across tabs immediately; hidden tabs defer reads.

Completed: 167/167 API tests, 23/23 frontend tests, 65/65 browser cases (Chrome 23, Firefox 21, WebKit 21), zero scanned accessibility violations in both themes, builds/type checks/OpenAPI/package checks pass. Lint retains 51 existing warnings, zero errors. [Results, screenshots, retained failures and reproduction](artifacts/retention/revision-series/README.md).

Both local API and web updated and verified at `http://localhost/analytics` (port 80). MongoDB container/volume retained; backup and rollback images recorded in the evidence. The live browser probe blocked study writes and revoked its temporary demo session. No paid calls, remote push, merge or registry publication. Current implementation and feasible checks are complete; earlier external/manual gates remain. Preserve untracked `photos/` and `testing_prompt.txt` and avoid repeating completed checks without a relevant change.

Earlier chart/deployment statements below are historical and superseded by this checkpoint.

# Retention chart reference refinement — previous checkpoint

2026-12-09, branch `feat/retention-decay-curve`, source commit `aa1c69c`: implemented the supplied reference with smooth blue connectors, orange modeled samples, outlined markers, a light canvas and cropped leading time. Sparse history, null gaps, zero values, exact test jumps, original opening timestamps and visible keyboard focus are covered.

Completed: 15/15 frontend tests and 62/62 browser checks (Chrome 22, Firefox 20, WebKit 20), zero scanned accessibility violations, passing web build/API type check/frontend Docker build. Lint retains 51 warnings, zero errors. [Evidence and reproduction](artifacts/retention/chart-refinement/README.md).

Frontend updated and verified at `http://localhost/analytics` (port 80). API/MongoDB container IDs are unchanged by this update. Rollback image: `mindecho-web:before-reference-chart`. No remote push/merge or registry publication. This refinement and feasible focused checks are complete; prior external/manual gates remain. Preserve untracked `photos/` and `testing_prompt.txt`; do not repeat unchanged checks.

Earlier deployment statements below are historical; this frontend update supersedes their claim that no current container was replaced.

# Current project checkpoint — retention feature

Branch: `feat/retention-decay-curve`, created from latest merged `origin/main` (`9f22538`). The earlier audit PR #12 is merged. This feature branch has not been published or deployed; `testing_prompt.txt` remains preserved and untracked.

## Completed feature work

- [Root plan](RETENTION_DECAY_PLAN.md), commit `938be04`.
- `a09a529`: versioned half-life model, immutable review/membership events, cached topic anchors, idempotent migration, additive API metadata and projected history, retirement of destructive daily subtraction, and API regressions.
- `32d165c`: responsive smooth SVG curve, separate recorded/estimated results, consistent topic/subject/dashboard/calendar displays, visible-only five-minute/focus refresh, and browser regressions.
- 164/164 API tests in 29 files; 53/53 defined browser case/environment executions (Chrome 19, Firefox 17, WebKit 17). Zero final failures/skips. Eight-page automated accessibility scan: zero violations; graph keyboard/mobile interactions also checked.
- API line coverage 73.17%, statements 71.50%, branches 59.89%, functions 79.56%. API/web builds, Node 20/nginx QA image builds and OpenAPI checks pass. Lint has zero errors and the same 51 warnings.
- Model and event behavior checked with isolated fixtures: 80% at a seven-day half-life becomes 40% after seven days; completed quizzes reset to achieved scores, not automatically 100%; partial quizzes do not reset; recorded grades and inactive review dates remain unchanged; moves/deletions retain history; another subject's test markers are excluded.
- [Feature report](RETENTION_DECAY_REPORT.md) and [evidence index](artifacts/retention/README.md) include raw logs, coverage, screenshots, model assumptions, test-method corrections and rollout limitations.

## Completion review — 2026-12-09

Resumed after the final documentation commit was interrupted by a trailing blank line in the retained API build log. Normalized log endings, verified that feature source files are unchanged, read back all saved passing results (164 API and 53 browser cases), and checked report/evidence links. No completed tests, paid-provider calls or deployments were repeated. The final documentation/evidence commit completes the local implementation handoff; identify it with `git log -1 --oneline`.

## Resumption and remaining actions

The accepted feature implementation and feasible local verification are complete. Current runtime containers/data were not replaced or migrated. Only isolated QA databases were migrated, and local QA images remain cached. No paid provider requests or external image/source publishing occurred.

Do not repeat unchanged tests or paid requests without a relevant change/failure. Deployment/live migration and remote publication require a separate task. Before a later deployment, validate the additive startup migration in an authorized staging copy, keep the destructive older worker disabled on rollback, and verify index/startup/finalization health. Empirical model calibration, real-device/assistive-technology acceptance and prior external release gates remain outside this local acceptance. The half-life strength mapping is an explicit heuristic, not a trained human-recall prediction.

## Earlier audit checkpoint (historical)

The following audit record is retained as history. Statements about an unpublished audit branch or pending PR review predate the now-merged PR #12.

# QA audit progress — latest checkpoint

Updated 2026-12-08. Branch: `audit/full-project-qa`. Original baseline `95aad2a`; previous checkpoint `b5ed08e`. The user's `testing_prompt.txt` is preserved and untracked. The source audit branch is now published in PR #12; main remains unchanged pending required review. No project image registry push occurred. The December 8 frontend-only local update is recorded below.

## Completed

- Original comprehensive audit plus the infrastructure/accessibility follow-up; retained evidence and earlier logical local commits remain intact.
- Deep continuation: four more root causes reproduced, repaired and verified. **36 findings total: 35 verified within documented scope; QA-020 requires actual Jenkins/registry acceptance.**
- **149/149 API tests in 28 files**; two new voice regressions verify confirmed wording is assessed/persisted and invalid audio still refuses evaluation.
- API coverage: lines **72.29% (1811/2505)**, statements **70.47%**, branches **57.61%**, functions **78.57%**.
- **64 passing latest browser case/environment results**: Chrome 24, Firefox 20, WebKit 20. Ten deep cases cover subject/resource request races, transient/malformed/network refresh failures, late refresh after logout/account change, startup retry, rejected tokens, refresh coalescing, actual MediaRecorder retry/editing and microphone cleanup. Voice-specific deep cases run only in Chrome with a synthetic device.
- Eight-page automated accessibility scan and separate recovery-screen scan: zero scanned violations. Recovery mobile screenshot inspected. Actual Spotlight lifecycle remains 30 listener removals, zero retained.
- API/web builds and API type checking pass. Lint remains 51 warnings, zero errors, with no suppressions. Both current QA Docker images build; no running application container was replaced.
- Previous five live synthetic adapter checks, local S3 HTTP emulator, two-replica finalization, 60-second bounded load, Compose/context checks and disposable-kind persistence/backup/outage verification remain documented; unchanged paid/infrastructure tests were not repeated.

## Fixes and local commits

- `864c904`: QA-031–033 — ignore superseded subject/resource requests; preserve transiently unavailable sessions with explicit startup retry; bind refresh work to its originating session; clear local logout state before network completion.
- `be76c81`: QA-034 — submit, assess and persist learner-confirmed voice wording while retaining STT validation; two API regressions.
- Final deep harness/evidence/report commit follows these source commits; identify it with `git log -3 --oneline`.

Read [DEEP_TESTING_REPORT.md](DEEP_TESTING_REPORT.md), [QA_AUDIT_REPORT.md](QA_AUDIT_REPORT.md), the historical [TESTING_REPORT.md](TESTING_REPORT.md) and [FURTHER_TESTING_REPORT.md](FURTHER_TESTING_REPORT.md). Evidence: [artifacts/qa/deep/README.md](artifacts/qa/deep/README.md), including retained failures, test-method corrections, actual coverage and the reconciled per-case register. Initial and follow-up evidence remains unchanged.

## Remaining gates

1. Actual authorized Jenkins/registry pipeline and target-cluster rollout: QA-020 remains partial. Local registry publishing was previously blocked by Docker-daemon loopback connectivity; no insecure global configuration was added.
2. Stripe checkout/signature handling and email delivery are unimplemented integrations; success paths cannot be accepted as working features.
3. Designated cloud S3 sandbox IAM/TLS/encryption acceptance; the adapter's local HTTP emulator test is not cloud-account acceptance.
4. Physical microphone/devices, real Safari/iOS/Android and manual screen-reader/assistive-technology checks. Synthetic browser recording and Playwright WebKit do not replace these.
5. Representative provider-quality samples, realistic data size, long soak, multi-host/proxy configuration and operator backup/migration acceptance.

The reasonably achievable local continuation is complete; release assessment remains **Requires target-environment acceptance**. No newly confirmed source defect is left unfixed in this pass. Broad external/manual gates are not hidden in the 213-case current regression denominator.

## Deployment observation and resumption

The frontend is accessible at `http://localhost:80`; direct API at `http://localhost:3000/api/v1`. On December 8 the frontend was rebuilt and updated locally for the subject dropdown fix; the API and MongoDB containers remain unchanged. The earlier observation that both images were old is superseded for the frontend. Do not infer the backend audit fixes are deployed. Existing application data was not accessed or migrated. QA fixture servers/browsers/databases and temporary storage were cleaned up; local QA images and downloaded tooling remain cached.

Continue on this branch. Do not repeat completed paid calls or regressions without a relevant change/failure. The next useful work requires designated CI/cloud/device environments or an explicit deployment task, rather than rerunning unchanged local tests. Publishing/deployment is not part of this continuation.

```sh
git status --short --branch
git log -5 --oneline
```


## Latest focused fix — 2026-12-08

- `e38d1dc`: QA-035 — replace filtered subject autocomplete with an alphabetically sorted dropdown showing all saved/registered subjects; preserve URL selection and new-subject entry. Explicit label/id association maintains accessible selection.
- Chrome, Firefox and WebKit: 13/13 cases each, including new UI-11; 39 passing executions. Production web build and lint pass; 51 existing warnings. Previous December 6 API and deep-suite evidence is retained, not re-executed.
- Frontend-only local Docker rebuild/recreate uses the existing configured Compose tag. HTTP frontend and proxied health=200; actual production asset matches the new image. API/database container and image identities are unchanged; no data migration or remote push.
- [Focused evidence/report](artifacts/qa/subject-dropdown/README.md). Refresh `http://localhost/topics/new` to load the fix. User `testing_prompt.txt` remains untracked. Remaining external/manual release gates above still apply.


## Latest user correction — owned subjects and uploads

- `5e4158c`: QA-036 — remove built-in subject names, cached-note fallback and unverified URL options. Read only the authenticated subject list, offer explicit new-subject entry, and handle empty/loading/failure/retry states.
- 42/42 browser case/environment executions (14 each in Chrome/Firefox/WebKit), plus 1/1 targeted subject API case pass. Attachments verified under the selected existing/new subject, exact uploaded bytes retrieved, Resources UI checked, and other-subject/other-user isolation retained. API upload implementation was already correct and was not changed.
- Build/type checks, Docker web build and lint pass; 51 existing warnings. Full API/deep suites were not repeated. Only the local frontend was updated; API/database container identities and existing data remain unchanged. No remote push or merge.
- [Current focused evidence/report](artifacts/qa/owned-subjects/README.md). This supersedes the previous dropdown's default/unknown-query subject behavior. Refresh `http://localhost/topics/new` for the latest UI. External/manual release gates remain open.


## Publication checkpoint — 2026-12-08

- User authorized publishing and merging the complete audit branch. Fetched current `origin/main` (`8773985`) and merged it into the audit branch in `d9a06eb`; the integration changed history only, with an identical Git tree before/after and no conflicts.
- Published `audit/full-project-qa` and opened [PR #12](https://github.com/skapiljain/MemoRoute_V1/pull/12), targeting `main`. Branch history, reports and existing test evidence are preserved; `testing_prompt.txt` remains untracked/excluded.
- GitHub reports the PR mergeable but BLOCKED with REVIEW_REQUIRED. GitGuardian Security Checks passed for the initial PR head. A normal merge attempt was rejected by main's protection policy. No administrator bypass, force-push or protection change was attempted; repository auto-merge is disabled.
- Required next action: obtain the required approving review(s), satisfy any current checks, then perform a normal merge commit against the exact approved PR head. Verify PR state MERGED and commit inclusion in `origin/main`; preserve the audit branch. Do not claim main already contains these changes.
