# Follow-up case register

Environment-qualified browser rows are separate executions of the same workflows. The 145 original API cases remain in the initial register; two deployment-health cases were added. Retests and measurement-only rows are not counted again.

| ID / environment | Scenario | Expected | Actual | Status | Evidence |
|---|---|---|---|---|---|
| TC-146 | QA-028: readiness returns 503 when the database is unavailable | Test assertions pass | passed | PASSED | api-final.json |
| TC-147 | QA-028: liveness remains available independently of the database | Test assertions pass | passed | PASSED | api-final.json |
| UI-01 / chromium | UI-01: accessible login controls | Scenario assertions pass | PASS | PASS | chromium.json |
| UI-02 / chromium | UI-02: register through browser | Scenario assertions pass | PASS | PASS | chromium.json |
| UI-03 / chromium | UI-03: topic creation persists chosen attachment | Scenario assertions pass | PASS | PASS | chromium.json |
| UI-04 / chromium | UI-04: three-question quiz, refresh resume, completion and calendar | Scenario assertions pass | PASS | PASS | chromium.json |
| UI-10 / chromium | UI-10: failed attachment upload retries without duplicating the topic | Scenario assertions pass | PASS | PASS | chromium.json |
| UI-05 / chromium | UI-05: all student pages load | Scenario assertions pass | PASS | PASS | chromium.json |
| UI-06 / chromium | UI-06: mobile navigation and horizontal layout | Scenario assertions pass | PASS | PASS | chromium.json |
| UI-09 / chromium | UI-09: slow session restore keeps protected route | Scenario assertions pass | PASS | PASS | chromium.json |
| SEC-01 / chromium | SEC-01: development server rejects unknown hosts | Scenario assertions pass | PASS | PASS | chromium.json |
| LIFE-01 / chromium | LIFE-01: Spotlight removes every listener across repeated mounts | Scenario assertions pass | PASS | PASS | chromium.json |
| A11Y-01 / chromium | A11Y-01: active pages pass automated WCAG A/AA rules | Scenario assertions pass | PASS | PASS | chromium.json |
| UI-07 / chromium | UI-07: logout blocks protected page | Scenario assertions pass | PASS | PASS | chromium.json |
| UI-08 / chromium | UI-08: no uncaught browser errors | Scenario assertions pass | PASS | PASS | chromium.json |
| PERF-01 / chromium | PERF-01: 30 sequential health HTTP requests | Scenario assertions pass | PASS | PASS | chromium.json |
| UI-01 / firefox | UI-01: accessible login controls | Scenario assertions pass | PASS | PASS | firefox.json |
| UI-02 / firefox | UI-02: register through browser | Scenario assertions pass | PASS | PASS | firefox.json |
| UI-03 / firefox | UI-03: topic creation persists chosen attachment | Scenario assertions pass | PASS | PASS | firefox.json |
| UI-04 / firefox | UI-04: three-question quiz, refresh resume, completion and calendar | Scenario assertions pass | PASS | PASS | firefox.json |
| UI-10 / firefox | UI-10: failed attachment upload retries without duplicating the topic | Scenario assertions pass | PASS | PASS | firefox.json |
| UI-05 / firefox | UI-05: all student pages load | Scenario assertions pass | PASS | PASS | firefox.json |
| UI-06 / firefox | UI-06: mobile navigation and horizontal layout | Scenario assertions pass | PASS | PASS | firefox.json |
| UI-09 / firefox | UI-09: slow session restore keeps protected route | Scenario assertions pass | PASS | PASS | firefox.json |
| SEC-01 / firefox | SEC-01: development server rejects unknown hosts | Scenario assertions pass | PASS | PASS | firefox.json |
| UI-07 / firefox | UI-07: logout blocks protected page | Scenario assertions pass | PASS | PASS | firefox.json |
| UI-08 / firefox | UI-08: no uncaught browser errors | Scenario assertions pass | PASS | PASS | firefox.json |
| PERF-01 / firefox | PERF-01: 30 sequential health HTTP requests | Scenario assertions pass | PASS | PASS | firefox.json |
| UI-01 / webkit | UI-01: accessible login controls | Scenario assertions pass | PASS | PASS | webkit.json |
| UI-02 / webkit | UI-02: register through browser | Scenario assertions pass | PASS | PASS | webkit.json |
| UI-03 / webkit | UI-03: topic creation persists chosen attachment | Scenario assertions pass | PASS | PASS | webkit.json |
| UI-04 / webkit | UI-04: three-question quiz, refresh resume, completion and calendar | Scenario assertions pass | PASS | PASS | webkit.json |
| UI-10 / webkit | UI-10: failed attachment upload retries without duplicating the topic | Scenario assertions pass | PASS | PASS | webkit.json |
| UI-05 / webkit | UI-05: all student pages load | Scenario assertions pass | PASS | PASS | webkit.json |
| UI-06 / webkit | UI-06: mobile navigation and horizontal layout | Scenario assertions pass | PASS | PASS | webkit.json |
| UI-09 / webkit | UI-09: slow session restore keeps protected route | Scenario assertions pass | PASS | PASS | webkit.json |
| SEC-01 / webkit | SEC-01: development server rejects unknown hosts | Scenario assertions pass | PASS | PASS | webkit.json |
| UI-07 / webkit | UI-07: logout blocks protected page | Scenario assertions pass | PASS | PASS | webkit.json |
| UI-08 / webkit | UI-08: no uncaught browser errors | Scenario assertions pass | PASS | PASS | webkit.json |
| PERF-01 / webkit | PERF-01: 30 sequential health HTTP requests | Scenario assertions pass | PASS | PASS | webkit.json |
| LIVE-01 / live-services | LIVE-01: configured LLM validates a synthetic correct explanation | Scenario assertions pass | PASS | PASS | live-services.json |
| LIVE-02 / live-services | LIVE-02: configured embedding service returns a finite vector | Scenario assertions pass | PASS | PASS | live-services.json |
| LIVE-03 / live-services | LIVE-03: configured speech service recognizes synthesized audio | Scenario assertions pass | PASS | PASS | live-services.json |
| LIVE-04 / live-vision | LIVE-04: image OCR | Scenario assertions pass | PASS | PASS | live-vision.json |
| LIVE-05 / live-vision | LIVE-05: image-only PDF OCR | Scenario assertions pass | PASS | PASS | live-vision.json |
| CTR-01 / container-results | CTR-01: production API starts with isolated MongoDB and runs as non-root | Scenario assertions pass | PASS | PASS | container-results.json |
| CTR-02 / container-results | CTR-02: production image excludes local environment and agent credentials | Scenario assertions pass | PASS | PASS | container-results.json |
| CTR-03 / container-results | CTR-03: production authentication, access isolation and mock-billing protection | Scenario assertions pass | PASS | PASS | container-results.json |
| CTR-04 / container-results | CTR-04: distributed quiz finalization and retry schedule exactly once | Scenario assertions pass | PASS | PASS | container-results.json |
| CTR-05 / container-results | CTR-05: actual production web image serves SPA and proxies API | Scenario assertions pass | PASS | PASS | container-results.json |
| LOAD-01 / container-results | LOAD-01: authenticated read traffic across two production API replicas | Scenario assertions pass | PASS | PASS | container-results.json |
| CTR-06 / container-results | CTR-06: weak JWT configuration prevents production startup | Scenario assertions pass | PASS | PASS | container-results.json |
| S3-01 / container-results | S3-01: real S3 adapter round-trips audio and resources against isolated S3Mock | Scenario assertions pass | PASS | PASS | container-results.json |
| CTR-07 / container-results | CTR-07: database outage marks readiness unhealthy while process remains live | Scenario assertions pass | PASS | PASS | container-results.json |
| K8S-01 / kubernetes-results | K8S-01: actual MongoDB manifest provisions a persistent claim and becomes ready | Scenario assertions pass | PASS | PASS | kubernetes-results.json |
| K8S-02 / kubernetes-results | K8S-02: pod replacement preserves synthetic database records | Scenario assertions pass | PASS | PASS | kubernetes-results.json |
| K8S-03 / kubernetes-results | K8S-03: mongodump archive restores into a separate synthetic database | Scenario assertions pass | PASS | PASS | kubernetes-results.json |
| K8S-04 / kubernetes-results | K8S-04: production API/web manifests roll out and proxy health | Scenario assertions pass | PASS | PASS | kubernetes-results.json |
| K8S-05 / kubernetes-results | K8S-05: database outage removes API readiness without restarting its live process | Scenario assertions pass | PASS | PASS | kubernetes-results.json |
| COMPOSE-01 | COMPOSE-01: actual Compose config preserves file-provided JWT and disables demo defaults | Scenario assertions pass | PASS | PASS | compose-security.json |
| CTX-01 | CTX-01: nested secrets excluded from actual Docker build context | Scenario assertions pass | PASS | PASS | docker-context.json |
| SPEC-01 | SPEC-01: OpenAPI YAML has unique keys and responses for every operation | Scenario assertions pass | PASS | PASS | spec.json |
| IMAGE-SPEC-01 | IMAGE-SPEC-01: production API image includes the validated OpenAPI file | Scenario assertions pass | PASS | PASS | image-spec.json |
| REG-01 | REG-01: API and web images publish with matching build tags | Scenario assertions pass | BLOCKED | BLOCKED | registry.json |
