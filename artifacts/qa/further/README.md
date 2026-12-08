# Further-testing evidence

- `api-final.json/.txt`, `coverage/coverage-summary.json`: 147 passing API tests and API coverage.
- `readiness-initial.json/.txt`, `readiness-final.json/.txt`: reproduced and repaired readiness/liveness failures.
- `chromium.json`, `firefox.json`, `webkit.json`: final browser cases. Chromium has one extra measurement-only row that is not an additional test.
- `chromium-initial.json`, `accessibility-initial.json`: initial lifecycle harness issue and actual contrast/chart accessibility failures.
- `accessibility.json`: final automated WCAG-rule scan (zero violations).
- `*-mobile-subjects.png`: fully loaded synthetic-account screenshots.
- `webkit-initial.json`, `webkit-network.json`: early harness race and final request diagnostics; canceled requests during navigation are retained, not hidden.
- `live-services.json/.txt`, `live-vision.json/.txt`: five live configured adapter checks with synthetic inputs.
- `vision-fixture.png`, `scanned-fixture.pdf`: synthetic OCR fixtures, no user content.
- `docker-*-build.txt`, `docker-engine.txt`, `image-spec.json`: actual image build and packaging evidence.
- `container-results.json`, `container-smoke.txt`: production containers, distributed quiz completion, load, local S3 emulator and outage checks.
- `container-initial.json`, `container-before-storage.json`: earlier test routing and unavailable MinIO fixture failures; not counted as unresolved product failures.
- `kubernetes-results.json`, `kubernetes.txt`: PVC, replacement, backup/restore, application rollout and outage/recovery.
- `kubernetes-initial.json`: premature-ready reproduction.
- `compose-security.json`: actual Compose file with synthetic env_file credentials.
- `docker-context.json/.txt`: before/after synthetic secret canaries.
- `spec-initial.json`, `spec.json`: duplicate-key reproduction and final 52-operation parser checks.
- `registry.json`, `registry.txt`: blocked local registry publication attempts; no external publication.
- `cleanup.txt`: disposable cluster removal and no remaining QA-prefixed containers.
- `case-register.md`: environment-qualified cases, with measurement rows excluded.
- `build.txt`, `lint.txt`: final native build/type/lint results.

Text logs have trailing whitespace normalized. Test credentials are synthetic except live service credentials, which are loaded privately and are not written to artifacts. Live OCR contains only the included synthetic educational sentence.
