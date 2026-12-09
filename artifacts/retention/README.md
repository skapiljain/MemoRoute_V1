# Retention feature evidence

Latest visual follow-up: [solid curve from earlier readings to now](continuous-history/README.md), 2026-12-09. 27 frontend + 68 browser checks pass; local frontend updated with other styling preserved.

Latest styling: [green current marker and dotted forecast](current-marker/README.md), 2026-12-09. 68 browser checks pass; frontend updated locally with API/database unchanged.

Latest correction: [restored older graph readings and timeline](history-timeline/README.md), 2026-12-09. 23 frontend + 68 browser checks pass; local frontend updated and four actual historical readings verified. API/database unchanged.

Latest follow-up: [orange estimate line, blue revision points and Dark/Light themes](revision-series/README.md), 2026-12-09. Full API 167, frontend 23 and browser 65 checks pass; local API/web updated. This supersedes the blue connectors in the earlier visual refinement.

Latest visual refinement: [reference-style graph evidence](chart-refinement/README.md), 2026-12-09. Includes 15 frontend tests, 62 browser checks and the verified local frontend update. Earlier results below remain historical snapshots.

See [RETENTION_DECAY_REPORT.md](../../RETENTION_DECAY_REPORT.md) and [case-register.md](case-register.md). Fixtures are synthetic and isolated; model estimates are a documented heuristic.

- `api-final*` and `coverage/`: full 164-case API regression and actual coverage.
- `api-first*`: initial compatibility assertion failure, corrected for the additive API contract.
- `memory-tests-initial*`: initial 14-case run with a calendar-range expectation error; the final full suite includes 15 passing memory cases.
- `chromium-before-fixture-correction*`: achieved-score probe expected the wrong fixture calibration; corrected without changing product scores.
- `*-initial-pass*`: retained earlier passing browser iterations before final summary, responsive and visibility refinements.
- `chromium.json`, `firefox.json`, `webkit.json`: final 19/17/17 passing defined cases, plus one raw Chrome lifecycle measurement. `final-status.json` records the counting policy.
- `*-estimates.json`: real HTTP values from topic, subject, history and dashboard responses for the isolated seven-day fixture.
- `*-decay-desktop.png`, `*-decay-mobile.png`, `*-after-review.png`: actual rendered curve screenshots. Desktop and mobile layout reviewed.
- `accessibility.json`: eight-page automated scan, zero violations.
- Build/lint/Docker/spec logs: completed checks, without a deployment or registry push.
- `verification.json`: final branch/diff/evidence hygiene and runtime cleanup review.

Earlier incomplete/failed method results remain distinct from the final passing matrix. No real account credentials or uploaded user material are intended in this directory.
