# Further testing and release acceptance

**Historical follow-up snapshot:** the later [deep continuation](DEEP_TESTING_REPORT.md) supersedes the current source/test/finding totals below. Its remaining target-environment acceptance gates still apply.

Completed 2026-12-06 11:41 IST on `audit/full-project-qa`, continuing the existing audit. All changes remain local. Initial audit: [TESTING_REPORT.md](TESTING_REPORT.md); current defect register: [QA_AUDIT_REPORT.md](QA_AUDIT_REPORT.md).

## Outcome

The locally feasible follow-up is complete: **147 API tests**, **38 browser case executions** across three engines, **five live AI adapter checks**, **nine container/storage/load checks**, and **five local Kubernetes checks** pass. Additional Compose, Docker-context, image-packaging and specification checks pass. **30 findings are recorded; 29 are verified in scope. QA-020 requires real CI/registry acceptance.**

**Release assessment: Requires Further Testing in the target production environment.** This is no longer blocked by an unavailable local Docker engine or missing test browser engines. Remaining release gates are listed below; no production data or deployments were touched.

## Execution matrix and evidence

| Area | Result | What actually ran | Evidence |
|---|---|---|---|
| Full API regression | 147/147; 28 files | Original 145 plus two readiness/liveness regressions; ephemeral MongoDB | [api-final.json](artifacts/qa/further/api-final.json) |
| Chrome | 14/14 cases | Existing workflows plus lifecycle and automated accessibility checks | [chromium.json](artifacts/qa/further/chromium.json) |
| Firefox 159.0 | 12/12 | Register, attachment/retry, quiz/resume, route loading, mobile layout, delayed auth, logout, Host rejection, HTTP timing | [firefox.json](artifacts/qa/further/firefox.json) |
| WebKit 27.2 | 12/12 | Same cases, including fully loaded mobile content and uncaught-error assertions | [webkit.json](artifacts/qa/further/webkit.json) |
| Spotlight lifecycle | Pass | Ten actual React mounts/unmounts; 30 listeners added, 30 removed, zero retained | Chrome LIFE-01 measurement row |
| Automated accessibility | Pass after fixes | Axe WCAG 2 A/AA and 2.1 A/AA rules on eight pages; zero violations in final scan | [accessibility.json](artifacts/qa/further/accessibility.json) |
| Live adapters | 5/5 | Configured LLM evaluation, 1536-dimensional embedding, recognition of macOS synthesized English speech, image OCR and image-only PDF OCR | [live services](artifacts/qa/further/live-services.json), [vision](artifacts/qa/further/live-vision.json) |
| Production images | Both build | Node 20 Alpine API and nginx web image; non-root API, SPA assets, API proxy, final spec hash | Docker build logs and [image-spec.json](artifacts/qa/further/image-spec.json) |
| Production API behavior | Pass | Two real API containers sharing isolated MongoDB; ownership, authentication, safe payment/demo configuration | [container-results.json](artifacts/qa/further/container-results.json) |
| Distributed finalization | Pass | Quiz answers sent through two API containers, concurrent last-answer submission and retry; practiceCount remains one | CTR-04 |
| Bounded load | Pass | 3662 authenticated mixed reads over 60.12 seconds; concurrency ten, two replicas; all HTTP 200 | LOAD-01 |
| Database outage | Pass | Stop only the QA MongoDB; readiness=503, liveness=200; recovery checked | CTR-07 |
| S3 storage adapter | Pass against emulator | Actual SDK/adapter HTTP create/read/delete of audio and resources against local Adobe S3Mock | S3-01; cloud permissions remain unverified |
| Kubernetes persistence | Pass | Actual 10Gi PVC in disposable kind cluster; seed data survives pod replacement; mongodump restores into a separate synthetic database | [kubernetes-results.json](artifacts/qa/further/kubernetes-results.json) |
| Kubernetes rollout/probes | Pass | API/web manifests with local-image overrides and generated secret; proxy health=200; DB outage removes readiness without restart, then recovers | K8S-04/05 |
| Compose defaults | Pass | Actual Compose file resolved against a temporary synthetic env_file; JWT preserved, demo disabled, no shared demo password | [compose-security.json](artifacts/qa/further/compose-security.json) |
| Docker context | Pass | Synthetic nested .env/.aws canaries were included before the fix and excluded afterward in real builds | [docker-context.json](artifacts/qa/further/docker-context.json) |
| OpenAPI | Pass within checked scope | YAML has unique keys; all 52 documented operations have responses | [spec.json](artifacts/qa/further/spec.json) |
| Image publication | Blocked | A disposable registry is reachable from the host but Docker's daemon cannot connect to its host-loopback address; no external registry push attempted | [registry.json](artifacts/qa/further/registry.json) |
| Native build/type/lint | Pass | Both production builds and type checking; lint retains 51 warnings | build.txt, lint.txt |

The browser harness uses a local AI HTTP fixture. Live adapter checks are separate, unmocked requests with synthetic educational material and generated audio. These results do not establish model accuracy on a real course corpus, noisy microphone quality, handwriting OCR quality, or every provider outage mode. Chrome is the installed application; Playwright WebKit is not a real Safari/iOS device.

## Defects found and repaired

| ID | Severity | Reproduction | Fix and retest | Commit |
|---|---|---|---|---|
| QA-025: Docker build context | High | Original ignore rules included nested .env and .aws canaries in an actual Docker build. | Exclude nested environment files, credential/agent directories and audit artifacts. CTX-01; before=true/true, after=false/false. | a1be7eb |
| QA-026: Text contrast | Medium | Axe found 35 text nodes below required contrast across seven of eight scanned pages. | Increase subdued text opacity while retaining the existing theme. A11Y-01: zero A/AA rule violations on eight scanned pages. | f786cd3 |
| QA-027: Chart accessibility | Medium | The SVG had role=img while containing focusable interactive points; axe reported nested-interactive. | Use a labeled group for the interactive chart and support Enter/Space on data points. A11Y-01: nested-interactive no longer reported. | f786cd3 |
| QA-028: Readiness/liveness | High | A missing database returned HTTP 200 degraded; no independent liveness route existed. Both new regression cases failed. | Return 503 from readiness when the database is unavailable; add /api/v1/health/live and point Kubernetes liveness at it. Two API regressions; CTR-07; K8S-05 outage and recovery. | a1be7eb |
| QA-029: MongoDB readiness | Medium | The pod was marked ready while mongosh still received connection refused. | Require a successful database ping before the pod is ready. Initial K8S-02 failure; K8S-01 through K8S-05 now pass. | a1be7eb |
| QA-030: OpenAPI contract | Medium | The existing specification had duplicate description/responses keys and a response block attached to the wrong operation. | Remove duplicate keys and restore the text-resource creation response to its operation; document health statuses. SPEC-01: parses with unique keys; all 52 documented operations define responses. | a1be7eb |

Previously pending QA-013, QA-021 and QA-024 now have runtime/configuration evidence. QA-020 remains partially verified: builds and local rollouts work, but real Jenkins branch conditions, authentication, image publishing and target-cluster rollout have not been executed together.

The context fix prevents future credential inclusion; it does not erase earlier build caches. Only synthetic canaries were used to prove the before/after behavior. No actual credential content is retained in the evidence.

## Before/after measurements

| Metric | Before follow-up | After follow-up | Interpretation |
|---|---|---|---|
| API tests | 145/145 | 147/147 | Two deployment regressions added; original assertions retained |
| Browser engines | Chrome only | Chrome, Firefox, WebKit | Same core workflows; engine-specific executions counted separately |
| Accessibility | Labels/basic keyboard only | Zero automated violations on eight scanned pages | Initial scan had 35 contrast nodes plus nested-interactive; not a manual WCAG certification |
| Listener cleanup | Static inspection | 30 additions/30 removals; zero remaining | Actual component lifecycle verified |
| Docker/Kubernetes | Mostly static | Actual builds, startup, PVC replacement, backup/restore and outage recovery pass | Target production environment still needs acceptance |
| Live provider capability | Mock/fixture only | Five synthetic live checks pass | Small capability sample, not quality/scale assurance |
| API line coverage | 72.22% | 72.28% (1810/2504) | API source only |
| Statement coverage | 70.36% | 70.43% | Same inclusion policy |
| Branch coverage | 57.19% | 57.51% | Significant untested branches remain |
| Function coverage | 78.35% | 78.57% | Does not cover frontend component lines |
| Lint warnings | 51 | 51 | No suppression or broad refactoring |
| Local load | 30 sequential health calls | 3662 authenticated mixed reads, concurrency 10 | Different workloads; no speed improvement claimed |

Load p50=10.83 ms, p95=31.02 ms, all 3662 responses=200. Throughput=3662/(60120/1000)=60.91 requests/s. The chosen **local smoke acceptance** was zero errors and p95 below 1,000 ms; this is not a product SLO or production capacity estimate. The run was capped at 60 seconds and 5,000 requests. No sustained multi-hour soak or true multi-host benchmark was performed.

Counting: 208 passing defined case/environment executions, one blocked registry execution, zero final failures. Pass rate among executed pass/fail cases=208/208×100=100%; completion among these 209 defined executions=208/209×100=99.52%. Retests, raw listener measurement rows, builds and lint are not counted again. Original API cases are included once in the current 147, not added to 147. Broader manual/unimplemented acceptance families are listed separately and are not hidden in this denominator. [Case register](artifacts/qa/further/case-register.md).

## Test method issues separated from product defects

- WebKit initially observed a canceled lazy-module import when the test navigated away immediately after the URL changed. It also checked fields before hydration. Tests now wait for the actual dashboard/route content and settled requests. No browser errors are filtered or assertions weakened; all three engines pass afterward.
- The original load script requested `/analytics/summary`; the registered endpoint is `/dashboard/summary`. Its 404 was a test routing error. The corrected endpoint and actual response bodies were used for the passing load runs.
- DockerHub and Quay MinIO image pulls were unavailable. Adobe S3Mock replaced that test infrastructure; external S3 correctness is not inferred from it.
- A local registry publication attempt failed at Docker-daemon network connectivity. No global insecure-registry/trust settings were changed to force it through.
- The initial MongoDB premature-ready failure was a deployment defect, not a PVC data-loss failure. Adding the readiness probe made rollout readiness correspond to a successful database ping.

## Reproduction commands and environment

Additional tooling: Playwright 1.65.2, axe-core 4.14.1, YAML 2.9.1; kind v0.33.0. Browser/tool packages were installed outside the repository. The kind binary checksum was verified. The cluster used only `/tmp/mindecho-qa-kubeconfig` and context `kind-mindecho-qa-further`; the default user kube context was not used.

```sh
npm install --prefix /tmp/mindecho-qa-browser --no-package-lock playwright axe-core
node /tmp/mindecho-qa-browser/node_modules/playwright/cli.js install firefox webkit
npm install --prefix /tmp/mindecho-qa-infra --no-package-lock yaml
npm test -- --coverage --reporter=json --outputFile=../../artifacts/qa/further/api-final.json --coverage.reportsDirectory=../../artifacts/qa/further/coverage
QA_BROWSER=firefox QA_BROWSER_OUTPUT=artifacts/qa/further/firefox.json node --import tsx scripts/qa/browser-smoke.mjs
QA_BROWSER=webkit QA_BROWSER_OUTPUT=artifacts/qa/further/webkit.json node --import tsx scripts/qa/browser-smoke.mjs
QA_EXTRA_CHECKS=true QA_BROWSER_OUTPUT=artifacts/qa/further/chromium.json node --import tsx scripts/qa/browser-smoke.mjs
docker build -f Dockerfile.api -t mindecho-qa-api:local .
docker build -f Dockerfile.web -t mindecho-qa-web:local .
QA_SOAK_MS=60000 node --import tsx scripts/qa/container-smoke.mjs
node scripts/qa/compose-security.mjs
node scripts/qa/docker-context.mjs
node scripts/qa/validate-spec.mjs
```

Live helpers `live-services.mjs` and `live-vision.mjs` read configured credentials, make paid-provider requests, use synthetic data and save sanitized results. Do not run them as part of an ordinary offline regression command. Kubernetes smoke testing requires first recreating the disposable named cluster and its explicit kubeconfig; it intentionally replaces QA pods and temporarily scales QA MongoDB to zero. Never point it at another context. See script headers and [artifact index](artifacts/qa/further/README.md).

## Remaining release gates

1. **Actual Jenkins and registry:** execute the pipeline in an authorized CI sandbox with trusted registry connectivity and correct credentials, and verify target-cluster rollout. Local build/rollout success does not verify production publishing. QA-020 stays open for runtime acceptance.
2. **Unimplemented integrations:** Stripe checkout/signature handling and email delivery are not implemented by the repository. Their production success paths cannot be tested as working features; safe refusal/mock boundaries were tested.
3. **Cloud S3 permissions/configuration:** the adapter passed local HTTP emulator tests. No existing external bucket was written to. IAM, TLS, encryption and account-specific behavior need a designated sandbox bucket.
4. **Human/device acceptance:** actual microphone capture, Safari/iOS/Android hardware, assistive technology and screen-reader operation require those environments. A synthesized WAV, WebKit and narrow viewport are useful tests but not substitutes.
5. **Production quality/capacity:** representative educational/scan/audio samples, realistic data size, long soak, multi-host throttling and proxy configuration, backup/restore procedures and production data migration must be accepted by the operator. Inactive legacy screens remain outside active-route E2E coverage.

No remote source branch or project image registry was updated. The disposable cluster and QA containers/networks were removed; local test images and downloaded tooling remain cached for review/reuse. Production MongoDB data was not accessed or migrated.

References: [kind quick start](https://kind.sigs.k8s.io/docs/user/quick-start/), [Adobe S3Mock](https://github.com/adobe/S3Mock), [Docker Desktop networking](https://docs.docker.com/desktop/features/networking). These explain tool setup, not proof of this application's readiness.
