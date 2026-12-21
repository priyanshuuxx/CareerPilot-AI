# CareerPilot AI

CareerPilot helps students and recent graduates collect jobs, review qualification and risk evidence, prepare an application, and track its history. A private synthetic workspace lets judges exercise the same database and workflow without external credentials.

## Start locally

Use Node.js 24, npm, Docker Compose, and Poppler (`pdftotext`). On macOS, Poppler is available with `brew install poppler`. On Debian or Ubuntu, use `sudo apt-get install poppler-utils`.

```sh
cp .env.example .env
docker compose up -d --wait postgres redis
npm ci
npm run db:generate
npm run db:migrate
npm run dev
```

Open [CareerPilot](http://localhost:5173). For a quick walkthrough, choose **Explore a synthetic demo**. The API readiness endpoint is [port 4000](http://127.0.0.1:4000/api/health). The default Compose credentials are for local development. If default ports are busy, set `CAREERPILOT_POSTGRES_PORT` and `CAREERPILOT_REDIS_PORT` in `.env` and use those same ports in the database and Redis URLs.

## What is available

- Accounts with isolated PostgreSQL workspaces and one-time password recovery, an editable candidate profile, PDF version storage and text extraction, keyword comparison, data export, and account deletion.
- Pasted job descriptions, CSV, public Greenhouse and Lever boards, and independent legal-entity evidence from GLEIF.
- Qualification and risk evidence, interview practice, editable email drafts, explicit approval, application history, and CSV export.
- Demo-only submission and reply simulation. Demo status is labeled in the interface and differs from the real Gmail statuses.
- Gmail OAuth, optional resume attachment, verification in Gmail Sent mail, and manual reply checks. The live flow requires Google configuration and remains unverified in this project.
- Optional OpenAI interview questions with structured output and evidence checks. Local interview practice is always available.
- Redis/BullMQ discovery and draft-preparation schedules, dry runs, and persisted execution results.
- Sourced recruiter contacts, Kanban outcomes, resume review approvals and cover-letter PDF export, browser-assisted preview, and a persisted decision timeline.

See [Demo guide](docs/DEMO_GUIDE.md) for the walkthrough, [Deployment](docs/DEPLOYMENT.md) for environment settings, [Testing](docs/TESTING.md) for results, and [Known limitations](docs/KNOWN_LIMITATIONS.md) for acceptance gaps.

See [Master requirements audit](docs/MASTER_REQUIREMENTS_AUDIT.md) for acceptance status, the [actionable completion matrix](docs/ACTIONABLE_COMPLETION_MATRIX.md) for every incomplete row, and [Competition submission](docs/COMPETITION_SUBMISSION.md) for the organizer’s published requirements and unresolved submission checks.

For a judge walkthrough, start with the [three-minute demo](docs/DEMO_GUIDE.md) and the [provisional judging matrix](JUDGING_MATRIX.md). The [benchmark](docs/BENCHMARK.md) distinguishes synthetic regression evidence from user impact.
