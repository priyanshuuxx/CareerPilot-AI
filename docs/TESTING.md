# Verification

## Results

The latest complete local run used macOS on Apple Silicon, Node.js 24.18.0, npm 11.16.0, PostgreSQL 16, Redis 8.12.0, Poppler 26.11.0, and Chrome 159.0.8154.108.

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
