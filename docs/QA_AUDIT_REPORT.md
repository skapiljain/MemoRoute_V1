# QA audit report

Latest requested visual follow-up (2026-12-09): `f97862c` adds a solid orange curve through earlier saved readings to the current estimate, retaining original data, colours, markers and the dotted forecast. [95 passing focused checks and verified local frontend](artifacts/retention/continuous-history/README.md). This is a requested visual connector; defect count is unchanged.

Latest requested styling (2026-12-09): `379845d` marks now green, dots the orange forecast and removes its endpoint circle; earlier colours/history remain intact. [68 passing browser checks and verified local frontend](artifacts/retention/current-marker/README.md). This is a visual preference update; the defect register count is unchanged.

Latest correction (2026-12-09): **QA-039**, older recorded readings missing from the graph. Source `6e478fb` restores outlined blue historical points and their timeline while preserving filled revision checkpoints and the orange estimate/forecast. [91 passing focused checks and verified local frontend](artifacts/retention/history-timeline/README.md).

Latest user follow-up (2026-12-09): orange estimate line/forecast, blue revision checkpoints, immediate updates and dark/light themes implemented in `1b8ed8e` / `fd771bc`. **QA-038** fixes completion-time misalignment. [255 passing checks and live local verification](artifacts/retention/revision-series/README.md); earlier presentation requirements/results below are historical.

Latest focused correction (2026-12-09): **QA-037**, stepped/poorly spaced retention graph, verified in `aa1c69c`. [Reference-style graph, 77 passing focused checks and local deployment evidence](artifacts/retention/chart-refinement/README.md). Earlier comprehensive results below remain historical snapshots.

Latest focused correction (2026-12-08): [owned-only subjects and resource association](artifacts/qa/owned-subjects/README.md), 42/42 browser case executions and 1/1 targeted API case pass; local frontend updated. Prior [dropdown fix](artifacts/qa/subject-dropdown/README.md) is retained as history. Prior continuation: [DEEP_TESTING_REPORT.md](DEEP_TESTING_REPORT.md). Earlier follow-up: [FURTHER_TESTING_REPORT.md](FURTHER_TESTING_REPORT.md). Initial audit evidence below is retained; follow-up outcomes supersede the earlier testing limitations.

Initial audit completed for the locally accessible scope at 2026-12-06 10:43 IST. Branch: `audit/full-project-qa`; baseline: `95aad2a`. No audit commits were pushed or merged. User input `testing_prompt.txt` remains untracked and preserved.

## Project overview and scope

MemoRoute (MindEcho/LECTOR) uses React 19, React Router 7, Vite 8, TypeScript 5.9, Fastify 5, Mongoose 8 and MongoDB. The monorepo has a browser client, authenticated REST API, scheduled workers, LLM/STT/payment/storage ports, Docker images and Jenkins/Kubernetes configuration. Notes belong to users and subjects; quizzes create evaluations and durable sessions, then update retention and a date-only revision schedule. Calendar and analytics read those persisted results.

The audit inventoried 290 accessible repository/source/test paths and 20,709 physical API/web source lines, performed static scans and risk-focused manual inspection, and exercised every active subsystem through existing/new tests and current-route browser smoke tests. This is not a claim of line-by-line human inspection or proof that every branch of every file executes. Coverage gaps remain explicitly visible.

Testing used macOS (25.6.0), Node 22.16.0, npm 10.9.2 plus temporary npm 11 for a resolver defect, ephemeral MongoDB and installed headless Chrome 158.0.8127.108. No production databases, real user accounts, live billing, or production deployments were touched.

## Baseline and final results

- Original baseline: 124/124 tests in 25 files passed; both application builds and API type checking passed. Web lint returned 51 warnings and zero errors.
- Initial security scan: 15 affected package entries (4 critical, 7 high, 3 moderate, 1 low). Final scan: zero known npm advisories. Scan results describe the scanned dependency tree at audit time, not an assurance of no vulnerabilities.
- Eight failing security reproduction cases, one failing semantic-search case and browser failures were recorded before fixes. Later checks also exposed auth throttling and delayed auth restoration failures.
- Initial audit final snapshot: 145/145 API tests and 12/12 browser/runtime scenarios. Follow-up: **147/147 API tests**, **38 browser case executions**, five live adapter checks, nine container checks and five Kubernetes checks pass. Builds/type checks pass; lint retains 51 warnings; API line coverage is **72.28%**. See the follow-up report for counting and limitations.

## Defect summary

39 root-cause findings: High 15, Medium 19, Low 5. 38 are verified within the documented local scope; QA-020 still requires real Jenkins/registry acceptance. The PATCH compatibility issue was introduced and caught during the dependency upgrade; it was not a baseline application defect. No reopened defect was observed. The deep continuation adds QA-031–034; its historical 149 API tests and 64 browser case/environment results pass. Historical API line coverage is 72.29%; builds and QA Docker image builds pass, and lint retains 51 warnings. QA-037 focused results are linked above.

| Bug ID | Module | Bug description/root cause | Severity | Priority | Fix summary | Status | Commit reference |
|---|---|---|---|---|---|---|---|
| QA-001 | Billing/webhooks | POST an unsigned subscription status update; baseline returned 200 and accepted it. No signature verification guarded the handler. | High | P1 | Reject all events with 503 until genuine Stripe raw-body signature verification is implemented. Stripe checkout was already an unimplemented adapter. | Verified | 9534b8b |
| QA-002 | Authentication | Send eight parallel refreshes with the same token; all eight returned 200. Read and revoke were separate operations. | High | P1 | Consume the unrevoked, unexpired refresh token with one atomic find-and-update. | Verified | 9534b8b |
| QA-003 | API validation | Malformed note, evaluation, important-date and notification IDs returned 500. ID helpers threw generic errors. | Medium | P2 | Return typed 400 errors across the six public ID converters. Valid foreign identifiers still follow ownership checks. | Verified | 9534b8b |
| QA-004 | Credential logging | Provider rejection bodies reached logs/errors; the database connection logger printed its full URI. Bodies and URIs may contain credentials. | High | P1 | Keep status codes while removing upstream response bodies and database URI from logs and exceptions. | Verified | 9534b8b + 2547755 |
| QA-005 | Password registration | Register with 37 multibyte characters (74 bytes); baseline accepted it despite bcrypt only using 72 bytes. | Medium | P2 | Reject registration passwords above 72 UTF-8 bytes; retain existing password hashing behavior. | Verified | 9534b8b |
| QA-006 | Test tooling | Run root npm test with JSON reporter options; npm consumed options and no JSON report appeared. | Medium | P2 | Forward root arguments with the workspace separator. | Verified | 7eb3657 |
| QA-007 | Production configuration | Production configuration accepted the known development signing secret or a short custom secret. | High | P1 | Reject production secrets below 32 characters and the development default. Operators must supply a unique secret. | Verified | 9534b8b |
| QA-008 | Production payments | The production provider factory selected the mock provider, which grants paid access without actual payment. | High | P1 | Refuse mock payment operations in production with PAYMENT_NOT_CONFIGURED. Real billing remains unavailable until integrated. | Verified | 9534b8b |
| QA-009 | Notifications | At India/US midnight boundaries reminders selected notes using the UTC day, disagreeing with the student calendar. | Medium | P2 | Filter candidate due notes against each user timezone. | Verified | 9534b8b |
| QA-010 | Dependencies | npm audit reported 15 affected dependency entries: 4 critical, 7 high, 3 moderate and 1 low, including development tooling. This does not mean 15 exploitable production paths. | High | P1 | Apply compatible lockfile patches; upgrade Zod to 4.6.7 and pin matching Vitest/coverage 4.1.12. npm 11 resolved an npm 10 internal peer-resolution crash. | Verified | 7eb3657 |
| QA-011 | Login accessibility | Browser label queries found zero email/password controls because labels had no association. | Low | P3 | Associate labels/inputs, add password-toggle accessible name, autocomplete and required fields. | Verified | 2547755 |
| QA-012 | Topic attachments | Choose a file and save a new topic; the materials endpoint returned an empty list. Only a text representation or filename was saved. | High | P1 | Upload the selected file after topic creation. Keep the saved topic ID for in-form retries, and freeze saved fields to prevent misleading edits. | Verified | 2547755 |
| QA-013 | Spotlight lifecycle | Cleanup created new anonymous functions instead of removing registered enter/leave listeners. Repeated mounts accumulate handlers. | Low | P3 | Register and remove the same function references. | Verified in follow-up: 30/30 listeners removed | 2547755 |
| QA-014 | Calendar PATCH compatibility | After the Zod 4 upgrade, parsing a title-only deadline edit inserted priority=medium, overwriting high priority. This was introduced during the audit and corrected before closure. | Medium | P2 | Give PATCH priority an explicitly optional schema without the create default. | Verified | 7eb3657 |
| QA-015 | OpenAPI runtime asset | Change working directory before requesting OpenAPI; the spec path used cwd and failed outside apps/api. | Medium | P2 | Resolve the runtime asset relative to the source/compiled module. | Verified | 2547755 |
| QA-016 | Speech provider errors | A successful HTTP response containing malformed JSON, null or numeric text caused untyped parsing/type errors. | Medium | P2 | Validate JSON shape and return a typed provider failure; preserve the empty-transcript error for blank strings. | Verified | 2547755 |
| QA-017 | Semantic search | Query indexed persisted notes with a positive matching embedding; result serialization returned 500 because object spread removed Mongoose document accessors. | High | P1 | Rank wrappers containing the original document and serialize that document. | Verified | 2547755 |
| QA-018 | Session restoration | Delay auth/me by 500 ms and navigate directly to a protected route; it redirected before saved authentication was restored. | High | P1 | Keep route rendering behind the existing auth loading state. | Verified | 2547755 |
| QA-019 | Development host validation | The Vite server and preview configuration explicitly permitted all Host headers. | Medium | P2 | Use Vite default host validation. The first new probe used fetch, which did not transmit the custom Host as intended; the corrected native HTTP probe verifies actual rejection. | Verified | 2547755 |
| QA-020 | CI deployment | Main builds images tagged with its build number and deploys those tags, but only develop published images. | High | P1 | Publish images for main and develop before deployment. | Partial: real Jenkins/registry acceptance pending | 0502e78 |
| QA-021 | Database deployment | MongoDB data was mounted through emptyDir, so pod recreation discarded persisted application state. | High | P1 | Declare a 10 GiB PVC and use a Recreate deployment strategy for a single MongoDB volume. Requires a working default StorageClass. | Verified in disposable kind; production migration not performed | 0502e78 |
| QA-022 | Worker scheduling | Cron jobs claimed UTC in logs but inherited the host timezone. | Medium | P2 | Set timezone=UTC explicitly on both cron registrations. | Verified | 2547755 |
| QA-023 | Authentication throttling | Outside test mode the sixth login attempt returned 500. The limiter returned an object that the global handler did not recognize as an API error. | Medium | P2 | Return a typed 429 rate-limit error from the limiter. | Verified | 2547755 |
| QA-024 | Compose defaults | Production Compose overrode file-provided JWT credentials with a known fallback and enabled the demo account with a shared default password. | High | P1 | Use env_file for JWT/password; disable demo account by default. Production JWT validation enforces required configuration. | Verified with synthetic Compose config and production containers | 0502e78 |
| QA-025 | Docker build context | Original ignore rules included nested .env and .aws canaries in an actual Docker build. | High | P1 | Exclude nested environment files, credential/agent directories and audit artifacts. | Verified in follow-up | a1be7eb |
| QA-026 | Text contrast | Axe found 35 text nodes below required contrast across seven of eight scanned pages. | Medium | P2 | Increase subdued text opacity while retaining the existing theme. | Verified in follow-up | f786cd3 |
| QA-027 | Chart accessibility | The SVG had role=img while containing focusable interactive points; axe reported nested-interactive. | Medium | P2 | Use a labeled group for the interactive chart and support Enter/Space on data points. | Verified in follow-up | f786cd3 |
| QA-028 | Readiness/liveness | A missing database returned HTTP 200 degraded; no independent liveness route existed. Both new regression cases failed. | High | P1 | Return 503 from readiness when the database is unavailable; add /api/v1/health/live and point Kubernetes liveness at it. | Verified in follow-up | a1be7eb |
| QA-029 | MongoDB readiness | The pod was marked ready while mongosh still received connection refused. | Medium | P2 | Require a successful database ping before the pod is ready. | Verified in follow-up | a1be7eb |
| QA-030 | OpenAPI contract | The existing specification had duplicate description/responses keys and a response block attached to the wrong operation. | Medium | P2 | Remove duplicate keys and restore the text-resource creation response to its operation; document health statuses. | Verified in follow-up | a1be7eb |
| QA-031 | Subject/resource selection | Delayed requests overwrite a newer subject selection; effects accept stale success/error/loading updates. | Medium | P2 | Ignore superseded effects and clear old results; bind uploads to the selected subject until refresh completes. | Verified in three browser engines | 864c904 |
| QA-032 | Session recovery | Refresh 503 is converted to expired-session 401 and deletes credentials; startup restoration also clears on transient failures. | Medium | P2 | Preserve transient failures and their status, retain credentials, and offer an explicit startup retry before authenticating. | Verified with outage/throttle/malformed/network fixtures and startup recovery | 864c904 |
| QA-033 | Refresh lifecycle | A delayed successful refresh restores tokens after logout; old responses can overwrite or clear a newer login. | High | P1 | Bind pending refresh/storage writes to their initiating session and clear local logout state immediately. | Verified across three engines, including invalid rejection and refresh coalescing controls | 864c904 |
| QA-034 | Voice evaluation | Editing the transcript does not change the evaluated answer; the client omits it and service overwrites supplied text. | Medium | P2 | Send and persist confirmed wording after existing STT validation; trim active practice input. | Verified via real browser recording and two API regressions | be76c81 |
| QA-035 | New topic subject dropdown | The datalist filters suggestions by the current input, hiding other saved subjects. | Low | P3 | Use a fully populated native select with an explicit label and an Add a new subject option. | Verified: 13/13 cases in each of Chrome, Firefox and WebKit; local frontend updated | e38d1dc |
| QA-036 | Subject choices / resource association | Built-in defaults, cached notes and arbitrary URL values appeared as subject choices without confirming they were saved by this user. | Medium | P2 | Populate from the authenticated subject list only; validate URL selection, handle empty/failure states, keep intentional new-subject entry separate. Verify attachment subject association. | Verified: 42 browser executions and 1 targeted API case; frontend updated locally | 5e4158c |
| QA-037 | Retention graph presentation | Historical H/V steps, carry-forward and empty leading dates obscure the trend and differ from the supplied line-chart reference. | Low | P3 | Bounded smooth blue connectors, dense orange estimates, outlined markers, light canvas and active date domain; preserve real gaps/timestamps and sparse history. | Verified: 15 frontend tests, 62 browser checks, zero scanned accessibility violations; local web updated | aa1c69c |
| QA-038 | Revision history timing | Completed-test snapshots used a later wall-clock time than the immutable review anchor; reproduced differences were 7 ms and 69 ms. | Low | P3 | Persist the original completion timestamp; expose selected post-review aggregate checkpoints equal to the orange event, preserving raw grades. | Verified: timestamp regressions, aggregate/forecast API cases and live browser quiz/tab checks; full 167-case API regression passes | 1b8ed8e |
| QA-039 | Retention graph history | Chart excluded saved snapshot points from its markers/time domain, hiding earlier readings when model tracking was new. | Medium | P2 | Restore outlined historical blue dots at original dates, preserve zero values and prefer filled revision checkpoints at matching timestamps. | Verified: 23 frontend tests, 68 browser checks and actual four-reading local acceptance | 6e478fb |

## Detailed reproductions, expected outcomes and retesting

### QA-039 — missing earlier graph readings

With older RetentionSnapshot readings and newly activated modeled tracking, open Analytics: the plot previously started near now and showed only the forecast, while older scores existed solely in the table. Expected: plot the saved earlier readings and include their dates in the selected timeline. Root cause: chart marker/domain inputs omitted `data.points` after switching blue to revision checkpoints. The fix restores saved readings as outlined blue dots, keeping filled modeled checkpoints separate and prioritizing them at matching timestamps. Raw table values remain unchanged; absent historical estimates are not fabricated. CHART-05 covers the supplied 35/13/0/38 fixture, date positions, zero focus, mobile overflow, period limits and history without a model; CHART-01 checks deduplication. [Results and deployed four-reading verification](artifacts/retention/history-timeline/README.md). Verified in `6e478fb`.

### QA-038 — align saved revision checkpoints

Complete either a saved quiz or an individual evaluation and compare the immutable review event with its Completed test snapshot. Previously the snapshot used a later `new Date()`, producing different x coordinates for the same completion. Expected: use the original completion timestamp on first save and retries. The fix passes the original review/evaluation timestamp to `recordRetention` and computes its state at that timestamp. New revision checkpoints derive from the selected orange post-review aggregate, rather than changing historical raw last-test averages. [Failing timestamp evidence, passing regressions, aggregate example, forecasts and browser checks](artifacts/retention/revision-series/README.md). Status: verified in `1b8ed8e`; web visualization/refresh in `fd771bc`.

### QA-037 — reference-style retention chart

Reproduce on analytics with several recorded readings and recently activated estimated tracking: historical snapshots appear as a dashed staircase, while the current estimate is compressed into the far edge of an oversized date window. Expected: clear solid lines and outlined points like the supplied reference, preserving genuine timestamps and gaps. Root cause: H/V historical path construction, carrying snapshots through unobserved time and retaining empty leading dates. Scope is presentation; scores/model/scheduling remain unchanged. The fix uses bounded cubic recorded connectors, existing dense estimate samples and the active data range, with visible keyboard focus and original prior-reading timestamps in the table. CHART-01–03, the 15 pure frontend cases and existing MEM-01–03 verify the change in three browser engines. [Results, screenshots, limits and local deployment verification](artifacts/retention/chart-refinement/README.md). Status: verified, source commit `aa1c69c`.

### QA-001: Billing/webhooks

**Severity:** High. **Status:** Verified. **Commit:** `9534b8b`.

**Preconditions and reproduction/root cause:** POST an unsigned subscription status update; baseline returned 200 and accepted it. No signature verification guarded the handler.

**Expected behavior and fix:** Reject all events with 503 until genuine Stripe raw-body signature verification is implemented. Stripe checkout was already an unimplemented adapter.

**Verification/evidence:** audit-security QA-001; reproductions.txt. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-002: Authentication

**Severity:** High. **Status:** Verified. **Commit:** `9534b8b`.

**Preconditions and reproduction/root cause:** Send eight parallel refreshes with the same token; all eight returned 200. Read and revoke were separate operations.

**Expected behavior and fix:** Consume the unrevoked, unexpired refresh token with one atomic find-and-update.

**Verification/evidence:** audit-security QA-002; reproductions.txt. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-003: API validation

**Severity:** Medium. **Status:** Verified. **Commit:** `9534b8b`.

**Preconditions and reproduction/root cause:** Malformed note, evaluation, important-date and notification IDs returned 500. ID helpers threw generic errors.

**Expected behavior and fix:** Return typed 400 errors across the six public ID converters. Valid foreign identifiers still follow ownership checks.

**Verification/evidence:** four parameterized audit-security QA-003 cases. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-004: Credential logging

**Severity:** High. **Status:** Verified. **Commit:** `9534b8b + 2547755`.

**Preconditions and reproduction/root cause:** Provider rejection bodies reached logs/errors; the database connection logger printed its full URI. Bodies and URIs may contain credentials.

**Expected behavior and fix:** Keep status codes while removing upstream response bodies and database URI from logs and exceptions.

**Verification/evidence:** audit-security QA-004; audit-workflows QA-004; DB logger source inspection. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-005: Password registration

**Severity:** Medium. **Status:** Verified. **Commit:** `9534b8b`.

**Preconditions and reproduction/root cause:** Register with 37 multibyte characters (74 bytes); baseline accepted it despite bcrypt only using 72 bytes.

**Expected behavior and fix:** Reject registration passwords above 72 UTF-8 bytes; retain existing password hashing behavior.

**Verification/evidence:** audit-security QA-005. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-006: Test tooling

**Severity:** Medium. **Status:** Verified. **Commit:** `7eb3657`.

**Preconditions and reproduction/root cause:** Run root npm test with JSON reporter options; npm consumed options and no JSON report appeared.

**Expected behavior and fix:** Forward root arguments with the workspace separator.

**Verification/evidence:** final-tests.json emitted by root npm test. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-007: Production configuration

**Severity:** High. **Status:** Verified. **Commit:** `9534b8b`.

**Preconditions and reproduction/root cause:** Production configuration accepted the known development signing secret or a short custom secret.

**Expected behavior and fix:** Reject production secrets below 32 characters and the development default. Operators must supply a unique secret.

**Verification/evidence:** audit-security QA-007 schema assertions. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-008: Production payments

**Severity:** High. **Status:** Verified. **Commit:** `9534b8b`.

**Preconditions and reproduction/root cause:** The production provider factory selected the mock provider, which grants paid access without actual payment.

**Expected behavior and fix:** Refuse mock payment operations in production with PAYMENT_NOT_CONFIGURED. Real billing remains unavailable until integrated.

**Verification/evidence:** audit-security QA-008. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-009: Notifications

**Severity:** Medium. **Status:** Verified. **Commit:** `9534b8b`.

**Preconditions and reproduction/root cause:** At India/US midnight boundaries reminders selected notes using the UTC day, disagreeing with the student calendar.

**Expected behavior and fix:** Filter candidate due notes against each user timezone.

**Verification/evidence:** two audit-security QA-009 timezone cases. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-010: Dependencies

**Severity:** High. **Status:** Verified. **Commit:** `7eb3657`.

**Preconditions and reproduction/root cause:** npm audit reported 15 affected dependency entries: 4 critical, 7 high, 3 moderate and 1 low, including development tooling. This does not mean 15 exploitable production paths.

**Expected behavior and fix:** Apply compatible lockfile patches; upgrade Zod to 4.6.7 and pin matching Vitest/coverage 4.1.12. npm 11 resolved an npm 10 internal peer-resolution crash.

**Verification/evidence:** baseline-security.json, final-security.json, lockfile-validation.txt and full regressions. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-011: Login accessibility

**Severity:** Low. **Status:** Verified. **Commit:** `2547755`.

**Preconditions and reproduction/root cause:** Browser label queries found zero email/password controls because labels had no association.

**Expected behavior and fix:** Associate labels/inputs, add password-toggle accessible name, autocomplete and required fields.

**Verification/evidence:** browser UI-01 keyboard and label checks. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-012: Topic attachments

**Severity:** High. **Status:** Verified. **Commit:** `2547755`.

**Preconditions and reproduction/root cause:** Choose a file and save a new topic; the materials endpoint returned an empty list. Only a text representation or filename was saved.

**Expected behavior and fix:** Upload the selected file after topic creation. Keep the saved topic ID for in-form retries, and freeze saved fields to prevent misleading edits.

**Verification/evidence:** browser UI-03 and UI-10; baseline browser failure retained. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-013: Spotlight lifecycle

**Severity:** Low. **Status:** Verified in follow-up: 30/30 listeners removed. **Commit:** `2547755`.

**Preconditions and reproduction/root cause:** Cleanup created new anonymous functions instead of removing registered enter/leave listeners. Repeated mounts accumulate handlers.

**Expected behavior and fix:** Register and remove the same function references.

**Initial verification/evidence (superseded by follow-up below):** source diff and builds; no instrumented component lifecycle test. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

Follow-up verification: see [the additional execution report](FURTHER_TESTING_REPORT.md).

### QA-014: Calendar PATCH compatibility

**Severity:** Medium. **Status:** Verified. **Commit:** `7eb3657`.

**Preconditions and reproduction/root cause:** After the Zod 4 upgrade, parsing a title-only deadline edit inserted priority=medium, overwriting high priority. This was introduced during the audit and corrected before closure.

**Expected behavior and fix:** Give PATCH priority an explicitly optional schema without the create default.

**Verification/evidence:** audit-security QA-014 checks preservation and empty-body rejection. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-015: OpenAPI runtime asset

**Severity:** Medium. **Status:** Verified. **Commit:** `2547755`.

**Preconditions and reproduction/root cause:** Change working directory before requesting OpenAPI; the spec path used cwd and failed outside apps/api.

**Expected behavior and fix:** Resolve the runtime asset relative to the source/compiled module.

**Verification/evidence:** audit-security QA-015. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-016: Speech provider errors

**Severity:** Medium. **Status:** Verified. **Commit:** `2547755`.

**Preconditions and reproduction/root cause:** A successful HTTP response containing malformed JSON, null or numeric text caused untyped parsing/type errors.

**Expected behavior and fix:** Validate JSON shape and return a typed provider failure; preserve the empty-transcript error for blank strings.

**Verification/evidence:** three audit-security QA-016 cases. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-017: Semantic search

**Severity:** High. **Status:** Verified. **Commit:** `2547755`.

**Preconditions and reproduction/root cause:** Query indexed persisted notes with a positive matching embedding; result serialization returned 500 because object spread removed Mongoose document accessors.

**Expected behavior and fix:** Rank wrappers containing the original document and serialize that document.

**Verification/evidence:** audit-workflows QA-017; search-reproduction.json. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-018: Session restoration

**Severity:** High. **Status:** Verified. **Commit:** `2547755`.

**Preconditions and reproduction/root cause:** Delay auth/me by 500 ms and navigate directly to a protected route; it redirected before saved authentication was restored.

**Expected behavior and fix:** Keep route rendering behind the existing auth loading state.

**Verification/evidence:** browser UI-09 and browser-slow-restore.json. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-019: Development host validation

**Severity:** Medium. **Status:** Verified. **Commit:** `2547755`.

**Preconditions and reproduction/root cause:** The Vite server and preview configuration explicitly permitted all Host headers.

**Expected behavior and fix:** Use Vite default host validation. The first new probe used fetch, which did not transmit the custom Host as intended; the corrected native HTTP probe verifies actual rejection.

**Verification/evidence:** browser SEC-01 sends native HTTP Host and expects 403. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-020: CI deployment

**Severity:** High. **Status:** Partial: real Jenkins/registry acceptance pending. **Commit:** `0502e78`.

**Preconditions and reproduction/root cause:** Main builds images tagged with its build number and deploys those tags, but only develop published images.

**Expected behavior and fix:** Publish images for main and develop before deployment.

**Verification/evidence:** Jenkins stage/condition review; no Jenkins controller available. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

Follow-up verification: see [the additional execution report](FURTHER_TESTING_REPORT.md).

### QA-021: Database deployment

**Severity:** High. **Status:** Verified in disposable kind; production migration not performed. **Commit:** `0502e78`.

**Preconditions and reproduction/root cause:** MongoDB data was mounted through emptyDir, so pod recreation discarded persisted application state.

**Expected behavior and fix:** Declare a 10 GiB PVC and use a Recreate deployment strategy for a single MongoDB volume. Requires a working default StorageClass.

**Initial verification/evidence (superseded by follow-up below):** manifest review; Docker daemon absent; no isolated Kubernetes cluster. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

Follow-up verification: see [the additional execution report](FURTHER_TESTING_REPORT.md).

### QA-022: Worker scheduling

**Severity:** Medium. **Status:** Verified. **Commit:** `2547755`.

**Preconditions and reproduction/root cause:** Cron jobs claimed UTC in logs but inherited the host timezone.

**Expected behavior and fix:** Set timezone=UTC explicitly on both cron registrations.

**Verification/evidence:** audit-workflows QA-022 checks registration options and stopping both jobs. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-023: Authentication throttling

**Severity:** Medium. **Status:** Verified. **Commit:** `2547755`.

**Preconditions and reproduction/root cause:** Outside test mode the sixth login attempt returned 500. The limiter returned an object that the global handler did not recognize as an API error.

**Expected behavior and fix:** Return a typed 429 rate-limit error from the limiter.

**Verification/evidence:** audit-workflows QA-AUTH-01; workflow-retest.json retains the initial 500 failure. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

### QA-024: Compose defaults

**Severity:** High. **Status:** Verified with synthetic Compose config and production containers. **Commit:** `0502e78`.

**Preconditions and reproduction/root cause:** Production Compose overrode file-provided JWT credentials with a known fallback and enabled the demo account with a shared default password.

**Expected behavior and fix:** Use env_file for JWT/password; disable demo account by default. Production JWT validation enforces required configuration.

**Initial verification/evidence (superseded by follow-up below):** docker compose config --quiet passes; actual container startup unavailable. Executable cases and inputs are linked in [the case register](artifacts/qa/test-case-register.md). Source paths are listed in [changed files](artifacts/qa/changed-files.txt).

Follow-up verification: see [the additional execution report](FURTHER_TESTING_REPORT.md).

## Remaining findings and rollout constraints

- **QA-013:** Follow-up instrumentation confirms 30 listeners removed across ten mounts, with none remaining. This verifies the handler lifecycle, not a general heap-leak audit.
- **QA-020/021/024:** Containers, synthetic Compose security, and local Kubernetes persistence/rollout now pass. Real Jenkins/registry publishing remains unverified. **Back up and migrate existing MongoDB data before applying the PVC change**; a new claim does not automatically migrate an existing emptyDir. Configure a StorageClass, backups and restore tests. Supply a unique JWT secret through `apps/api/.env`/deployment secrets. Explicit demo enablement also requires its own configured password.
- Real Stripe payment and signature verification are still not implemented; production billing fails closed rather than granting free paid access. Email provider is also a mock; these are existing missing integrations, not completed integrations.
- Auth throttling uses an in-process IP store; production proxy trust and multi-instance throttling must be configured and tested for the intended topology. In-memory request buckets and optional evaluation queue do not provide distributed guarantees. The queue is not enabled in the tested synchronous flow.
- 51 React lint warnings remain (effect/state, refs, fast-refresh exports and legacy screen warnings). Broad React refactoring was avoided without reproduced failures; no warnings or assertions were disabled.
- Semantic retrieval coverage tests matching indexed notes, not live embedding quality. PDF/DOCX/image extraction and remote OCR require a representative fixture corpus and provider acceptance. Upload retry is verified in the same form session; a refresh does not persist that form's temporary ID.
- Local storage tokens remain exposed to successful script injection. No raw HTML insertion was found in the source scan, but this does not replace a full application penetration test or token-storage design review.

## Evidence and interpretation

See [TESTING_REPORT.md](TESTING_REPORT.md), [AUDIT_PROGRESS.md](AUDIT_PROGRESS.md), [test cases](artifacts/qa/test-case-register.md), and [artifact index](artifacts/qa/README.md). Mocked provider tests establish application contracts, not correctness of live AI judgments, recognition, OCR, charging or delivery. Local HTTP timing cannot establish production capacity.

**Production assessment: Requires Further Testing.** The verified local flows are improved and regressions pass. Local containers, persistence/rollout, three browser engines, a bounded load run and five live AI adapter checks now pass. Real CI publishing, unimplemented Stripe/email, cloud storage account permissions and manual hardware/accessibility acceptance remain release gates. No claim of complete security or production readiness is made.

## Findings from further testing

### QA-025: Docker build context

Severity: **High**. Priority: **P1**. Status: **Verified locally**. Commit: `a1be7eb`.

Reproduction/root cause: Original ignore rules included nested .env and .aws canaries in an actual Docker build.

Expected behavior/fix: Exclude nested environment files, credential/agent directories and audit artifacts.

Evidence: CTX-01; before=true/true, after=false/false. Reproducible tools and raw results are indexed in [the follow-up report](FURTHER_TESTING_REPORT.md).

### QA-026: Text contrast

Severity: **Medium**. Priority: **P2**. Status: **Verified locally**. Commit: `f786cd3`.

Reproduction/root cause: Axe found 35 text nodes below required contrast across seven of eight scanned pages.

Expected behavior/fix: Increase subdued text opacity while retaining the existing theme.

Evidence: A11Y-01: zero A/AA rule violations on eight scanned pages. Reproducible tools and raw results are indexed in [the follow-up report](FURTHER_TESTING_REPORT.md).

### QA-027: Chart accessibility

Severity: **Medium**. Priority: **P2**. Status: **Verified locally**. Commit: `f786cd3`.

Reproduction/root cause: The SVG had role=img while containing focusable interactive points; axe reported nested-interactive.

Expected behavior/fix: Use a labeled group for the interactive chart and support Enter/Space on data points.

Evidence: A11Y-01: nested-interactive no longer reported. Reproducible tools and raw results are indexed in [the follow-up report](FURTHER_TESTING_REPORT.md).

### QA-028: Readiness/liveness

Severity: **High**. Priority: **P1**. Status: **Verified locally**. Commit: `a1be7eb`.

Reproduction/root cause: A missing database returned HTTP 200 degraded; no independent liveness route existed. Both new regression cases failed.

Expected behavior/fix: Return 503 from readiness when the database is unavailable; add /api/v1/health/live and point Kubernetes liveness at it.

Evidence: Two API regressions; CTR-07; K8S-05 outage and recovery. Reproducible tools and raw results are indexed in [the follow-up report](FURTHER_TESTING_REPORT.md).

### QA-029: MongoDB readiness

Severity: **Medium**. Priority: **P2**. Status: **Verified locally**. Commit: `a1be7eb`.

Reproduction/root cause: The pod was marked ready while mongosh still received connection refused.

Expected behavior/fix: Require a successful database ping before the pod is ready.

Evidence: Initial K8S-02 failure; K8S-01 through K8S-05 now pass. Reproducible tools and raw results are indexed in [the follow-up report](FURTHER_TESTING_REPORT.md).

### QA-030: OpenAPI contract

Severity: **Medium**. Priority: **P2**. Status: **Verified locally**. Commit: `a1be7eb`.

Reproduction/root cause: The existing specification had duplicate description/responses keys and a response block attached to the wrong operation.

Expected behavior/fix: Remove duplicate keys and restore the text-resource creation response to its operation; document health statuses.

Evidence: SPEC-01: parses with unique keys; all 52 documented operations define responses. Reproducible tools and raw results are indexed in [the follow-up report](FURTHER_TESTING_REPORT.md).

## Deep continuation details: QA-031–034

The [deep testing report](DEEP_TESTING_REPORT.md#reproductions-fixes-and-retests) records preconditions, actual/expected behavior, root causes, fixes, commit references and retests for each additional finding. Before-fix evidence includes stale topics/resources, temporary auth outage, late refresh after logout, and an actual recorder/editor evaluation mismatch. The final matrix contains 149 API tests and 64 browser case/environment results, all passing; this does not include unexecuted external/manual release gates. [Reconciled case register](artifacts/qa/deep/case-register.md).

QA-031 ignores stale successful and failed selection requests; stale data is removed while the new selection loads. QA-032 preserves credentials on service/network failure without trusting cached identity and offers retry. QA-033 prevents obsolete refresh responses from restoring logout state or overwriting a newer account, while valid parallel requests still share one refresh and genuine rejection clears credentials. QA-034 preserves learner edits in provider input, returned results and saved evaluation while retaining invalid-audio refusal.

The existing localhost containers still run older images; they were observed read-only and were not replaced. Source fixes and QA image builds are local. QA-020 and the remaining target-environment/manual acceptance gates remain open as documented.

## Focused subject selection fix: QA-035

The December 8 user-reported selection issue is repaired and deployed to the local frontend. [Reproduction, behavior, 39 passing browser cases, retained method failures and deployment verification](artifacts/qa/subject-dropdown/README.md). The API and database containers were not recreated or changed; no remote publication occurred. Earlier API/deep-suite results remain historical and were not counted as new executions.

## User correction: QA-036

The prior dropdown retained example/default subjects. It now displays only names returned by the authenticated subject endpoint; unrecognized URL values do not become options. Loading failure does not supply fallback subjects. [Owned-subject and upload verification](artifacts/qa/owned-subjects/README.md) confirms new/existing subject attachments persist under the selected subject and appear in that subject’s Resources view, with cross-subject and other-user checks. Backend upload behavior was already correct and was retained. Only the local frontend was updated; existing data and API/database containers are unchanged.
