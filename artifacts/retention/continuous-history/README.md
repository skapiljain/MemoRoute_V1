# Solid historical curve — 2026-12-09

Source `f97862c`, branch `feat/retention-decay-curve`. Implements the requested continuous orange line from the earliest saved readings through to the current estimate. A bounded monotone cubic curve connects the original recorded samples before model coverage to the first actual model sample. Existing modeled history then continues to now. It is a visual interpolation of saved readings, not newly generated historical test results or a retroactive memory calculation. Original dates, values, table rows and API data are unchanged. Missing values remain gaps; curves do not overshoot their neighboring values.

Green current marker/label/boundary, blue markers, the dotted future forecast without its final dot, timeline, palettes and theme controls remain as before. The small existing caption/description clarifies the connector's meaning.

## Verification

| Check | Result | Evidence |
|---|---|---|
| Frontend unit tests | 27/27 pass | [JSON](web-unit.json), [log](web-unit.txt) |
| Chrome | 24/24 defined cases pass | [JSON](chromium.json), [log](chromium.txt) |
| Firefox | 22/22 pass | [JSON](firefox.json), [log](firefox.txt) |
| Playwright WebKit | 22/22 pass | [JSON](webkit.json), [log](webkit.txt) |
| Automated accessibility | Zero scanned violations, eight pages and both chart themes | [Pages](accessibility.json), [dark](chart-dark-accessibility.json), [light](chart-light-accessibility.json) |
| Web build/lint/package | Pass; same 51 lint warnings, zero errors | [Build](web-build.txt), [lint](web-lint.txt), [package](web-docker-build.txt) |
| Local frontend | Served production assets match package; API/database container IDs unchanged, database connected | [Verification](local-deployment.json) |

**95 passing focused case/environment executions**, zero final failures/skips: 27 frontend + 68 browser. Chrome's raw listener measurement and deployment probes are excluded. The unchanged API suite/coverage was not rerun.

Four new unit cases cover unchanged source arrays, zero values, date ordering, clipping at the first model sample, null gaps, invalid data and absent model endpoints. Existing bounded geometry cases verify interpolation stays within adjacent sample values. CHART-05 checks a solid cubic path through all four earlier readings to the exact current-marker coordinates. Other chart checks verify solid past/dotted future, original blue/green colours, no forecast endpoint marker, both themes, keyboard and mobile layout. Existing MEM integration cases continue to check real quiz resets and immediate refresh.

Visually inspected: [desktop requested shape](chromium-history-desktop.png), [mobile](chromium-history-mobile.png), [light theme](chromium-revision-light-desktop.png). Browser fixtures use synthetic accounts, ephemeral databases/files and a local AI HTTP fixture. No paid requests or study-data changes. Automated scans/WebKit do not establish manual assistive-technology or physical Safari/device acceptance; earlier release gates remain open.

## Local running frontend

[Analytics](http://localhost/analytics), port 80. Only web was recreated. Rollback: `mindecho-web:before-continuous-history`. Production bundle verification confirms the new solid connector and preserved marker/forecast styling; API/MongoDB IDs are unchanged. No remote Git or image-registry publication occurred.

Reproduce with `npm run test --workspace=@lector/web`, `npm run build:web`, and `npm run lint --workspace=@lector/web`. Use the [existing browser commands](../history-timeline/README.md) with a fresh evidence directory, cached Playwright/axe tooling and loopback access.
