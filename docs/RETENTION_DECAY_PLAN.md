# Smooth retention graph and inactivity decay

Branch: `feat/retention-decay-curve`, created from current `origin/main` (`9f22538`).

## Accepted scope

Show app-wide estimated retention that decreases between tests, with a smooth analytics curve. Preserve recorded scores and existing revision-date/scheduling rules. Keep estimates distinct from measured results. No deployment or remote publication is included.

## Model

`estimatedRetention = lastTestScore * 2 ** (-elapsedDays / halfLifeDays)`.

Elapsed days use fractional UTC timestamps, clamped at zero. Half-life uses the uncompressed base review interval, minimum one day; missing strength uses the existing score-to-base-interval policy. Example: 80% with a seven-day half-life becomes 40% after seven days and 20% after fourteen. Existing successful-review rules increase strength. This is a versioned v1 product heuristic inspired by memory research, not a trained prediction of individual human recall.

Only completed assessments reset the anchor; unfinished sessions do not. Untested topics are Not rated and excluded from averages. Recorded grades are not rewritten; date calculations continue using those grades. Retire destructive daily subtraction to avoid double decay.

## Persistence and interfaces

Persist immutable user/topic memory events for baselines, completed reviews, moves and deletions, with event-time subject/title, score anchor, half-life and model version. Deduplicate review events using the existing completion identity. Cache the current anchor on the topic for batched, side-effect-free reads. Migrate existing tested topics idempotently using reliable review timestamps where available; otherwise establish a labeled baseline at migration time. Never fabricate historical measurements.

Add `retentionEstimate` (`score`, `asOf`, `modelVersion`) to topic, subject and aggregate responses. Add projected history points without removing existing recorded fields. Use equal weighting of tested topics, aggregating before display rounding. Update all active retention displays, with refresh on page entry/focus and every five visible minutes.

## Graph

Sample approximately 600 timestamps plus exact event boundaries. Draw decay segments smoothly without overshoot; keep true completion/membership jumps. Preserve legacy recorded history before modeling starts, accessible event markers, UTC dates, subject/range filters and the recorded-results data table. End at now; no future forecasting.

## Verification

Test anchors/half-life/fractional days, monotonicity, stronger memory, zero/untested/future timestamps, migration/retry/concurrency, unchanged recorded scores and review dates, partial quizzes, ownership, membership history and range boundaries. Run full API regressions, builds/lint and Chrome/Firefox/WebKit browser checks, including inactivity, renewed testing, accessible graph interaction and mobile layout. Keep all fixtures synthetic and isolated; do not migrate the user's running database or publish/deploy without a separate request.

## Research

- Settles & Meeder (2016), A Trainable Spaced Repetition Model for Language Learning: https://aclanthology.org/P16-1174/
- Tabibian et al., memory models and spaced repetition research: https://learning.mpi-sws.org/memorize/

Research motivates the decay form and history-dependent strength. Mapping this application's weighted test score and base interval to the curve is an explicit heuristic requiring future calibration, not an empirical accuracy claim.
