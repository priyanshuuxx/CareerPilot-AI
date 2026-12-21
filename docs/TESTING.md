# Verification

The [latest release results](../TEST_RESULTS.md) record 42 service tests, eight Chrome scenarios, the eight-migration container test, schema consistency, and the restart smoke test. The runs below document earlier milestones.

## Initial results

This local run used macOS on Apple Silicon, Node.js 24.18.0, npm 11.16.0, PostgreSQL 16, Redis 8.12.0, Poppler 26.11.0, and Chrome 159.0.8154.108.

| Check | Result |
| --- | --- |
| Clean `npm ci` | Passed |
| `npm run db:generate`, `npm run db:migrate` | Passed. All five migrations applied to a fresh database and to the Compose database. No pending migrations after restarting PostgreSQL |
| Persistence after restart | Synthetic database record survived a full PostgreSQL restart, then was removed |
| `npm run lint`, `npm run typecheck`, `npm run build` | Passed |
| `npm test` with PostgreSQL and Redis | 13 passed across 5 test files with both standalone and Compose services |
| `npm run test:e2e` with Chrome | 3 passed against Compose services |
| axe scan | No violations reported for tested WCAG A/AA tags on the mobile discovery screen |
| `npm audit --audit-level=high` | Zero vulnerabilities reported after dependency updates |
| Live read-only job imports | Greenhouse 25 GitLab records after a timeout recovery. Lever nine demo records, one incomplete record skipped |
| Compose infrastructure | PostgreSQL and Redis containers healthy. Containerized application image unverified due to slow Docker Hub base-image downloads |
| Gmail and OpenAI | Contract tests passed. Live authorization, billing, and responses were outside this local verification |

The browser recorded about 42.1 ms to DOMContentLoaded and 42.3 ms to load for one local production-build navigation. This is a single localhost measurement. Vite reported the production entry bundle at 183.08 kB JavaScript (56.62 kB gzip) and 8.38 kB CSS (2.62 kB gzip). No Lighthouse score or load test was collected.

## Run the checks

Use a migrated, disposable PostgreSQL database and a dedicated Redis instance. Tests create synthetic records and clean up their accounts. Database and Redis integration scenarios skip if `TEST_DATABASE_URL` or `TEST_REDIS_URL` is absent. The browser suite needs `DATABASE_URL`; set `REDIS_URL` to exercise the scheduling UI. Install browser dependencies with `npx playwright install chromium`, or set `PLAYWRIGHT_CHROME_CHANNEL=chrome` to use installed Chrome.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm audit --audit-level=high
```

Coverage includes authentication, one-time account recovery and isolation, application uniqueness and status transitions, real PDF extraction, adapter normalization and upstream errors, persistent worker retry, OAuth token encryption and Gmail metadata contracts, structured AI validation, and a synthetic browser lifecycle. See [Interaction audit](INTERACTION_AUDIT.md) for browser coverage limits.

## Competition continuation verification

A clean archive of commit `318950f` installed 350 packages with `npm ci`, generated Prisma, applied six migrations to an empty Compose PostgreSQL database, and passed lint, typecheck, the production builds, 21 service tests, and six Chrome scenarios. The working tree was then retested with the expanded interaction suite.

| Check | Latest local evidence |
| --- | --- |
| PostgreSQL and Redis | Both containers healthy on localhost. Clean and upgrade migration paths passed |
| Unit and service tests | 21 passed across six files, with live PostgreSQL and Redis plus provider fixtures |
| Chrome | Seven scenarios on local Chrome 159. Matrix visits 15 workspace screens at 1280 px and 390 px in both themes |
| Accessibility | No violations reported by the selected WCAG axe tags in the passing page matrix. No horizontal document overflow detected |
| GLEIF | Live app route returned HTTP 201 and two exact legal-name matches for Deutsche Bank. Result retained as ambiguous |
| Browser helper | Loopback-only test destination. Filled two allowed fields and blocked the attempted write |
| npm audit | Zero known vulnerabilities reported by npm |
| Local health latency | 30 warmed sequential requests. Median 3.5 ms, p95 7.9 ms |
| Frontend build | 219.97 kB JavaScript and 11.97 kB CSS, 66.08 kB and 3.34 kB gzip |
| Chrome navigation | One local run recorded approximately 27 ms to DOMContentLoaded. No load, remote or Lighthouse benchmark is implied |
| Gmail and OpenAI | Local contract and output tests only. Live credentials and authorization absent |

The Chrome matrix uses application renders and screenshot artifacts. Tests cover only the named paths in the [interaction audit](INTERACTION_AUDIT.md). The standalone application image and externally hosted CI execution are distinct from Compose database/cache verification.

A separate local process running the built API was stopped and restarted against the fresh Compose database. The same session cookie returned all three original synthetic listing IDs after restart. The synthetic account was removed after the test.

The application image build remained unverified. Docker Hub and the byte-identical public ECR and Google mirrors exposed the official base image manifest. Docker Desktop transferred roughly 30 MB of a 51 MB layer after more than 20 minutes. A bounded direct Google mirror fetch timed out after 35 seconds having transferred 1.49 MB. CI includes the application image build and smoke test for a runner with a working download path.
