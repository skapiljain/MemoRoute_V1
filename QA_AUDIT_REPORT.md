# QA audit report

Audit in progress on `audit/full-project-qa`, baseline `95aad2a`.

MemoRoute is a React/Vite learning client backed by a Fastify/Mongoose API. Features include owned subjects/notes/materials, text/voice evaluation, persisted multi-question sessions, retention analytics, revision scheduling, notifications and billing adapters.

Objectives: reproduce defects in isolation, preserve business behavior, add regression coverage and record evidence. Production services and real user data are excluded. External paid providers require separate live acceptance.

## Defect register

| ID | Module | Description | Severity | Priority | Root cause | Fix | Status | Commit |
|---|---|---|---|---|---|---|---|---|

Results and detailed reproductions will be added as checks complete.

## Confirmed security and API findings

| ID | Module | Description | Severity | Priority | Root cause | Fix | Status | Commit |
|---|---|---|---|---|---|---|---|---|
| QA-001 | Billing | Unsigned events mutate subscriptions | High | P1 | No signature validation on unimplemented Stripe route | Fail closed with 503 until genuine integration exists | Retested | Pending |
| QA-002 | Auth | Eight refresh requests create eight sessions | High | P1 | Read then revoke race | Atomic find-and-revoke | Retested | Pending |
| QA-003 | API IDs | Malformed IDs cause 500 in four route families | Medium | P2 | Generic Error in ID conversion | Typed 400 errors for all ID converters | Retested | Pending |
| QA-004 | Logging | Provider bodies and database URIs disclose credentials | High | P1 | Raw upstream body/URI logging | Log status and connection success only | Provider retested; DB static check | Pending |
| QA-005 | Auth | Passwords beyond 72 bytes silently truncate | Medium | P2 | bcrypt byte limit not validated | Reject registration passwords exceeding byte limit | Retested | Pending |
| QA-006 | Test command | Root npm command drops reporter/coverage options | Medium | P2 | Missing forwarding separator | Forward arguments to workspace script | JSON reporter verified | Pending |
| QA-007 | Config | Production accepts default JWT secret | High | P1 | Development default without production validation | Require nondefault 32+ character secret | Retested | Pending |
| QA-008 | Billing | Production mock checkout grants paid plans | High | P1 | Mock provider enabled in production | Refuse production mock payment operations | Retested | Pending |
| QA-009 | Notifications | Reminders disagree with calendar near midnight | Medium | P2 | UTC day used for all users | Filter using each user's timezone | India/US cases retested | Pending |
| QA-010 | Dependencies | 15 vulnerable dependency entries | High | P1 | Outdated lock and validation/test tooling | Compatible patches; Zod 4 and Vitest 4 upgrades | Installation audit zero; full regression pending | Pending |

Eight failing regression cases are retained in `artifacts/qa/reproductions.txt`. They are grouped by root cause, not counted as eight independent defects. Production JWT/payment and reminder cases were added from static findings and now pass. Full closure details pending.
