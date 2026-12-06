# Deep audit evidence

Read [DEEP_TESTING_REPORT.md](../../../DEEP_TESTING_REPORT.md) and [case-register.md](case-register.md). `final-status.json` is an explicitly reconciled latest-result index; raw runs remain separate.

- `initial*`, `reproductions*`, `resources-restore-before*`: before-fix product reproductions and identified harness failures; not final results.
- `voice-before*` / `voice-after*`: targeted API transcript regression before/after its fix. The later full API suite also includes the invalid-audio guard regression.
- `api-final*`, `coverage/`: 149 passing API cases and actual API coverage.
- `chromium-expanded-before*`: expanded check with the incorrect bare-user response probe; corrected in `chromium-final*`.
- `chromium-final*`: 24 passing defined cases plus one listener measurement row. `accessibility.json`: eight-page scan.
- `firefox-before-probe-correction*`, `webkit-before-probe-correction*`: 19 valid passes and one coalescing-probe failure per engine. `*-refresh-retest*`: corrected case plus required core setup regressions, all pass. Repeated cases counted once.
- `recovery-accessibility*`, `auth-recovery*`: explicit retry screen case, scan and mobile screenshot. Screenshot inspected visually.
- `build.txt`, `lint.txt`, `docker-*-build.txt`: successful build/lint and QA image packaging; running services unchanged.
- `deployed-snapshot.json`: read-only observation of older existing localhost containers at the start of this pass.
- `verification.json`: final diff/evidence review and cleanup checks.

No tokens, passwords for real users, provider credentials or production data are intended in these artifacts. Synthetic test-account values and fixture key names in source/logs are not live credentials. Provider HTTP responses are local fixtures in this pass. Earlier live-provider and infrastructure evidence remains under `../further/`.
