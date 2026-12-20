# API

All paths begin with `/api`. The API uses JSON unless indicated, and session cookies authenticate private routes. A request from another browser origin is rejected for write methods. Error responses include an `error` string.

| Routes | Behavior |
| --- | --- |
| `GET /health` | PostgreSQL readiness |
| `POST /auth/register`, `/auth/login`, `/auth/demo`, `/auth/logout` | Establish or revoke a workspace session |
| `POST /account/recovery-code`, `POST /auth/recover` | Generate a one-time code with the current password, or reset the password and revoke existing sessions |
| `GET /session` | Current workspace mode and available services |
| `GET /account/export`, `DELETE /account` | Export JSON or delete owned data |
| `GET /profile`, `PUT /profile` | Read or replace the validated profile |
| `GET /resumes`, `POST /resumes`, `DELETE /resumes/:id` | List, extract, or delete PDF versions |
| `GET /resumes/:id/pdf`, `POST /resumes/:id/compare` | Download an original PDF or compare keywords with a job |
| `GET /jobs`, `POST /jobs`, `POST /jobs/board` | List, import text, or import a board |
| `PATCH /jobs/:id/saved`, `POST /jobs/:id/analyze` | Update a bookmark or inspect qualification and risk evidence |
| `GET /intelligence`, `GET /jobs/:id/interview`, `POST /jobs/:id/interview/ai` | Ranked opportunities, local practice, or opted-in OpenAI practice |
| `GET /applications`, `POST /applications` | List tracked applications or create a reviewed draft |
| `PATCH /applications/:id/draft`, `POST /applications/:id/transition` | Edit the draft or request a valid approval, simulation, or withdrawal transition |
| `GET /gmail`, `POST /gmail/connect`, `GET /gmail/callback`, `DELETE /gmail` | Connection status and OAuth lifecycle |
| `POST /applications/:id/gmail`, `POST /applications/:id/gmail/sync` | Send after explicit approval or check tracked thread metadata |
| `GET /automation`, `POST /automation`, `PATCH /automation/:id`, `DELETE /automation/:id` | List and configure discovery schedules |
| `POST /automation/:id/run` | Queue an immediate discovery import |

Conflict responses use 409. Missing or privately owned resources return 404. Blocked application preparation returns 422. A lost or uncertain Gmail send updates the record and requires manual review. See the [deployment guide](DEPLOYMENT.md) for provider configuration.

## Competition workflow routes

| Routes | Behavior |
| --- | --- |
| `POST /jobs/csv` | Bounded CSV import with deduplication and invalid-row feedback |
| `GET /jobs/:id/company`, `POST /jobs/:id/company` | Owner-scoped registry history and independent lookup |
| `GET /recruiters`, `POST /recruiters`, `PATCH /recruiters/:id`, `DELETE /recruiters/:id` | Manage recruitment contacts and source evidence |
| `POST /jobs/:id/recruiters` | Extract explicit addresses from a listing |
| `POST /jobs/:id/insights`, `GET /jobs/:id/timeline`, `GET /activity` | Grounded suggestions, candidate decision history and execution replay |
| `POST /jobs/:id/practice-feedback` | Local feedback for answer structure |
| `GET /resumes/:id/profile-suggestions` | Return limited proposals for candidate confirmation |
| `GET /resumes/:id/reviews`, `POST /resumes/:id/reviews`, `PATCH /resumes/:id/reviews/:reviewId`, `GET /resumes/:id/reviews/:reviewId/pdf` | Persist reviews, record approval and export approved cover letter |
| `POST /applications/:id/quality`, `POST /applications/:id/handoff`, `PATCH /applications/:id/tracking` | Dry run, browser plan, candidate-reported outcome, notes and dates |
| `GET /mailbox`, `GET /applications/:id/follow-up` | Tracked metadata and follow-up draft |
| `GET /impact`, `GET /providers` | Recorded impact and provider configuration status |
| `GET /automation/:id/preview`, `POST /automation/:id/retry/:runId` | Non-executing preview and deliberate retry of a failed schedule |
