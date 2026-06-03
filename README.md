# BranchrOSS

BranchrOSS is an open-source structured AI chat app. Instead of keeping every conversation in one linear transcript, it organizes prompts and assistant replies as connected exchange nodes on a canvas.

The core product promise is clean context: when you continue from a node, the model receives only that node's ancestor path plus the new prompt. Sibling branches stay out of the model context.

## Features

- Project dashboard for creating and opening workspaces.
- Flowing canvas built with React Flow.
- Exchange nodes with one user prompt, one assistant response, and one selected model.
- Child generation from any node without sibling-context bleed.
- Detail panel with Markdown rendering for assistant responses.
- Multi-select context preview for inspecting selected nodes.
- Supabase Auth and Postgres persistence.
- FastAPI backend with OpenRouter model access.

This repository intentionally does not include a public landing page.

## Stack

- Next.js App Router, React, Tailwind CSS.
- React Flow for the canvas.
- FastAPI served from the `api/index.py` entrypoint.
- Supabase Auth and Postgres.
- OpenRouter for LLM generation.
- Pytest for backend tests.

## Repository Layout

- `src/app/`: Next.js routes.
- `frontend/src/`: reusable frontend components and browser-side client code.
- `api/index.py`: FastAPI/Vercel Python function entrypoint.
- `backend/src/branchr/`: backend application code.
- `backend/tests/`: backend tests.
- `infra/supabase/migrations/`: Supabase schema migrations.

## Requirements

- Node.js 20 or newer.
- npm.
- Python 3.11 or newer.
- A Supabase project.
- An OpenRouter API key.

## Environment Variables

Copy `.env.example` to the env file you use locally and fill in your own values.

```bash
cp .env.example .env.local
```

Frontend:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_API_BASE_URL=/api
```

Backend:

```bash
SUPABASE_PROJECT_URL=
SUPABASE_SECRET_KEY=
OPENROUTER_API_KEY=
ENABLE_INVITATION_EMAILS=false
INVITATION_REDIRECT_URL=http://localhost:3000
```

Do not commit real `.env` files. `.gitignore` excludes local environment files by default.

## Local Setup

Install frontend dependencies:

```bash
npm install
```

Install backend dependencies:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Apply the Supabase migrations in `infra/supabase/migrations/` to your Supabase project.

Start the Next.js app:

```bash
npm run dev
```

For split frontend/backend development, run the FastAPI backend separately:

```bash
uvicorn api.index:app --reload
```

Then start the frontend with:

```bash
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000/api npm run dev
```

Open `http://localhost:3000/app`.

## Checks

```bash
npm run lint
npm run typecheck
npm run build
pytest
```

## Deployment Notes

The project is shaped for deployment on Vercel with Next.js and Python functions. Configure the same environment variables in your deployment provider before publishing.

Supabase row-level security and backend validation are part of the expected deployment posture. Review migrations and configure your own Supabase project before exposing the app publicly.

## Clean-Context Rule

The main invariant is that sibling branches must never enter a generation request.

When creating a node:

1. A root node sends only the new user prompt.
2. A child node loads only the selected parent node's ancestor path.
3. The backend sends that ancestor path plus the new user prompt to the model.
4. Sibling nodes are excluded.

Tests for this behavior live in `backend/tests/test_context.py`.

## Security

- Never commit `.env`, Supabase service keys, OpenRouter keys, or user data.
- Treat model output as untrusted before rendering or storing.
- Use your own Supabase and OpenRouter credentials.
- Rotate any credential that may have been copied into logs or committed by mistake.

## License

MIT. See `LICENSE`.
