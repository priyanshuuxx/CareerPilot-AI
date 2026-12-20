# Architecture

```mermaid
flowchart LR
  Browser["React + Vite"] -->|same-origin REST| API["Express + Zod"]
  API -->|Prisma| DB[(PostgreSQL)]
  API --> Queue["BullMQ discovery queue"]
  Queue --> Redis[(Redis)]
  Queue --> API
  API -->|read-only| Boards["Greenhouse / Lever"]
  API -->|consented interview excerpts| OpenAI
  API -->|approved send and metadata| Gmail
  API -->|PDF text extraction| Poppler
```

The dev server proxies the API. Express can serve the Vite build under the same origin in production. The API owns session authentication, validation, and user isolation. PostgreSQL is the source of truth for profiles, resumes, job imports, application events, discovery runs, and integrations. Redis coordinates discovery and retry. Compose uses a pgvector-capable database image. Semantic indexing is pending.

The process runs the discovery worker alongside the API. A recurring queue tick finds due schedules. Worker results and the schedule advancement commit together after a board fetch. Job identity is unique per user and per provider listing. Application identity is unique per job. Gmail uses an application status claim before issuing a send request.

## Application workflow

```mermaid
stateDiagram-v2
  [*] --> awaiting_approval: prepare draft after risk and eligibility review
  awaiting_approval --> approved: candidate approves
  awaiting_approval --> withdrawn
  approved --> withdrawn
  approved --> simulated: synthetic workspace only
  simulated --> simulated_reply: synthetic workspace only
  approved --> sending: confirmed recipient and send authority
  sending --> applied: message verified in Gmail Sent
  sending --> delivery_uncertain: unconfirmed outcome
  delivery_uncertain --> applied: manual thread sync confirms
  applied --> recruiter_replied: tracked thread metadata
```

## Competition evidence paths

The workspace service records registry checks, recruiter-address provenance, AI and deterministic decisions, and resume reviews. The tracker separates Gmail-verified status, explicit simulation, and candidate-reported evidence. Owner-scoped activity and impact endpoints reconstruct history. The browser assistant is a separate local preview process using a candidate-approved plan. It has no submission capability.

Gmail metadata and GLEIF lookups have independent provider boundaries. Workflows may report an ambiguous result or unavailable provider. A configured OpenAI model produces suggestions from bounded evidence. It has no access to application approval or submission actions.
