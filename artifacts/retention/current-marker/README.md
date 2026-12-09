# Current marker and forecast styling — 2026-12-09

Source `379845d`, branch `feat/retention-decay-curve`. The current estimate point, Now label and vertical boundary are green in both themes (dark `#4ade80`, light `#15803d`). Earlier blue readings/revision dots and solid orange estimated history keep their colours. The future forecast uses an orange dotted stroke (`1 7`, round caps). Its endpoint circle/interactive marker is removed; its date/value remain in the data table. Timeline, scores, history, revision equality, model and forecast samples are unchanged.

## Verification

- Chrome **24/24** defined cases pass: [results](chromium.json), [log](chromium.txt).
- Firefox **22/22** pass: [results](firefox.json), [log](firefox.txt).
- Playwright WebKit **22/22** pass: [results](webkit.json), [log](webkit.txt).
- Eight-page and both chart-theme automated accessibility scans: zero scanned violations ([pages](accessibility.json), [dark](chart-dark-accessibility.json), [light](chart-light-accessibility.json)).
- [Web build](web-build.txt), [lint](web-lint.txt) and [Node 20/nginx package](web-docker-build.txt) pass. Lint retains 51 existing warnings and zero errors.
- [Local deployment](local-deployment.json): production assets match their packaged bytes, updated styling is present, API/MongoDB container IDs are unchanged and health confirms a connected database.

**68 passing browser case/environment executions**, zero final failures/skips. Chrome's raw listener measurement is excluded. Existing chart cases now explicitly check the green marker/boundary/label, solid past line versus dotted forecast, absence of a forecast endpoint button and retention of its table value in both palettes. Existing history, real quiz reset, immediate refresh, keyboard and mobile cases also pass. Visual inspection: [dark desktop](chromium-revision-dark-desktop.png), [light desktop](chromium-revision-light-desktop.png), [mobile](chromium-revision-dark-mobile.png), [sparse history](chromium-history-desktop.png).

Browser integration uses synthetic accounts, ephemeral databases/files and a local AI HTTP fixture; no paid provider requests. API/unit suites were not repeated for this presentation-only change. WebKit/automated accessibility do not replace physical device or manual assistive-technology acceptance; earlier release gates remain.

Frontend running at [Analytics](http://localhost/analytics), port 80. Only web was recreated; rollback tag `mindecho-web:before-current-marker`. No remote Git/registry publishing or study-data changes. Reproduce with the `QA_EXTRA_CHECKS`, `QA_RETENTION_CHECKS` and `QA_CHART_CHECKS` browser commands documented in [the previous checkpoint](../history-timeline/README.md), using a new evidence directory and the cached Playwright/axe tooling.
