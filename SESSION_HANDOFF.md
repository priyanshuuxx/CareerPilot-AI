# Session handoff

Use the existing repository and preserve its history. See [Progress](PROGRESS.md), [Test Results](TEST_RESULTS.md), and [Next Steps](NEXT_STEPS.md).

Development preview uses localhost port 5173 with PostgreSQL and Redis on local Compose ports 55433 and 56380. The ignored server environment already points to these services. Application tests can use the disposable `careerpilot_release` database in the same service. Provider keys and participant materials are pending, and no external send or submission is authorized.

The old parallel Docker builds began before the repository changes. An image from those builds does not represent the latest code. Verify the final build and run a smoke test with both PostgreSQL and Redis. Check the latest Git commit before recording release evidence.
