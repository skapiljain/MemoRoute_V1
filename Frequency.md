# Frequency calculation

Branch: frequency-calculation, based on develop.

## Agreed behavior
- Topic performance primarily controls revision intervals; weak subjects shorten them modestly.
- Schedule once after an entire 3–8 question test. Persist unfinished sessions and per-answer feedback.
- Subject retention is the rounded mean of tested topics. New session scores reflect completed tests and are excluded from the legacy daily decay worker. Untested subjects display Not rated.
- Display every subject on both dashboards. Schedule only the next review per topic.

## Calculation
A completed test averages correctness, clarity and completeness across answers. Retention is round(0.5 correctness + 0.3 clarity + 0.2 completeness).
Apply existing spaced repetition once using average LECTOR score. Cap days by retention: below 40: 1; 40–59: 2; 60–74: 4; 75–89: 10; 90–100: 30.
Multiply by subject factor: below 50: .75; 50–69: .85; 70–84: .95; 85+: 1. Round up, minimum one day, then apply exam and important-date compression.
Store an unadjusted interval and completion date. Recalculate pending topics in the subject without advancing repetition or moving overdue work into the future. Preserve legacy dates until their next completed test.

## Interfaces and persistence
Practice preparation returns a durable session and previous answer responses; an active-session endpoint supports resume. Evaluations accept sessionId. Deduplicate answers and finalize scheduling idempotently with a completion marker on the note. Failed/partial tests leave the schedule unchanged. Legacy single-answer calls retain their behavior.
Subject summaries add retentionScore (nullable), ratedTopicCount and dueTodayCount. Server UTC date-only scheduling is used consistently in dashboards and calendars.

## Validation
Test score bands, subject weighting, unanswered subjects, session completion/retry/resume, failed evaluations, isolation, overdue dates and subject rescheduling. Run API tests and API/web builds. Verify both dashboards and revision dates use persisted values.
