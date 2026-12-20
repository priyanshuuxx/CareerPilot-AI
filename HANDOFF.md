# Development handoff

The local workflow uses Prisma migrations, PostgreSQL, and optional Redis. Start with the commands in [README](README.md). To exercise the workflow with synthetic data, use [Demo guide](docs/DEMO_GUIDE.md). See [Testing](docs/TESTING.md) for commands and actual results.

Live-provider checks require a Google OAuth test account and explicit authorization for a test send, and an OpenAI test configuration if the paid path is exercised. Run the local demo and Docker build independently of those credentials. The local preview now uses the verified Compose services. The ignored `.env` uses ports 55433 and 56380 because host port 5432 was already in use. Earlier tests also ran on isolated Homebrew services. Docker Hub base-layer downloads prevented finishing the application image build during this session.

Remaining work is recorded in [TASKS](TASKS.md) and [Known limitations](docs/KNOWN_LIMITATIONS.md). The next deployment check is to build the Docker image against a running daemon and migrate a fresh test database before validating OAuth in staging.
