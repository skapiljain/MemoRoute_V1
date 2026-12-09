# Retention feature case register

Full API assertions are retained in `api-final.json`. Latest browser cases are listed below. Repeated executions and raw measurement rows are not counted twice.

| API file | Cases | Result |
|---|---:|---|
| analytics.test.ts | 4 | PASS |
| audio-file.test.ts | 5 | PASS |
| audit-security.test.ts | 17 | PASS |
| audit-workflows.test.ts | 4 | PASS |
| auth.test.ts | 7 | PASS |
| billing.test.ts | 5 | PASS |
| calendar.test.ts | 6 | PASS |
| demo-account.test.ts | 1 | PASS |
| deployment-health.test.ts | 2 | PASS |
| embedding.test.ts | 2 | PASS |
| evaluation-subject-resources.test.ts | 1 | PASS |
| evaluations.test.ts | 4 | PASS |
| feynman-evaluation.test.ts | 3 | PASS |
| flags.test.ts | 5 | PASS |
| frequency.test.ts | 5 | PASS |
| health.test.ts | 3 | PASS |
| notes.test.ts | 4 | PASS |
| notifications.test.ts | 3 | PASS |
| openai-evaluation.test.ts | 4 | PASS |
| practice-session.test.ts | 3 | PASS |
| retention-decay.test.ts | 1 | PASS |
| retention-history.test.ts | 3 | PASS |
| retention-memory.test.ts | 15 | PASS |
| revision-calendar.test.ts | 14 | PASS |
| spaced-repetition.test.ts | 6 | PASS |
| subjects.test.ts | 1 | PASS |
| transcription.test.ts | 3 | PASS |
| voice-evaluations.test.ts | 21 | PASS |
| whisper-stt.test.ts | 12 | PASS |

| Browser | Case | Result |
|---|---|---|
| chromium | UI-01: accessible login controls | PASS |
| chromium | UI-02: register through browser | PASS |
| chromium | UI-03: topic creation persists chosen attachment | PASS |
| chromium | UI-04: three-question quiz, refresh resume, completion and calendar | PASS |
| chromium | UI-10: failed attachment upload retries without duplicating the topic | PASS |
| chromium | UI-05: all student pages load | PASS |
| chromium | UI-06: mobile navigation and horizontal layout | PASS |
| chromium | UI-09: slow session restore keeps protected route | PASS |
| chromium | SEC-01: development server rejects unknown hosts | PASS |
| chromium | LIFE-01: Spotlight removes every listener across repeated mounts | PASS |
| chromium | A11Y-01: active pages pass automated WCAG A/AA rules | PASS |
| chromium | UI-11: only owned subjects appear and uploads stay with the chosen subject | PASS |
| chromium | UI-12: subject loading failure retries without invented fallback subjects | PASS |
| chromium | MEM-01: seven days of inactivity produce a smooth owned-subject curve and consistent estimates | PASS |
| chromium | MEM-02: completing a real quiz resets the curve to its achieved score, with one immutable event | PASS |
| chromium | MEM-03: visible five-minute polling refreshes estimates and hidden tabs pause it | PASS |
| chromium | UI-07: logout blocks protected page | PASS |
| chromium | UI-08: no uncaught browser errors | PASS |
| chromium | PERF-01: 30 sequential health HTTP requests | PASS |
| firefox | UI-01: accessible login controls | PASS |
| firefox | UI-02: register through browser | PASS |
| firefox | UI-03: topic creation persists chosen attachment | PASS |
| firefox | UI-04: three-question quiz, refresh resume, completion and calendar | PASS |
| firefox | UI-10: failed attachment upload retries without duplicating the topic | PASS |
| firefox | UI-05: all student pages load | PASS |
| firefox | UI-06: mobile navigation and horizontal layout | PASS |
| firefox | UI-09: slow session restore keeps protected route | PASS |
| firefox | SEC-01: development server rejects unknown hosts | PASS |
| firefox | UI-11: only owned subjects appear and uploads stay with the chosen subject | PASS |
| firefox | UI-12: subject loading failure retries without invented fallback subjects | PASS |
| firefox | MEM-01: seven days of inactivity produce a smooth owned-subject curve and consistent estimates | PASS |
| firefox | MEM-02: completing a real quiz resets the curve to its achieved score, with one immutable event | PASS |
| firefox | MEM-03: visible five-minute polling refreshes estimates and hidden tabs pause it | PASS |
| firefox | UI-07: logout blocks protected page | PASS |
| firefox | UI-08: no uncaught browser errors | PASS |
| firefox | PERF-01: 30 sequential health HTTP requests | PASS |
| webkit | UI-01: accessible login controls | PASS |
| webkit | UI-02: register through browser | PASS |
| webkit | UI-03: topic creation persists chosen attachment | PASS |
| webkit | UI-04: three-question quiz, refresh resume, completion and calendar | PASS |
| webkit | UI-10: failed attachment upload retries without duplicating the topic | PASS |
| webkit | UI-05: all student pages load | PASS |
| webkit | UI-06: mobile navigation and horizontal layout | PASS |
| webkit | UI-09: slow session restore keeps protected route | PASS |
| webkit | SEC-01: development server rejects unknown hosts | PASS |
| webkit | UI-11: only owned subjects appear and uploads stay with the chosen subject | PASS |
| webkit | UI-12: subject loading failure retries without invented fallback subjects | PASS |
| webkit | MEM-01: seven days of inactivity produce a smooth owned-subject curve and consistent estimates | PASS |
| webkit | MEM-02: completing a real quiz resets the curve to its achieved score, with one immutable event | PASS |
| webkit | MEM-03: visible five-minute polling refreshes estimates and hidden tabs pause it | PASS |
| webkit | UI-07: logout blocks protected page | PASS |
| webkit | UI-08: no uncaught browser errors | PASS |
| webkit | PERF-01: 30 sequential health HTTP requests | PASS |

217 passing defined executions; zero final failures or skips. External production/manual gates are not part of this denominator.
