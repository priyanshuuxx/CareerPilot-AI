# Development handoff

The local workflow uses Prisma migrations, PostgreSQL, and optional Redis. Start with the commands in [README](README.md). To exercise the workflow with synthetic data, use [Demo guide](docs/DEMO_GUIDE.md). See [Testing](docs/TESTING.md) for commands and actual results.

The production Linux ARM64 image passed the secure-session and persistence restart smoke test, all eight migrations and schema comparison, and Redis availability. The local preview uses Compose on ports 55433 and 56380. See [Test Results](TEST_RESULTS.md) for measured release evidence.

Live-provider checks require an OpenAI project key and model, a Google OAuth test client and account, plus separate authorization for a test email to a designated recipient. Submission checks need the organizer’s participant materials. The [submission package](docs/COMPETITION_SUBMISSION.md), [TASKS](TASKS.md) and [Known limitations](docs/KNOWN_LIMITATIONS.md) record remaining work.

## Resumed competition milestone

The prior uncommitted feature work was preserved and verified against the sixth migration. The expanded workflows live in `workspace-features.ts` and `workspace-tools.tsx`. The Playwright helper now separates its executable from the testable library and blocks cross-origin requests, WebSockets, and writes. The moderated demo uses persisted decisions and candidate-reported outcomes. The Deutsche Bank lookup succeeded through the real API with two exact-name registry records and an ambiguous result. This is legal-entity evidence only.

Recent changes include an email workspace for tracked metadata, follow-up drafts, advisory subject categorization, candidate-confirmed PDF profile suggestions, practice answer feedback, approval-gated cover-letter PDF export, AI resume hints, and optional LEI disambiguation. The expanded Chrome and service suites cover these features at varying depths. See [Interaction audit](docs/INTERACTION_AUDIT.md) and [Testing](docs/TESTING.md).

Local application remains at [localhost:5173](http://localhost:5173) on the existing Compose PostgreSQL and Redis. Live Gmail and OpenAI credentials are absent. The latest checkpoint is `bec8c84`, which includes normalized profile/job-source entities with idempotent legacy backfill, owner-scoped administrative RBAC, the owner-scoped live activity feed, complete lifecycle taxonomy, scheduled retention, parameterized auth limits, safe allowlisted tool calling, isolated agent execution metadata, owner-scoped low-level replay, the OpenAI-compatible embedding contract, and resilient Docker npm registry retries. The audit records 99 verified, 26 partial, 2 missing and 5 externally blocked rows. Fresh network-enabled service verification reports **111 API tests across 34 files**; production build and dependency audit pass. A fresh Chrome run passed **9/9 scenarios** with zero selected axe violations. A fresh production image `careerpilot-local-verify:bec8c84` built and passed a PostgreSQL-backed `/api/health` smoke test. The remaining missing rows are pgvector semantic ranking (migration boundary is prepared) and authorized LinkedIn/company-site ingestion.

### Earlier local checkpoint

- Fresh checkout `318950f` passed npm install, six migrations, and the complete build. The final follow-up added retry controls, expanded coverage, simplified the graph filter, and added mobile labeled navigation.
- Final suite had 21 passing service tests and seven passing Chrome scenarios. No selected axe violations across the 60 rendered viewport/theme checks. Dependency audit reported zero.
- Preview at [localhost:5173](http://localhost:5173) uses the running Compose services on ports 55433 and 56380. A separate production-build process on port 4211 was stopped after its persistence check. No test Gmail messages or browser submissions left the workspace.
- Base-image transfers had blocked the earlier application build. This sprint resolved the local blocker using a digest-matched Node mirror and Debian HTTPS. Hosted CI and public staging still require verification.
- To validate provider branches, configure the ignored server environment per [Deployment](docs/DEPLOYMENT.md). Use synthetic data. Live Gmail needs separate authorization for the designated test recipient. After this, review the remaining [audit rows](docs/MASTER_REQUIREMENTS_AUDIT.md), including provider-specific job adapters, normalized compensation, Calendar, automated inbox sync, and retention.
