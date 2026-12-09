# Comprehensive testing report

**Latest continuous history line, 2026-12-09:** [27 frontend + 68 browser checks pass](artifacts/retention/continuous-history/README.md). Solid bounded historical connectors, exact current-point join and unchanged green marker/dotted forecast verified in both themes and mobile. Zero scanned accessibility violations; web build/package pass, 51 existing lint warnings and zero errors. Frontend updated locally; API/database unchanged.

**Latest chart styling, 2026-12-09:** green current marker/Now boundary, dotted orange forecast and no endpoint circle. [68 browser checks pass](artifacts/retention/current-marker/README.md), with zero scanned accessibility violations, passing web build/package and 51 existing lint warnings, zero errors. Frontend updated locally; API/database unchanged. API/unit tests were not rerun for this presentation-only change.

**Latest history correction, 2026-12-09:** [23 frontend + 68 browser checks pass](artifacts/retention/history-timeline/README.md). Older readings, zero scores, original timestamps, revision deduplication, period clipping, history-only rendering and desktop/mobile layouts verified. Both themes have zero scanned accessibility violations. Frontend updated and four actual old readings verified at `http://localhost/analytics`; API/database containers unchanged. The prior API suite was not unnecessarily repeated.

**Latest revision-series follow-up, 2026-12-09:** [167 API + 23 frontend + 65 browser checks pass](artifacts/retention/revision-series/README.md). Exact revision equality, future-only forecasts, immediate visible-tab refresh, hidden-tab pause and both chart themes verified. Zero scanned accessibility violations; builds/type checks/packages pass, 51 existing lint warnings and zero errors. Local API and frontend updated at `http://localhost/analytics`; older coverage percentages remain historical.

**Latest chart refinement, 2026-12-09:** [15 frontend tests and 62 browser checks pass](artifacts/retention/chart-refinement/README.md); zero scanned accessibility violations, builds/type checks pass, 51 existing lint warnings and zero errors. Reference-style graph verified and updated locally at `http://localhost/analytics`. Previous API coverage/test totals below remain dated snapshots.

**Latest user correction, 2026-12-08:** [owned-only subject choices and resource association](artifacts/qa/owned-subjects/README.md): 42 passing browser executions, 1 passing targeted API case and verified frontend-only local update. This supersedes the earlier default-subject dropdown scope.

**2026-12-08 focused subject-dropdown fix:** [39 passing browser case executions and frontend-only local deployment verification](artifacts/qa/subject-dropdown/README.md). Earlier API/deep-suite totals below remain dated snapshots.

**Latest continuation:** [DEEP_TESTING_REPORT.md](DEEP_TESTING_REPORT.md) records 149 passing API tests, 64 passing browser case/environment results and four further fixes. Earlier follow-up: see [FURTHER_TESTING_REPORT.md](FURTHER_TESTING_REPORT.md) for the latest 147-test, three-engine, live-adapter, container and Kubernetes results. The tables below retain the original audit snapshot and its original counting method.

Audit branch: `audit/full-project-qa`. Baseline `95aad2a`. Completed at 2026-12-06 10:43 IST. Scope and defects: [QA audit report](QA_AUDIT_REPORT.md).

## Objectives, requirements and assumptions

Verify ownership/authentication, note/subject/material CRUD, text and voice evaluation contracts, resumable question sessions, score-based retention/revision dates, calendar forecasts, measured analytics, subscriptions, notification preferences and jobs, and current browser navigation. Non-functional objectives cover client-error handling, credential protection, concurrency, accessible controls, dependency security, buildability and deployment durability.

Existing documentation (`README.md`, `docs/PRODUCT.md`, `docs/DynamicRevisionPlan.md`), schemas, active routes and tests establish expected behavior. Retention must derive from completed quizzes; incomplete/failed sessions do not move dates. Flashcards remain a proposed feature, so no flashcard implementation was assumed or added. Legacy offline/demo screens are not substitutes for authenticated API verification. Current routed screens are the E2E scope.

Entry criteria: dependencies present; isolated branch; temporary database only. Priorities: ownership, billing/auth boundaries, state integrity, revision correctness, then UI and infrastructure. Exit criteria for this local audit: confirmed feasible fixes retested, available full regression/build/lint checks completed, unresolved checks explicitly recorded, reports/evidence retained and local commits created. Production acceptance additionally requires the blocked acceptance checks below.

## Environment, architecture and test data

- macOS 25.6.0, Node 22.16.0; npm 10.9.2. A temporary `npx npm@11` resolved an npm 10 Arborist `edgesOut` installation crash; final npm 10 clean-install dry run succeeds.
- React 19/Vite 8 browser client; Fastify 5 REST API; TypeScript; Mongoose 8/MongoDB. Vitest 4.1.12 and matching V8 coverage reporter; Zod 4.6.7. Installed versions are pinned in `package-lock.json`.
- Every API suite starts ephemeral MongoDB with synthetic users and cleans collections afterward. Browser harness starts a fresh MongoDB, real Fastify HTTP server, Vite, temporary file storage and headless Chrome 158.0.8127.108 at 1440×1000 and 390×844. These processes are closed in `finally`.
- Browser AI evaluation uses a **local HTTP fixture** with fixed valid assessment JSON. The browser, API, persistence and provider request path run, while model judgment is simulated. Existing API tests mock selected LLM/STT ports. No production data or real provider credentials are used by the browser harness.
- Docker CLI exists but daemon socket is missing; Jenkins and an isolated Kubernetes cluster were not available. Compose configuration validation succeeds. No deployment was applied.

## STLC and actual iterations

| Phase | Activities/tool | Outcome/deliverable | Challenge |
|---|---|---|---|
| Requirements | Read supplied prompt, docs, routes, schemas | Risk-ranked module scope | Legacy/product docs differ from current router |
| Planning | Isolated branch, entry/exit criteria, ephemeral data | Progress/QA/testing reports | Provider execution must remain isolated |
| Case design | Existing 124 cases plus 21 API regressions; 12 runtime scenarios | Executable tests and case register | Count retests separately from new cases |
| Environment | Verify Node/dependencies, MongoMemoryServer, temporary Playwright/installed Chrome | Reproducible local harness | Sandbox requires loopback access |
| Baseline | Vitest, build, lint, npm audit | Raw baseline logs | Root npm command initially dropped reporter flags |
| Reproduce/analyze | Concurrent refresh, invalid IDs, unsigned webhook, browser uploads, search | Failed evidence files | A new Host probe initially used a transport that ignored its Host header |
| Fix | Atomic auth, fail-closed billing, validators, provider errors, UI state, dependencies | Four source/config commits | Zod 4 optional-default change required explicit PATCH adaptation |
| Retest | Targeted API and Chrome scenarios | Passing evidence | Auth limit only failed outside test mode |
| Regression | All 145 API tests, 12 runtime scenarios, builds/lint | Final JSON/coverage | Remaining warnings recorded without suppression |
| Interpret | Compare baseline, coverage and limitations | This report and defect register | No production performance inference |
| Closure | Review diff, artifact redaction, local commits, resume checkpoint | Audit handoff | External/deployment checks remain release gates |

```mermaid
flowchart TD
  A[Requirements and inventory] --> B[Plan and isolate environment]
  B --> C[Design cases and execute baseline]
  C --> D{Result}
  D -->|Pass| R[Record verified behavior]
  D -->|Fail| E[Reproduce and analyze root cause]
  E --> F{Reproduced?}
  F -->|No| G[Record limitation and collect evidence]
  F -->|Yes| H[Fix and retest]
  H --> I{Retest passes?}
  I -->|No| E
  I -->|Yes| J[Regression and measurements]
  J --> K{New failure?}
  K -->|Yes| E
  K -->|No| L[Review exit criteria]
  R --> L
  G --> L
  L --> M[Commit evidence and record blocked acceptance]
```

| Iteration | Modules | Measured outcome | Interpretation/commit |
|---|---|---|---|
| Baseline | Original API suite, build/lint/security | 124/124 pass; 51 lint warnings; 15 affected packages | Tests missed important negative paths |
| Reproduce security | Webhook, refresh, IDs, logging, password | 8/8 new reproduction cases failed | Real missing validations/race; `9534b8b` fixes |
| Dependencies | npm/Zod/Vitest | Final audit 0; argument forwarding/coverage work | `7eb3657`; PATCH priority compatibility repaired |
| Browser first pass | 8 UI cases + local timing | 2 UI failures, 7 scenarios pass | Labels and attachment persistence fixed |
| Search/proxy conditions | Persisted semantic notes; throttling outside test mode | Search failed; 6th login initially 500 | `2547755` fixes; failed reports retained |
| Delayed auth | Slow auth/me | Protected route failed; downstream logout case also failed after lost route | One root cause; global loading gate fixed |
| Final verification | Expanded API/browser; build/type/lint | 145/145 API, 12/12 runtime pass | No observed regression; deployment remains unverified |
| Infrastructure | CI, MongoDB, Compose | Static fixes; Compose parses | `0502e78`; runtime acceptance blocked |

The initial unknown-host probe was corrected from fetch to native HTTP so the intended Host header actually reaches Vite. Its original 200 was a measurement problem; default host rejection is now tested as 403. The repeat runs were driven by new failures or changes, not counted as additional passed cases.

## Test cases, module results and traceability

The [complete case register](artifacts/qa/test-case-register.md) contains a unique ID, requirement, scenario, executable input/setup, expected/actual outcome, status, defect link and evidence for every counted case. API counts below group final executable files; individual tests cover multiple features and do not imply all possible behavior is covered.

| Module/test file | Cases | Passed | Failed | Skipped | Interpretation |
|---|---|---|---|---|---|
| analytics.test | 4 | 4 | 0 | 0 | Existing + audit regressions; see case register |
| audio-file.test | 5 | 5 | 0 | 0 | Existing + audit regressions; see case register |
| audit-security.test | 17 | 17 | 0 | 0 | Existing + audit regressions; see case register |
| audit-workflows.test | 4 | 4 | 0 | 0 | Existing + audit regressions; see case register |
| auth.test | 7 | 7 | 0 | 0 | Existing + audit regressions; see case register |
| billing.test | 5 | 5 | 0 | 0 | Existing + audit regressions; see case register |
| calendar.test | 6 | 6 | 0 | 0 | Existing + audit regressions; see case register |
| demo-account.test | 1 | 1 | 0 | 0 | Existing + audit regressions; see case register |
| embedding.test | 2 | 2 | 0 | 0 | Existing + audit regressions; see case register |
| evaluation-subject-resources.test | 1 | 1 | 0 | 0 | Existing + audit regressions; see case register |
| evaluations.test | 4 | 4 | 0 | 0 | Existing + audit regressions; see case register |
| feynman-evaluation.test | 3 | 3 | 0 | 0 | Existing + audit regressions; see case register |
| flags.test | 5 | 5 | 0 | 0 | Existing + audit regressions; see case register |
| frequency.test | 5 | 5 | 0 | 0 | Existing + audit regressions; see case register |
| health.test | 3 | 3 | 0 | 0 | Existing + audit regressions; see case register |
| notes.test | 4 | 4 | 0 | 0 | Existing + audit regressions; see case register |
| notifications.test | 3 | 3 | 0 | 0 | Existing + audit regressions; see case register |
| openai-evaluation.test | 4 | 4 | 0 | 0 | Existing + audit regressions; see case register |
| practice-session.test | 3 | 3 | 0 | 0 | Existing + audit regressions; see case register |
| retention-decay.test | 1 | 1 | 0 | 0 | Existing + audit regressions; see case register |
| retention-history.test | 3 | 3 | 0 | 0 | Existing + audit regressions; see case register |
| revision-calendar.test | 14 | 14 | 0 | 0 | Existing + audit regressions; see case register |
| spaced-repetition.test | 6 | 6 | 0 | 0 | Existing + audit regressions; see case register |
| subjects.test | 1 | 1 | 0 | 0 | Existing + audit regressions; see case register |
| transcription.test | 3 | 3 | 0 | 0 | Existing + audit regressions; see case register |
| voice-evaluations.test | 19 | 19 | 0 | 0 | Existing + audit regressions; see case register |
| whisper-stt.test | 12 | 12 | 0 | 0 | Existing + audit regressions; see case register |
| Browser/runtime | 12 | 12 | 0 | 0 | Core journeys, current route loading, keyboard/mobile basics, Host rejection and local timing |

Additional source review covered route auth hooks, ID conversion, request validators, Mongoose indexes, evidence retrieval and bounded extraction, storage adapters, provider ports, worker/queue configuration, client auth refresh, context state, current and legacy route mapping, Docker/nginx/Jenkins/Kubernetes and migrations. Content-free path/hash inventory: [source-inventory.json](artifacts/qa/source-inventory.json). Baseline line count is not a manual line-by-line review claim.

| Requirement | Description | Related cases | Defects | Verification status |
|---|---|---|---|---|
| REQ-01 | Build, configuration, diagnostics and API contract | health/flags/OpenAPI; build/type/lint; clean-install dry run | QA-006/007/010/015 | Available checks pass; coverage incomplete |
| REQ-02 | Login/register/refresh/logout and account isolation | auth/demo/security/workflow; UI-01/02/07/09 | QA-002/005/007/011/018/023 | Local flows verified |
| REQ-03 | Notes, subjects, resources and search | notes/subjects/embedding/resource suites; UI-03/10 | QA-003/012/017 | CRUD/access/retry verified; live embeddings/OCR blocked |
| REQ-04 | Completed-quiz retention, calendar, forecasts/history | frequency/calendar/revision/retention/analytics suites; UI-04/05 | QA-009/014 | Tested examples, boundaries and persistence pass |
| REQ-05 | Text/voice evaluation and provider failures | evaluation/audio/transcription/Whisper suites; UI-04 | QA-004/016 | Contracts verified; live quality unverified |
| REQ-06 | Billing access, usage and webhook safety | billing/security suites | QA-001/008 | Mock behavior isolated; production real billing unavailable |
| REQ-07 | Notifications/settings/worker policy | notifications/retention-decay/audit workflow suites | QA-009/022 | Local cases pass; live delivery unverified |
| REQ-08 | Current UI navigation/responsiveness/accessibility | UI-01 through UI-10, SEC-01 | QA-011/012/013/018/019 | Chrome basics verified; full accessibility/cross-browser unverified |
| REQ-09 | Deployability, persistence and external acceptance | X-01 through X-13; Compose parser | QA-020/021/024 | Requires further testing |

There are nine requirement groups; eight have some executable local coverage (8/9=88.89%). This is **group coverage**, not proof of complete functional requirement coverage; REQ-09 still has only configuration parsing/static evidence.

## Testing categories and counting rules

| Primary counted category | Planned | Executed | Passed | Failed | Blocked | Not tested | Pass rate |
|---|---|---|---|---|---|---|---|
| API/unit/integration/negative/security regression | 145 | 145 | 145 | 0 | 0 | 0 | 100% |
| Browser functional/E2E/UI/compatibility basics | 10 | 10 | 10 | 0 | 0 | 0 | 100% |
| Runtime host security | 1 | 1 | 1 | 0 | 0 | 0 | 100% |
| Local performance smoke | 1 | 1 | 1 | 0 | 0 | 0 | 100% |
| External/deployment acceptance | 13 | 0 | 0 | 0 | 8 | 5 | N/A |
| **Total** | **170** | **157** | **157** | **0** | **8** | **5** | **100% of executed** |

Functional, database, edge-case, security and regression classifications overlap within API cases and are not added again. Builds, scans, lint, code review and Compose parsing are separate checks, not invented software test cases. No case is skipped in the final API run. Actual browser E2E uses fixtures and is not classified as live-provider acceptance.

## Before/after measurements and metrics

| Metric | Baseline | Final | Interpretation |
|---|---|---|---|
| Original API cases | 124 passed / 124 | 124 passed / 124 | Existing assertions retained |
| Expanded API cases | N/A | 145 passed / 145 | 21 new regressions |
| Browser initial vs final | 7 pass / 2 fail (9 scenarios) | 12 pass / 0 fail | Three scenarios added later; compare shared scenarios only |
| Build/type errors | 0 | 0 | Both API/web builds and TypeScript checks pass |
| Lint | 0 errors, 51 warnings | 0 errors, 51 warnings | No warning suppression |
| npm affected package entries | 15 | 0 | Advisory database snapshot; not 15 unique exploitable defects |
| API line coverage | N/A: reporter not installed | 72.22% (1807/2502) | All `apps/api/src/**/*.ts` included; no frontend coverage claim |
| API statement coverage | N/A | 70.36% (1935/2750) | Uncovered paths remain |
| API branch coverage | N/A | 57.19% (1030/1801) | Negative/adapter branches still need work |
| API function coverage | N/A | 78.35% (449/573) | Includes inactive/adapter functions |
| Full suite wall time | 42.63 s | 49.62 s | Final run adds tests, coverage and a new runner; not a performance comparison |
| Local health median/p95, 30 sequential requests | 0.411/1.450 ms | 0.466/1.569 ms | Synthetic localhost timing; different accumulated test data; no speed improvement claim |
| Production loading/load/soak | N/A | N/A | Not measured |
| Verified defect resolutions | N/A | 20/24 | Four changes need runtime acceptance |

Formulas (executed means completed pass/fail; blocked and untested remain separate):

- Execution percentage = 157/170 ×100 = 92.35%.
- Pass percentage = 157/157 ×100 = 100%; failure percentage = 0/157 ×100 = 0%.
- Defect resolution percentage = 20/24 ×100 = 83.33%; reopened=0; remaining verification items=4.
- Coverage = covered/total measurable units ×100, separately calculated in the table. Baseline coverage improvement is N/A.
- Observed defect density = 24/(20709/1000) = 1.159 findings/KLOC. Denominator includes blank/comment lines in API/web source; some findings concern infrastructure, so this is an audit density indicator, not a universal quality score.
- Severity distribution = findings at severity/24 ×100: High: 12/24=50.00%, Medium: 10/24=41.67%, Low: 2/24=8.33%.
- Performance improvement percentage would be (before−after)/before ×100 for lower-is-better metrics. **N/A here:** no controlled performance optimization was measured; new test/coverage overhead makes suite times incomparable.

```mermaid
pie title Final counted scenario statuses
  "Passed" : 157
  "Blocked" : 8
  "Not tested" : 5
```

```mermaid
pie title Root-cause finding severity
  "High" : 12
  "Medium" : 10
  "Low" : 2
```

## Commands and retained evidence

```sh
npm run build
npm run lint
npm test -- --coverage --reporter=json --outputFile=../../artifacts/qa/final-tests.json
npm test -- tests/audit-workflows.test.ts
npm audit --json
npm ci --dry-run --ignore-scripts
docker compose config --quiet
python3 scripts/qa/inventory.py
npm install --prefix /tmp/mindecho-qa-browser --no-package-lock playwright
node --import tsx scripts/qa/browser-smoke.mjs
git diff --check 95aad2a..HEAD
```

Run commands from repository root. Browser harness needs installed Chrome at its documented macOS path; override `QA_PLAYWRIGHT_PATH` for another temporary package location. AI fixture isolation is deliberate. A different browser installation requires adapting the harness path; that platform is not verified by this run.

[Artifact index](artifacts/qa/README.md) links baseline/final test logs, structured results, coverage summary, scans, failed reproductions, screenshots, file inventory and commit evidence. Test execution timestamps/durations are retained in JSON; baseline timestamps are in baseline text. Raw logs use synthetic test credentials; the known fake upstream key echo was redacted. No production secrets are intentionally retained.

No formatter is configured: `git diff --check` is the whitespace check, not a claim that a project-wide formatter ran. API lint is `tsc --noEmit`; web build uses TypeScript plus Vite, while web lint is oxlint. Coverage does not measure frontend component lines. External model responses and database failure recovery under real infrastructure were not verified by fixture success.

## Limitations, outstanding cases and interpretation

| Case | Scenario | Status | Reason |
|---|---|---|---|
| X-01 | Live AI evaluation and semantic embeddings | BLOCKED | No live provider calls authorized for this isolated audit; fixtures verify HTTP/application integration only. |
| X-02 | Real microphone, speech recognition, vision and scanned PDF OCR | BLOCKED | No controlled microphone sample/live provider execution; local provider tests do not establish recognition quality. |
| X-03 | Real Stripe checkout and verified webhooks | BLOCKED | Stripe adapter not implemented; unsafe webhook now fails closed. |
| X-04 | S3 object storage | BLOCKED | No isolated bucket/account configured for this audit. |
| X-05 | Email delivery | BLOCKED | Only mock notifier is implemented/configured. |
| X-06 | Docker image build/start | BLOCKED | Installed Docker CLI cannot find its daemon socket; no production containers were contacted. |
| X-07 | Kubernetes PVC, probes and rollout | BLOCKED | No authorized isolated cluster/StorageClass available; manifests not applied. |
| X-08 | Jenkins publish/deploy pipeline | BLOCKED | No isolated Jenkins controller or registry deployment credentials used. |
| X-09 | Firefox compatibility | NOT TESTED | Only installed Chrome was used. |
| X-10 | Safari and real mobile-device compatibility | NOT TESTED | 390px Chrome viewport is not a real iOS/Android device. |
| X-11 | Screen reader and complete WCAG audit | NOT TESTED | Verified labels/keyboard basics only; no assistive technology audit. |
| X-12 | Production load, soak and distributed concurrency | NOT TESTED | 30 sequential localhost health requests are not a production load or stability benchmark. |
| X-13 | Inactive legacy screens and all visual component permutations | NOT TESTED | Current router smoke-tested; non-routed legacy screens received static review only. |

The existing scheduling tests cover score bands, overdue/early/late work, timezone/DST, forecasts, completion retries, ownership and concurrent completions. These cases passed after changes. Browser quiz completion and refresh resume additionally establish that the main UI state flows reach persisted results and calendar navigation through real HTTP. At the individual case level, the refresh race now has one successful token consumer, malformed IDs return client errors, title-only calendar edits preserve priority, and saved uploads survive an in-form retry without duplicated topics.

At module level, auth/billing boundaries and note/search flows had the most consequential newly reproduced failures. They needed explicit negative cases even though the baseline suite passed. API branches at 57.19% show that a green run does not cover every failure path. Legacy non-routed screens and UI effect warnings still need focused maintenance; no dead code was removed merely to improve coverage.

At project level, no regression was observed in the executed cases and the scanned dependency tree is clear of currently reported advisories. This does not establish security of real providers, production scalability, deployment data durability or recognition/evaluation quality. Infrastructure changes need sandbox rollout, backup/restore and CI acceptance before release. Review deployment secrets and trusted-proxy/distributed-rate-limit behavior for the intended environment.

**Conclusion: Requires Further Testing.** Local audit exit criteria are met with explicit exceptions. Production exit criteria are not met: live integrations, infrastructure rollout, cross-browser/assistive technology and production load acceptance remain open. Keep all audit changes on this branch until separately approved for publishing or merging.

## Primary references consulted

- [Zod 4 migration guide](https://zod.dev/v4/changelog): reviewed optional/default behavior when upgrading validators.
- [Vitest migration documentation](https://vitest.dev/guide/migration/): checked runner/runtime compatibility; selected the patched Node 20-compatible 4.x line rather than moving the project to Vitest 5.
- [Stripe webhook signature guidance](https://docs.stripe.com/events/manage-webhook-endpoints): unverified external events must not mutate billing state.
