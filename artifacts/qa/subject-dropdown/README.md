# Subject dropdown fix — 2026-12-08

**Historical scope:** defaults and arbitrary URL options were subsequently removed by the [owned-only subject correction](../owned-subjects/README.md). Use that report for current behavior.

Source commit: `e38d1dc`, branch `audit/full-project-qa`. QA-035 (Low/P3).

The Add Topic screen used an input/datalist. Its current text filtered the suggestions, so a value such as Computer Science hid other choices. It now uses an explicitly labeled native select containing all registered subjects, subjects from saved notes, defaults and any preselected query-string subject. Options are sorted and remain available after selecting another subject. “Add a new subject…” opens a required name field, preserving the ability to create a topic under a new subject. Saving/retry still freezes the subject to avoid changing the identity of an already saved topic.

## Verification

- Chrome, Firefox and WebKit each pass **13/13** defined cases: **39 passing case/environment executions**. Existing registration, topic attachment/retry, quiz/resume, routing, mobile navigation and logout checks remain intact.
- New UI-11 seeds two registered subjects without topics, verifies all dropdown options remain available across selections, preserves an unknown URL-preselected subject, saves a new Chemistry topic, verifies its actual persisted subject and confirms Chemistry appears in the next topic dropdown.
- `build.txt`: web type checking and production build pass. `lint.txt`: zero errors, unchanged 51 warnings.
- Mobile screenshot reviewed: `chromium-new-topic-subject.png`. Other browser screenshots and raw JSON/logs are retained alongside it.
- Full API and deep auth/voice suites were not repeated: no API or auth/voice implementation changed. Their last full results remain in the December 6 reports.

Initial attempts exposed an ambiguous implicit select label; the field now has a separate explicit label/id. The Chrome failure and incomplete Firefox/WebKit logs are retained as `*-initial-label-attempt*`; the corrected three-engine runs all pass. No checks were weakened.

## Local deployment

Only the local frontend was rebuilt and recreated. `deployment-before.json` / `deployment-after.json` verify that API and MongoDB container identities and images are unchanged. The frontend now uses the rebuilt local `captainkj12/mindecho-web:v0.1.0` tag already configured in Compose; no registry push occurred. The temporary `mindecho-web:subject-dropdown` tag is also cached. Frontend and proxied API health return 200; the served production StudentFlow asset matches the container's file and includes the new dropdown.

The first asset probe used a filename from a local build with a different API URL, so nginx returned its SPA fallback. `deployment-initial-asset-probe.json` retains that method failure; the corrected check uses the actual container asset filename. The image and served asset checks all pass in `deployment-after.json`.

Open **http://localhost/topics/new** and refresh the existing tab to load the new frontend. No production deployment, user-data migration, remote branch push or merge was performed. Historical statements that both localhost images were old are superseded for the frontend by this local update; the API remains unchanged.

Browser tests used disposable synthetic accounts, ephemeral MongoDB, temporary storage and a local AI HTTP fixture. Their fixture processes were cleaned up; application/runtime processes were left intact. Existing MinIO was left intact despite Compose's orphan-container warning.
