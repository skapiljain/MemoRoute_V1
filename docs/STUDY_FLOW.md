# Study material and quiz flow

## Local setup

From `MemoRoute_V1`, copy `apps/api/.env.example` to `apps/api/.env`. The example uses the local mock AI and speech providers and disables embeddings, so an OpenAI key is optional for a local trial. Set `LLM_PROVIDER=openai` and add `OPENAI_API_KEY` in `apps/api/.env` for model-generated questions and AI evaluation. Keep that key on the API server only.

Start only the required database with `docker compose up -d mongodb`, then start the web and API servers with `npm run dev:all`. MongoDB is required; Redis is listed in the sample config but is not currently used by the API. Open `http://localhost:45002`. Sign in, add a topic, paste notes or upload a PDF, DOCX, PPTX, TXT, or Markdown file, and start a quiz. Questions can be chosen by type, difficulty, and count. Answers and score history are stored against the signed-in user, and each answer updates the topic's next review date.

No migration is needed: note metadata and cached questions are additive MongoDB fields, while attempts are stored in a new collection created automatically by Mongoose.

## API endpoints

- `POST /api/v1/study/materials` accepts authenticated multipart topic, subject, pasted text, and optional file data.
- `POST /api/v1/study/:noteId/questions` generates or reuses cached questions by type and difficulty.
- `POST /api/v1/study/:noteId/answer` evaluates an answer and updates retention and scheduling.
- `GET /api/v1/study/:noteId/attempts` returns the topic's recent score history.

Searchable PDFs and document text are extracted server-side. Image uploads currently return a clear OCR-not-configured message; paste the image text or use a searchable source for now.
