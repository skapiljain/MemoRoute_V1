# QA evidence index

- `baseline-tests.txt`, `baseline-build.txt`, `baseline-lint.txt`: original baseline.
- `baseline-security.json`, `final-security.json`: npm advisory snapshots.
- `reproductions.txt`: eight initial security failures (fake credential echo redacted).
- `search-reproduction.json/.txt`: persisted semantic-search failure.
- `workflow-retest.json/.txt`: auth limiter failure outside test mode, retained before correction.
- `security-retest.json`: first 12 security regressions passing.
- `workflow-final.json/.txt`: stricter final workflow/provider assertions.
- `final-tests.json/.txt`: full final suite and coverage output.
- `coverage/coverage-summary.json`: per-file and overall API coverage.
- `final-build.txt`, `final-lint.txt`, `security-typecheck.txt`: compiler/linter evidence.
- `browser-baseline.json/.txt`: initial label/attachment failures.
- `browser-slow-restore.json/.txt`: delayed auth failure; includes invalid initial Host probe and downstream failed logout.
- `browser-final.json/.txt`: corrected complete browser/runtime checks.
- `mobile-subjects.png`: fully loaded synthetic-account mobile screenshot.
- `test-case-register.md`: all final counted cases, including blocked/unverified acceptance.
- `source-inventory.json`: path/hash/size inventory without source contents.
- `lockfile-validation.txt`: clean-install dry run.
- `compose-validation.txt`: empty output with exit 0 from config validation.
- `docker-environment.txt`: missing local Docker daemon evidence.
- `dependency-fixes.txt`, `zod-update.txt`, `vitest-update.txt`, `vitest-lock-update.txt`, `browser-tooling.txt`: dependency/tooling history. Some intermediate installs failed; final install and scan passed.
- `changed-files.txt`, `commits.txt`, `diff-check.txt`: implementation trace and whitespace review.

Tests use synthetic data. No live external provider result is represented by these fixture tests.
- `secret-review.json`: limited credential-pattern scan of retained artifacts, with no findings; not an exhaustive secret or penetration scan.

Saved text logs have trailing whitespace normalized; the known synthetic credential echo is redacted. Numeric results and statuses are unchanged.
