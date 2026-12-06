# Deep-pass case register

Latest result per case/environment; repeated runs and raw measurement rows excluded. Full API case names/assertions are in `api-final.json`.

| API suite | Cases | Status |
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
| revision-calendar.test.ts | 14 | PASS |
| spaced-repetition.test.ts | 6 | PASS |
| subjects.test.ts | 1 | PASS |
| transcription.test.ts | 3 | PASS |
| voice-evaluations.test.ts | 21 | PASS |
| whisper-stt.test.ts | 12 | PASS |

| Browser | Case | Final status | Source evidence |
|---|---|---|---|
| chromium | UI-01: accessible login controls | PASS | [chromium-final.json](chromium-final.json) |
| chromium | UI-02: register through browser | PASS | [chromium-final.json](chromium-final.json) |
| chromium | UI-03: topic creation persists chosen attachment | PASS | [chromium-final.json](chromium-final.json) |
| chromium | UI-04: three-question quiz, refresh resume, completion and calendar | PASS | [chromium-final.json](chromium-final.json) |
| chromium | UI-10: failed attachment upload retries without duplicating the topic | PASS | [chromium-final.json](chromium-final.json) |
| chromium | UI-05: all student pages load | PASS | [chromium-final.json](chromium-final.json) |
| chromium | UI-06: mobile navigation and horizontal layout | PASS | [chromium-final.json](chromium-final.json) |
| chromium | UI-09: slow session restore keeps protected route | PASS | [chromium-final.json](chromium-final.json) |
| chromium | SEC-01: development server rejects unknown hosts | PASS | [chromium-final.json](chromium-final.json) |
| chromium | LIFE-01: Spotlight removes every listener across repeated mounts | PASS | [chromium-final.json](chromium-final.json) |
| chromium | A11Y-01: active pages pass automated WCAG A/AA rules | PASS | [chromium-final.json](chromium-final.json) |
| chromium | DEEP-01: delayed subjects response cannot overwrite the selected subject | PASS | [chromium-final.json](chromium-final.json) |
| chromium | DEEP-02: delayed resources response cannot overwrite the selected subject | PASS | [chromium-final.json](chromium-final.json) |
| chromium | DEEP-03: transient and malformed refresh failures preserve the saved session | PASS | [chromium-final.json](chromium-final.json) |
| chromium | DEEP-04: late refresh response cannot restore a logged-out session | PASS | [chromium-final.json](chromium-final.json) |
| chromium | DEEP-07: initial auth outage retains credentials and offers recovery | PASS | [chromium-final.json](chromium-final.json) |
| chromium | DEEP-08: definitively rejected refresh tokens clear the session | PASS | [chromium-final.json](chromium-final.json) |
| chromium | DEEP-09: old refresh success or rejection cannot overwrite a newer login | PASS | [chromium-final.json](chromium-final.json) |
| chromium | DEEP-10: parallel requests share one valid rotating refresh | PASS | [chromium-final.json](chromium-final.json) |
| chromium | DEEP-05: actual browser recording, transcription retry and edited-answer evaluation | PASS | [chromium-final.json](chromium-final.json) |
| chromium | DEEP-06: leaving the recorder stops active microphone tracks | PASS | [chromium-final.json](chromium-final.json) |
| chromium | UI-07: logout blocks protected page | PASS | [chromium-final.json](chromium-final.json) |
| chromium | UI-08: no uncaught browser errors | PASS | [chromium-final.json](chromium-final.json) |
| chromium | PERF-01: 30 sequential health HTTP requests | PASS | [chromium-final.json](chromium-final.json) |
| firefox | UI-01: accessible login controls | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | UI-02: register through browser | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | UI-03: topic creation persists chosen attachment | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | UI-04: three-question quiz, refresh resume, completion and calendar | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | UI-10: failed attachment upload retries without duplicating the topic | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | UI-05: all student pages load | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | UI-06: mobile navigation and horizontal layout | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | UI-09: slow session restore keeps protected route | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | SEC-01: development server rejects unknown hosts | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | DEEP-01: delayed subjects response cannot overwrite the selected subject | PASS | [firefox-before-probe-correction.json](firefox-before-probe-correction.json) |
| firefox | DEEP-02: delayed resources response cannot overwrite the selected subject | PASS | [firefox-before-probe-correction.json](firefox-before-probe-correction.json) |
| firefox | DEEP-03: transient and malformed refresh failures preserve the saved session | PASS | [firefox-before-probe-correction.json](firefox-before-probe-correction.json) |
| firefox | DEEP-04: late refresh response cannot restore a logged-out session | PASS | [firefox-before-probe-correction.json](firefox-before-probe-correction.json) |
| firefox | DEEP-07: initial auth outage retains credentials and offers recovery | PASS | [firefox-before-probe-correction.json](firefox-before-probe-correction.json) |
| firefox | DEEP-08: definitively rejected refresh tokens clear the session | PASS | [firefox-before-probe-correction.json](firefox-before-probe-correction.json) |
| firefox | DEEP-09: old refresh success or rejection cannot overwrite a newer login | PASS | [firefox-before-probe-correction.json](firefox-before-probe-correction.json) |
| firefox | DEEP-10: parallel requests share one valid rotating refresh | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | UI-07: logout blocks protected page | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | UI-08: no uncaught browser errors | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| firefox | PERF-01: 30 sequential health HTTP requests | PASS | [firefox-refresh-retest.json](firefox-refresh-retest.json) |
| webkit | UI-01: accessible login controls | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | UI-02: register through browser | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | UI-03: topic creation persists chosen attachment | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | UI-04: three-question quiz, refresh resume, completion and calendar | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | UI-10: failed attachment upload retries without duplicating the topic | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | UI-05: all student pages load | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | UI-06: mobile navigation and horizontal layout | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | UI-09: slow session restore keeps protected route | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | SEC-01: development server rejects unknown hosts | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | DEEP-01: delayed subjects response cannot overwrite the selected subject | PASS | [webkit-before-probe-correction.json](webkit-before-probe-correction.json) |
| webkit | DEEP-02: delayed resources response cannot overwrite the selected subject | PASS | [webkit-before-probe-correction.json](webkit-before-probe-correction.json) |
| webkit | DEEP-03: transient and malformed refresh failures preserve the saved session | PASS | [webkit-before-probe-correction.json](webkit-before-probe-correction.json) |
| webkit | DEEP-04: late refresh response cannot restore a logged-out session | PASS | [webkit-before-probe-correction.json](webkit-before-probe-correction.json) |
| webkit | DEEP-07: initial auth outage retains credentials and offers recovery | PASS | [webkit-before-probe-correction.json](webkit-before-probe-correction.json) |
| webkit | DEEP-08: definitively rejected refresh tokens clear the session | PASS | [webkit-before-probe-correction.json](webkit-before-probe-correction.json) |
| webkit | DEEP-09: old refresh success or rejection cannot overwrite a newer login | PASS | [webkit-before-probe-correction.json](webkit-before-probe-correction.json) |
| webkit | DEEP-10: parallel requests share one valid rotating refresh | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | UI-07: logout blocks protected page | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | UI-08: no uncaught browser errors | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |
| webkit | PERF-01: 30 sequential health HTTP requests | PASS | [webkit-refresh-retest.json](webkit-refresh-retest.json) |

149 API + 64 browser = 213 current defined case/environment executions; 213 pass, zero final failures or skips. Broader external/manual acceptance gates are outside this denominator.
