# Decision log

## 2026-12-20 — MVP begins with candidate-controlled workflow

Use imported job descriptions and deterministic eligibility rules as the first workflow. Broad job-board automation and unsupervised sending carry access, accuracy, and user-consent risks. Revisit integrations individually when permitted APIs and authorization flows are known.

## 2026-12-20 — Persistence, sends, and provider boundaries

- PostgreSQL owns the candidate workspace and application state. Redis owns discovery scheduling and queue execution only.
- Application email is a user-edited draft followed by explicit approval and a separate user-confirmed Gmail send. A failed or uncertain send cannot be repeated automatically. A Gmail Sent record is required before promotion to applied.
- Use text evidence and conservative uncertainty in the local assessment. OpenAI is optional, receives bounded job excerpts only, and cannot call any tools or mutate application state.
- Keep the synthetic mode on the same schema and services as regular accounts and use distinct simulated statuses.
- Pin patched transitive dependencies where required. Confirm installed versions with `npm ls` and exercise Prisma generation, migrations, lint, tests, build, and npm audit.
