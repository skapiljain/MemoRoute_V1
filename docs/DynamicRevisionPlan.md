# Dynamic revision scheduling for every subject

## Goal and agreed behaviour

After a student completes any topic quiz, update that topic's measured retention,
recalculate its subject's retention, and schedule its next revision. Show a rolling
30-day tentative forecast in the calendar. This applies to **all subjects**; SPM
is only an illustrative example. Use the existing topic quizzes, rather than
introducing a separate whole-subject test.

Keep score-based dates even on busy days. Order due work by urgency instead of
silently postponing it. An incomplete quiz or failed evaluation changes neither
retention nor the revision schedule.

## Scheduling policy

The topic retention score remains the quiz-average weighted score: 50%
correctness, 30% clarity, and 20% completeness. Subject retention is the rounded
mean of tested topic scores, including zero scores and excluding untested topics.

| Topic score | First gap | Maximum gap |
| --- | --- | --- |
| 0–39 | 1 day | 1 day |
| 40–59 | 2 days | 2 days |
| 60–74 | 4 days | 4 days |
| 75–89 | 7 days | 10 days |
| 90–100 | 14 days | 30 days |

For subsequent quizzes below 75, use the new band's initial gap. At 75–89,
multiply the previous base gap by 1.5, round, and constrain to 7–10 days. At
90–100, multiply by 2, round, and constrain to 14–30 days. These are configurable
product heuristics, not scientifically calibrated memory predictions.

Apply the existing subject multiplier to the base gap: below 50 → 0.75,
50–69 → 0.85, 70–84 → 0.95, 85–100 → 1. Round upward and enforce at least one
day. Store the unadjusted base separately so recalculations never compound it.

Recompute pending sibling dates from each topic's last actual completion date
when its subject score changes. Preserve already due/overdue dates. Clamp a
newly advanced date to today if it would otherwise land in the past.

Global exam mode caps the gap to max(1, floor(days remaining / 3)); high/medium
priority subject deadlines cap it to max(1, floor(days remaining / 2)). Apply the
shortest cap and ignore expired deadlines. Deadline edits refresh the schedule.

## Forecast and calendar

Persist only the actual next revision. Derive tentative repeats on demand using
the current effective spacing and any upcoming deadline compression; never
assume improving scores, increment practice counts, or write hypothetical quizzes.
The next 30 calendar days are the forecast horizon. Actual scheduled dates and
important dates remain visible outside it.

Display Scheduled, Tentative, Overdue, and Completed with text and distinct styles.
Untested topics show Initial assessment and have no retention-based repeats.
Every entry shows subject/topic, measured retention where known, and an explanation.
Tentative dates explicitly depend on completion of preceding reviews.

Add an all-subjects/individual-subject filter. Selecting a day reveals every item,
not a truncated list. Actual pending revisions open the existing topic quiz.
Completed history comes from durable completed-session records, never invented
sessions. Preserve recorded names and scores even if a topic is later deleted.

Missed revisions stay on their original date and in a backlog panel. Suppress
their downstream forecast until completion. Early or late completion replaces
the old pending date and anchors a new schedule to the actual completion date.
Rank due work by overdue status, original due date, lowest score, nearest deadline,
then title. Do not move dates to enforce a daily capacity.

After completion show topic and subject retention, next revision, and a View in
calendar action. Calendar, dashboard counts, and revision lists share the same
persisted scheduling result. Retention graphs show actual measurements only.

## Example (illustrative, not subject-specific logic)

On December 1, 2026, four first quizzes score 32, 55, 82, and 94. Their subject
average rounds to 66, giving a 0.85 multiplier. With no exam/deadline adjustment,
their next dates are December 2, 3, 7, and 13. The six-day topic has tentative
repeats on December 13, 19, 25, and 31. If its December 7 quiz scores 55, replace
that forecast with a two-day gap beginning December 9. Missing December 7 leaves
one overdue revision and suppresses its speculative repeats.

## Backend and interfaces

Use one backend scheduling policy for all subjects. Add a scheduling-policy
version; retain historical SM-2 fields for compatibility, but the new version
selects intervals from retention. Preserve existing dates on rollout and adopt
the new policy at each topic's next completed quiz, starting fresh base history.

Add authenticated GET /api/v1/calendar/revisions?from=YYYY-MM-DD&to=YYYY-MM-DD&subject=...
with stable occurrence IDs, topic/subject/date/state/score/explanation, source
session or schedule reference, overdue backlog, forecast boundary, and timezone.
Read all relevant owned topics, independent of notes-list pagination.

Add an IANA timezone to calendar settings; detect it in the browser on first use
and fall back to UTC. Use calendar-date arithmetic in that timezone and UTC for
completion timestamps. Existing date-only values retain their day. Refresh on
local midnight and app focus.

Preserve session idempotency and retry-safe finalization. Serialize/retry subject
recalculations so concurrent completions converge on the latest subject scores.
Refresh affected schedules after completion, deadline changes, subject moves,
deletion, or timezone changes. Keep saved evaluation results if finalization fails
and offer retry without another provider call.

Backfill only real completed-session history. Preserve old pending dates and use
their stored interval for forecasts until adoption. Keep untested initial practice
entries without inferred retention or speculative repeats.

## Implementation stages and acceptance checks

1. Implement and test score-first interval policy, deadline handling, timezone
   helpers, idempotent finalization, and safe subject recalculation.
2. Implement authenticated calendar aggregation and non-persisted forecasts,
   durable completion labels, settings and mutation hooks.
3. Integrate the calendar states/filter/backlog/full day list, completion summary,
   shared date handling and automatic refresh.

Verify all band boundaries; stronger repeated results and weaker follow-ups;
untested and zero-score topics; partial/failed/duplicate quizzes; no forecast
mutations; missed/early/late completion; edits/deletion/moves; exam proximity;
India midnight, DST, month/year boundaries; more than 50 topics; user isolation;
concurrent completions and retries; and the example dates above. Build both apps
and run relevant API tests plus the full available regression suite.

## Implemented interface details

- `/calendar` is the dedicated calendar page and is linked in student navigation;
  the home page also retains its calendar section.
- Calendar preferences allow timezone and global exam updates. Timezone detection
  uses a partial settings update so an expired stored exam cannot block loading.
- Settings updates accept partial fields and an empty exam date to clear a target.
- Legacy scheduled dates are preserved until the next completed topic quiz; new
  quizzes adopt scheduling policy version 2.
