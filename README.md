# MemoRoute — MindEcho

An active recall and revision planning app built for SIH 2026 by **All Six Not Found**. The current interface is branded **MemoRoute**; the repository, Docker images and internal `@lector/*` workspace names retain the MindEcho/LECTOR names.

Add topics and study material, explain concepts in text or voice, complete question sets, and track when to revise. The app keeps recorded test results separate from retention estimates that decrease with time.

## Features

- **Accounts:** registration, sign-in, refresh/logout sessions and an optional persistent demo account.
- **Subjects and resources:** subject choices come from the signed-in user's saved subjects. Topic attachments and subject-library uploads stay associated with the selected subject. Delete a subject and all its topics, resources, practice results, and calendar entries from Subjects or Resources after confirmation; past retention charts are preserved.
- **Study material:** upload TXT, Markdown, DOCX, PDF, PNG, JPEG or WebP files, or add text resources. Uploads are limited to 10 MB per file. Text extraction runs locally where supported; images and scanned PDFs require a configured document-reading provider.
- **Practice:** choose 3–8 questions, answer in text or voice, review feedback and resume saved tests after a refresh. Voice answers support reviewing/editing the transcript before evaluation.
- **Revision planning:** completed quizzes update retention and review dates using the topic's performance, subject retention and relevant deadlines. The calendar supports Skill/Exam modes, important dates, overdue items and tentative future revisions.
- **Analytics:** filter by subject and 7/30/90 days or all time, inspect historical readings and view a seven-day retention forecast. The graph supports Dark/Light themes, keyboard-accessible points and a data table.

## Retention and the graph

The current model is `half-life-v1`:

```text
estimated retention = last test score × 2 ^ (−elapsed days / half-life days)
```

Elapsed time includes fractions of a day. Half-life comes from the topic's uncompressed base review interval, with a score-based fallback and a minimum of one day. An 80% score with a seven-day half-life becomes an estimated 40% after seven days without another completed revision.

Recorded retention uses a weighted score: 50% correctness, 30% clarity and 20% completeness. Completed question sets aggregate their answers before updating the topic. Current scheduling combines score-based intervals, subject-level adjustments and deadline caps; SM-2-related fields/helpers remain in the code, but SM-2 alone does not describe the current scheduling policy.

The estimate is a product heuristic, not a calibrated measurement of human recall. Untested topics are **Not rated** and excluded from estimated averages. Reading analytics or generating a forecast does not change saved test grades or review dates. Partial quizzes do not reset the curve; completed revisions reset it to the achieved score, not automatically to 100%.

| Graph element | Meaning |
|---|---|
| Filled blue dots | Retention checkpoints at completed revisions. They meet the orange model curve at the same value and timestamp. |
| Outlined blue dots | Earlier saved readings, retaining their original dates and values. |
| Solid orange curve | Smooth connectors through earlier recorded readings, followed by modeled history up to now. Connectors are visual interpolation, not additional recorded results. |
| Green point and Now boundary | Current estimated retention and the boundary between history and forecast. |
| Dotted orange curve | The next seven days assuming no additional completed revision. There is no final endpoint circle. |

Subject/overall views average the tested topics in that selection. Revising one topic does not reset the others. The data table retains raw last-test averages separately from modeled revision checkpoints. Analytics shows UTC timestamps; calendar scheduling uses the user's configured timezone.

Visible views refresh after completed revisions, including other open tabs. Estimates also refresh every five minutes and on focus/visibility changes; hidden tabs defer requests until visible again. See [the retention report](docs/RETENTION_DECAY_REPORT.md) for model assumptions and implementation history.

## Stack and layout

| Area | Implementation |
|---|---|
| Web | React 19, React Router 7, Vite 8, TypeScript 6, Tailwind CSS 4, React Context |
| API | Node.js, Fastify 5, TypeScript 5.9, Zod, JWT via JOSE, bcrypt |
| Persistence | MongoDB 7 and Mongoose 8, including refresh tokens and saved practice sessions |
| AI adapters | OpenAI, Gemini and Groq; provider/model configuration lives on the server |
| Files | Local storage or an S3-compatible adapter for audio and study resources |
| Jobs | `node-cron` reminder and usage-reset jobs, explicitly scheduled in UTC |
| Testing/deployment | Vitest, isolated MongoDB fixtures, Playwright/axe audit scripts, Docker Compose, Jenkins and Kubernetes manifests |

```text
apps/web/
  src/pages/             Active page implementations
  src/components/        Navigation, calendar, chart and shared UI
  src/context/           Auth, notes and subscription state
  src/lib/               API client, retention refresh and chart helpers
  tests/                 Frontend unit tests
apps/api/
  src/config/            Validated environment and plan configuration
  src/models/            MongoDB models
  src/modules/           Auth, topics, resources, evaluation, calendar and analytics
  src/shared/            Provider adapters, storage and shared utilities
  src/workers/           Reminder and usage-reset scheduler
  migrations/            migrate-mongo migrations
  openapi/spec.yaml      API specification
  tests/                 API unit/integration tests
scripts/qa/              Browser, contract and infrastructure audit scripts
docs/                    Design documents and older setup/product notes
artifacts/               Dated verification results and screenshots
Dockerfile.api           Node 20 API image
Dockerfile.web           Vite build served by nginx
docker-compose.yml       Local app/infrastructure services
Jenkinsfile, k8s/         CI pipeline and cluster deployment configuration
```

## Setup

Use either **local development** or **Docker** for the application. Both use MongoDB; host development and the Compose API share port 3000, so avoid running both API instances on that port.

### Prerequisites

- Node.js **20.19+ or 22.12+**, matching the installed Vite engine requirement; npm with workspace support (npm 10 is used in the recorded local setup).
- Docker Engine/Desktop with Compose v2 for the container commands below, or a separately managed MongoDB instance.
- Provider credentials for AI features. Startup validates the speech provider, so configure `OPENAI_API_KEY` or `GROQ_API_KEY` even when initially testing text practice. The default OpenAI setup uses `OPENAI_API_KEY` for evaluation, questions and speech transcription.

### 1. Install and configure

From the repository root:

```bash
npm ci
```

For a new checkout, create the environment files from the tracked examples. Keep existing environment files if they are already configured.

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Generate a private JWT secret and put it in `apps/api/.env`:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set these values in `apps/api/.env`, replacing the placeholders:

```dotenv
MONGODB_URI=mongodb://localhost:27017/lector
JWT_SECRET=<your-generated-secret>
LLM_PROVIDER=openai
OPENAI_API_KEY=<your-provider-key>
AUDIO_STORAGE=local
DEMO_ACCOUNT_ENABLED=false
ENABLE_WORKERS=false
```

`apps/web/.env` should contain:

```dotenv
VITE_USE_API=true
VITE_API_URL=http://localhost:3000/api/v1
```

The examples contain additional settings. API keys belong only in the server environment; `VITE_*` values are included in the browser build. Restart the relevant dev server after editing its environment file.

### 2A. Run local development

Start the database and the provisioned Redis service:

```bash
docker compose up -d mongodb redis
```

Once MongoDB is ready, apply pending migrations and start both development servers:

```bash
npm run migrate:up
npm run dev:all
```

- App: [http://localhost:45002](http://localhost:45002)
- API base: [http://localhost:3000/api/v1](http://localhost:3000/api/v1)
- Readiness: [http://localhost:3000/api/v1/health](http://localhost:3000/api/v1/health)
- Liveness: [http://localhost:3000/api/v1/health/live](http://localhost:3000/api/v1/health/live)

The API initializes analytics baselines/memory membership at startup. Explicit database migrations remain available through `migrate-mongo`.

### 2B. Run with Docker

After configuring `apps/api/.env` with provider credentials and a unique JWT secret of at least 32 characters:

```bash
docker compose up -d mongodb redis
npm run migrate:up
docker compose up -d --build api web
docker compose ps
```

- App: [http://localhost](http://localhost) — port **80**
- Analytics: [http://localhost/analytics](http://localhost/analytics)
- API through nginx: [http://localhost/api/v1](http://localhost/api/v1)
- Direct API: [http://localhost:3000/api/v1](http://localhost:3000/api/v1)

The web image builds with `VITE_USE_API=true` and `VITE_API_URL=/api/v1`. Compose uses production mode, overrides MongoDB/Redis addresses for container networking and selects OpenAI for evaluation. It also explicitly enables the separate demo transcription endpoint. These overrides are in [docker-compose.yml](docker-compose.yml).

For later source changes:

```bash
docker compose up -d --build api web
```

For diagnostics or shutdown:

```bash
docker compose logs --tail=100 api web
docker compose stop
```

Compose retains MongoDB, Redis and audio/resource data in named volumes. Removing volumes deletes that stored data.

### Optional persistent demo login

Register an account for your own subject/resource collection. Demo login is opt-in and uses a persistent shared account named Alex Morgan.

For host development, set `DEMO_ACCOUNT_ENABLED=true` and a private `DEMO_ACCOUNT_PASSWORD` of at least 12 characters in `apps/api/.env`, then restart the API. The server-side password is not entered in the browser.

For Compose, also set `DEMO_ACCOUNT_ENABLED=true` in a root `.env` file (or export it in the shell), because Compose's interpolation overrides the API file's enable flag. Keep the password in `apps/api/.env`, then recreate the API:

```bash
docker compose up -d --no-deps api
```

The root `.env` is only needed for Compose overrides; there is no root `.env.example`. If the flag is disabled, clicking Demo login returns “Demo login is not enabled.” Normal registration/sign-in remains available.

## Configuration reference

Full defaults and validation: [API example](apps/api/.env.example), [API environment schema](apps/api/src/config/env.ts), [web example](apps/web/.env.example).

| Settings | Purpose |
|---|---|
| `HOST`, `PORT`, `NODE_ENV`, `CORS_ORIGINS` | Listener, environment and allowed browser origins; API defaults to port 3000. |
| `MONGODB_URI` | Application database. |
| `JWT_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | Session signing and expiry; production requires a unique secret of at least 32 characters. |
| `DEMO_ACCOUNT_ENABLED`, `DEMO_ACCOUNT_PASSWORD` | Optional persistent demo account; disabled by default in tracked configuration. |
| `LLM_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `GROQ_LLM_MODEL` | Evaluation/question provider configuration. OpenAI is the default; Gemini/Groq adapters are also present. |
| `OPENAI_BASE_URL`, `GROQ_LLM_BASE_URL` | Optional compatible provider endpoints. |
| `GROQ_API_KEY`, `GROQ_STT_MODEL`, `WHISPER_MODEL`, `STT_TIMEOUT_MS` | A Groq key selects Groq speech transcription; otherwise the Whisper adapter uses the OpenAI key. This choice does not silently switch the evaluation provider. |
| `EMBEDDING_ENABLED`, `OPENAI_EMBEDDING_MODEL` | Optional OpenAI embeddings for semantic retrieval. Disable embeddings with `false` when they are not needed. |
| `AUDIO_STORAGE`, `AUDIO_DIR` | `local` or `s3` storage. The default local base is `apps/api/storage`; audio/resources are stored underneath it. |
| `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_REGION` | S3-compatible storage configuration when using `AUDIO_STORAGE=s3`. |
| `ENABLE_WORKERS`, `NOTIFICATION_PROVIDER` | Run reminder/usage jobs in the API and choose notification delivery; the implemented notification provider is `mock`. |
| `TRANSCRIPTION_DEMO_ENABLED` | Enables the separate demo transcription route, independently of demo account login. |
| `FEATURE_VOICE_EVAL`, `FEATURE_BILLING`, `FLAG_*` | Feature/rollout switches; a flag alone does not implement an unfinished provider. |
| `VITE_USE_API`, `VITE_API_URL` | Frontend API mode and base URL. With API mode disabled, legacy browser-local demo behavior is separate from the persistent server account. |

Images and scanned PDFs need a suitable configured vision/document-reading adapter. Groq-only setups can read text PDFs and supported images, but scanned PDFs require OpenAI or Gemini document reading. See [extraction code](apps/api/src/modules/notes/study-materials.extraction.ts) for the routing and limits.

## Commands

Run from the repository root unless noted:

| Command | Purpose |
|---|---|
| `npm run dev:all` | API and web development servers together. |
| `npm run dev` / `npm run dev:web` | Web only, port 45002. |
| `npm run dev:api` | API only, port 3000. |
| `npm run build` | Build both workspaces. |
| `npm run build:web` / `npm run build:api` | Build one workspace. |
| `npm run lint` | API TypeScript checking and web Oxlint. |
| `npm test` | API Vitest unit/integration suite. |
| `npm run test --workspace=@lector/web` | Frontend Vitest unit suite. |
| `npm run migrate:up` | Apply pending database migrations. |
| `npm run migrate:status --workspace=@lector/api` | Inspect migration status. |
| `npm run dev:worker --workspace=@lector/api` | Run the standalone worker scheduler. |
| `npm run docker:up` | Start **all** Compose services, including API, web and Jenkins. |
| `npm run docker:down` | Stop/remove the Compose containers/network, retaining named volumes. |

Use either the standalone worker or `ENABLE_WORKERS=true` in the API to avoid running duplicate schedulers. Jobs run usage reset at 00:00 UTC and review reminders at 08:00 UTC; retention decay is computed when read rather than by subtracting points in a daily job.

## Active frontend routes

| Route | Purpose |
|---|---|
| `/` | Landing page; signed-in users go to `/student`. |
| `/login` | Registration, sign-in and optional demo login. |
| `/student` | Main student home and study/revision overview. |
| `/topics/new` | Add a topic, choose/create a subject and attach material. |
| `/practice/:noteId` | Prepare, resume and complete a question set. |
| `/subjects` | Saved subjects and their topics. |
| `/resources` | Subject resource library and uploads. |
| `/revisions` | Subject-oriented revision entry point. |
| `/calendar` | Adaptive revision calendar and important dates. |
| `/analytics` | Subject/overall retention, history and forecast. |
| `/dashboard` | Additional learning dashboard. |

These routes come from [App.tsx](apps/web/src/App.tsx). Older components in the repository do not necessarily have active routes; `/concept/new` and `/payment` are not currently registered pages.

## API

Base path: `/api/v1`. Authenticated endpoints accept `Authorization: Bearer <access-token>`. The [OpenAPI file](apps/api/openapi/spec.yaml) is served at `/api/v1/openapi`; route implementations are under [apps/api/src/modules](apps/api/src/modules).

| Area | Main endpoints |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/demo-login`, `/auth/refresh`, `/auth/logout`; `GET /auth/me` |
| Topics | `GET/POST /notes`; `GET/PATCH/DELETE /notes/:id` |
| Practice | `POST /notes/:id/practice-session`; `GET /notes/:id/practice-session/active`; generation and question-editing routes under `/notes/:id/practice-questions` |
| Topic material | `GET/POST /notes/:id/materials`; `POST /notes/:id/materials/text`; individual material read/update/delete routes |
| Subjects | `GET/POST /subjects`; `GET /subjects/:subject/topics` |
| Subject resources | `GET/POST /subjects/:subject/resources`; file download and delete routes under `/:resourceId` |
| Evaluation/speech | `POST /evaluations/feynman`; `POST /transcription`; evaluation history/detail/audio reads |
| Calendar | `GET/POST /calendar/settings`; `GET /calendar/revisions`; CRUD for `/calendar/important-dates` |
| Analytics | `GET /analytics/retention?range=30&subject=...`; `GET /dashboard/summary`, `/dashboard/due-today`, `/dashboard/retention-health` |
| Other modules | Subscription/usage, notifications and notification preferences; billing limitations below apply. |
| Health | `GET /health` readiness (503 if the database is unavailable); `GET /health/live` process liveness |

Subject names in URL paths/query strings must be URL-encoded. Retention history exposes saved `points`, modeled `estimatedPoints`, aligned `revisionPoints`, future-only `forecastPoints` and current estimate metadata.

## Tests and verification

```bash
npm test
npm run test --workspace=@lector/web
npm run build
npm run lint
```

API tests use disposable MongoDB instances and synthetic users, with mocked AI adapters by default. The first MongoDB-memory-server run may need to download a compatible binary and requires local socket access. Frontend tests cover chart geometry/history connectors and revision-update invalidation.

The browser audit harness starts temporary MongoDB, the real API and Vite, with a local AI HTTP fixture. It checks account/session behavior, subject/resource ownership, practice completion, responsive layout, retention/history/forecast, live refresh and accessibility. It does not verify paid-model answer quality.

The existing harness is environment-specific: Chromium uses Google Chrome at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`; Playwright and axe are cached under `/tmp/mindecho-qa-browser/node_modules`. `QA_PLAYWRIGHT_PATH` can override the Playwright module path, but Chrome/axe paths still need adjustment on other setups. Once that tooling is available:

```bash
mkdir -p /tmp/memoroute-browser-qa
QA_EXTRA_CHECKS=true QA_RETENTION_CHECKS=true QA_CHART_CHECKS=true \
  QA_BROWSER_OUTPUT=/tmp/memoroute-browser-qa/chromium.json \
  node --import tsx scripts/qa/browser-smoke.mjs
```

Set `QA_BROWSER=firefox` or `QA_BROWSER=webkit` for the other installed engines. Use fresh output directories to preserve recorded evidence.

Recorded local results from **December 9, 2026**: [167 passing API cases](artifacts/retention/revision-series/README.md), and [27 frontend cases plus 68 browser case/environment executions](artifacts/retention/continuous-history/README.md). These are dated verification records, not a claim that every external integration or device has been accepted. See [AUDIT_PROGRESS.md](docs/AUDIT_PROGRESS.md), [QA_AUDIT_REPORT.md](docs/QA_AUDIT_REPORT.md) and [TESTING_REPORT.md](docs/TESTING_REPORT.md) for the current checkpoint, limitations and historical coverage.

## Infrastructure and current limits

The checked-in Compose file defines:

| Service | Host port | Storage/role |
|---|---|---|
| `web` | 80 | nginx SPA and same-origin API proxy |
| `api` | 3000 | Fastify; persistent audio/resource volume |
| `mongodb` | 27017 | Named database volume |
| `redis` | 6379 | Provisioned infrastructure with a named volume; authentication/session state is stored in MongoDB |
| `jenkins` | 8090; agent port 50000 | Optional CI service with its own volume |

MinIO is **not** defined in the current Compose file. An external S3-compatible service can be configured through the storage environment variables. [Jenkinsfile](Jenkinsfile) and [k8s/](k8s/) contain pipeline/deployment configuration; actual registry, cluster and storage acceptance remain deployment-specific.

Current limitations:

- Subscription/usage APIs and a development mock payment adapter exist. Production checkout is not complete: Stripe checkout is a stub, Stripe webhooks reject events until configured, and mock payments are refused in production. Razorpay is not implemented.
- Reminder records and jobs exist; real email delivery is not implemented. Notification delivery currently uses the mock adapter.
- Flashcards remain planned; the active revision flow uses question sets.
- Empirical memory-model calibration, representative provider-quality evaluation, physical-device/manual screen-reader checks and target-environment CI/cloud-storage acceptance remain open. See the audit checkpoint for details.

## Further documentation

- [Current audit checkpoint](docs/AUDIT_PROGRESS.md)
- [Retention design](docs/RETENTION_DECAY_PLAN.md) and [implementation/verification](docs/RETENTION_DECAY_REPORT.md)
- [Verification evidence index](artifacts/retention/README.md)
- [Revision planning notes](docs/DynamicRevisionPlan.md)
- [Product background](docs/PRODUCT.md)

Design and older audit documents include historical plans; current source and the latest checkpoint determine implemented behavior.

## Project Overview

MemoRoute is an adaptive spaced retention learning system designed to improve knowledge retention through personalized learning techniques.

The system allows users to upload or create study notes, explain concepts using text or voice, and receive AI-powered feedback through the LECTOR engine.

It aims to help students identify gaps in their understanding and improve long-term memory retention.
