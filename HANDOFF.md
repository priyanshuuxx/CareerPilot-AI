# Development handoff

The local workflow uses Prisma migrations, PostgreSQL, and optional Redis. Start with the commands in [README](README.md). To exercise the workflow with synthetic data, use [Demo guide](docs/DEMO_GUIDE.md). See [Testing](docs/TESTING.md) for commands and actual results.

Live-provider checks require a Google OAuth test account and explicit authorization for a test send, and an OpenAI test configuration if the paid path is exercised. Run the local demo and Docker build independently of those credentials. The local preview now uses the verified Compose services. The ignored `.env` uses ports 55433 and 56380 because host port 5432 was already in use. Earlier tests also ran on isolated Homebrew services. Docker Hub base-layer downloads prevented finishing the application image build during this session.

Remaining work is recorded in [TASKS](TASKS.md) and [Known limitations](docs/KNOWN_LIMITATIONS.md). The next deployment check is to build the Docker image against a running daemon and migrate a fresh test database before validating OAuth in staging.

## Resumed competition milestone

The prior uncommitted feature work was preserved and verified against the sixth migration. The expanded workflows live in `workspace-features.ts` and `workspace-tools.tsx`. The Playwright helper now separates its executable from the testable library and blocks cross-origin requests, WebSockets, and writes. The moderated demo uses persisted decisions and candidate-reported outcomes. The Deutsche Bank lookup succeeded through the real API with two exact-name registry records and an ambiguous result. This is legal-entity evidence only.

Recent changes include an email workspace for tracked metadata, follow-up drafts, advisory subject categorization, candidate-confirmed PDF profile suggestions, practice answer feedback, approval-gated cover-letter PDF export, AI resume hints, and optional LEI disambiguation. The expanded Chrome and service suites cover these features at varying depths. See [Interaction audit](docs/INTERACTION_AUDIT.md) and [Testing](docs/TESTING.md).

Local application remains at [localhost:5173](http://localhost:5173) on the existing Compose PostgreSQL and Redis. Live Gmail and OpenAI credentials are absent. The organizer's public page confirms the program format. Detailed judging and submission instructions still require the participant materials. Continue with the first open item in [TASKS](TASKS.md) and consult the row-level [Master requirements audit](docs/MASTER_REQUIREMENTS_AUDIT.md).

### Final checkpoint and next executable checks

- Fresh checkout `318950f` passed npm install, six migrations, and the complete build. The final follow-up added retry controls, expanded coverage, simplified the graph filter, and added mobile labeled navigation.
- Final suite had 21 passing service tests and seven passing Chrome scenarios. No selected axe violations across the 60 rendered viewport/theme checks. Dependency audit reported zero.
- Preview at [localhost:5173](http://localhost:5173) uses the running Compose services on ports 55433 and 56380. A separate production-build process on port 4211 was stopped after its persistence check. No test Gmail messages or browser submissions left the workspace.
- Application image remains blocked at the base-image transfer. Compose database and Redis tests passed. Retry `docker build --progress=plain -t careerpilot:local .` once the base image is available, then exercise the image smoke test in CI. Capture output before marking the image requirement verified.
- To validate provider branches, configure the ignored server environment per [Deployment](docs/DEPLOYMENT.md). Use synthetic data. Live Gmail needs separate authorization for the designated test recipient. After this, review the remaining [audit rows](docs/MASTER_REQUIREMENTS_AUDIT.md), including provider-specific job adapters, normalized compensation, Calendar, automated inbox sync, and retention.
