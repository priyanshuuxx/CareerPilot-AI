# Development handoff

The local workflow uses Prisma migrations, PostgreSQL, and optional Redis. Start with the commands in [README](README.md). To exercise the workflow with synthetic data, use [Demo guide](docs/DEMO_GUIDE.md). See [Testing](docs/TESTING.md) for commands and actual results.

Live-provider checks require a Google OAuth test account and explicit authorization for a test send, and an OpenAI test configuration if the paid path is exercised. Run the local demo and Docker build independently of those credentials. The development machine had a Docker CLI and Compose plugin with no connected daemon, so test infrastructure used isolated Homebrew PostgreSQL and Redis.

Remaining work is recorded in [TASKS](TASKS.md) and [Known limitations](docs/KNOWN_LIMITATIONS.md). The next deployment check is to build the Docker image against a running daemon and migrate a fresh test database before validating OAuth in staging.
