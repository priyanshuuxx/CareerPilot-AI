# Session handoff

Use the existing repository and preserve its history. See [Progress](PROGRESS.md), [Test Results](TEST_RESULTS.md), and [Next Steps](NEXT_STEPS.md).

Development preview uses localhost port 5173 with PostgreSQL and Redis on local Compose ports 55433 and 56380. The ignored server environment already points to these services. Application tests can use the disposable `careerpilot_release` database in the same service. Provider keys and participant materials are pending, and no external send or submission is authorized.

Code checkpoint `a417497` includes the production health check and CI readiness retry, Greenhouse and Lever listing identity migration 00800, deterministic assessment fixes, the independent suite, and the guided comparison. The release passed fresh migration, schema diff, secure-session restart, PostgreSQL persistence and Redis worker availability. See [Test Results](TEST_RESULTS.md) for the image revision and test counts.

Run `docker compose up -d --wait postgres redis && npm run dev` to reopen the local demonstration. See the [submission package](docs/COMPETITION_SUBMISSION.md) for the walkthrough and review materials. Public staging, live providers and official submission decisions remain pending.
