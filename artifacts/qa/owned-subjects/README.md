# Owned subject selection and resource association

User correction, 2026-12-08. Source commit: `5e4158c` on `audit/full-project-qa`. QA-036 (Medium/P2).

## Change

The earlier dropdown fix retained built-in Computer Science, Biology and Mathematics options, merged cached note subjects and accepted arbitrary URL text as a new option. Those choices were not necessarily subjects the signed-in user had saved. The form now takes its subject choices exclusively from the authenticated `/subjects` response, which includes that user's registered subjects and subjects represented by their notes/resources. It has no built-in subject choices, cached-note fallback or URL-created options. A URL may preselect only a subject returned by that endpoint.

The list starts with a disabled selection prompt. A new user sees no saved subject options. A separate “Add a new subject” button preserves intentional new-subject entry without placing fake subject names in the dropdown. Loading failures show retry and block saving until the real list loads successfully.

The existing upload API already derives each topic attachment's stored subject from its owned note. That behavior was retained and explicitly verified; no backend implementation change or data migration was needed. The selected subject is frozen once a topic has been saved, including during attachment retries.

## Actual verification

- Chrome, Firefox and WebKit: **14/14 cases each; 42 passing browser case/environment executions**.
- UI-03 starts with a new account and an unknown query-string subject, verifies there are no subject choices, intentionally creates Computer Science with an attachment, confirms that the subject resource list contains the same resource, and reads the exact original bytes back through the subject endpoint.
- UI-11 registers SPM and Astronomy, uploads an SPM library file, checks the dropdown contains exactly those owned names plus the actually created Computer Science subject, and confirms Biology/Mathematics are absent. It saves another attachment under SPM, verifies both SPM files are in SPM's library and the new file is absent from the other subject, and checks both appear on the Resources page. An unknown History URL does not create an option. An intentionally created Chemistry topic/attachment appears in Chemistry's Resources view and subsequent subject choices.
- UI-12 simulates subject-list HTTP 503, confirms no fallback choices and disabled saving, then retries successfully and selects SPM.
- The existing subject API test passes **1/1** with additional assertions for the persisted attachment's subject and note ID. It also checks other-user isolation, original-byte retrieval and persistence across login.
- Web type checking/build, Docker web image build and lint pass. Lint retains 51 existing warnings; no suppressions added. Mobile screenshot reviewed.

Raw browser JSON/logs, screenshots, `api-subjects.json`, build logs and `deployment-*.json` are retained here. These are targeted results; the full 149-case API and deep auth/voice suites were not repeated or represented as new executions. Browser data is synthetic, with ephemeral MongoDB, temporary storage and a local AI HTTP fixture. No paid AI calls were made.

## Local deployment

Only the local frontend was rebuilt/recreated, using the already configured local Compose image tag. The actual served production asset matches the rebuilt image, includes the owned-only subject UI and contains none of the three built-in subject names. Frontend and proxied API health return 200. API and MongoDB container/image identities are unchanged; existing subjects/uploads were not deleted or migrated. No registry push, remote branch push or merge occurred.

Refresh **http://localhost/topics/new**. This report supersedes the earlier dropdown report's inclusion of default and arbitrary URL subjects. Earlier release gates for CI/cloud/devices and backend deployment remain unchanged.
