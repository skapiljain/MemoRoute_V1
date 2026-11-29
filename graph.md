# Subject creation and retention analytics

Create empty named subjects through a shared Add subject dialog on Subjects and student home. Persist subjects independently, preserve existing names, reject same-account duplicates, and allow resources before the first topic. Share student navigation and add Analytics on desktop/mobile.

Provide /analytics with current overall retention, tested-topic coverage, completed tests, percentage-point change, a retention-over-time step chart, all subjects and selected-subject topic details. Overall scores weight tested topics equally. Subjects without tested topics remain Not rated.

Record one current baseline per account, then snapshots after completed tests and score-affecting topic/system changes. Deduplicate snapshots by event ID. Preserve history after deletions; do not reconstruct older results or predict future retention. UTC dates, 0–100% Y-axis, time X-axis, default 30 days with 7/90/all controls. Actual markers, keyboard tooltips, data table, explicit empty and single-point states.

APIs: POST /api/v1/subjects {name}; GET /api/v1/analytics/retention?range=30&subject=optional. Account-scoped storage and queries. Backfill subjects and baselines idempotently at startup.

Validate creation/refresh, duplicate names, resources in empty subjects, isolation, baseline and completion retries, partial-test exclusion, weighting, date filters, empty/zero scores, accessible navigation/chart, API suite, builds and local runtime.
