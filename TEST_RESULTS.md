# Test results

## Frozen release verification (2026-12-20)

`git archive` of the release candidate was extracted to a clean temporary directory. After `npm ci --ignore-scripts` and `npm run db:generate`, fresh `npm run typecheck` and `npm run build` both passed. The initial typecheck before Prisma generation failed only because a clean checkout has no generated Prisma client; the documented `db:generate` step resolved that expected setup condition.

See [detailed coverage and environment](docs/TESTING.md), the [interaction audit](docs/INTERACTION_AUDIT.md), and the [benchmark procedure](docs/BENCHMARK.md).

## Latest release checks

The integrated release candidate passed 125 PostgreSQL/Redis API tests across 38 files and seven frontend component tests. The service run includes an open event stream that receives newly committed owner activity and excludes another account’s activity. Chrome passed all nine scenarios after rebuilding and using the configured origin for synthetic-account cleanup. Lint, typecheck and production builds passed. The production image built and returned HTTP 200 for the frontend and database-connected API health from inside the container. The registry audit returned zero advisories for the committed dependency graph. Live-provider checks, representative semantic quality and public deployment remain open.

The workflow benchmark passed 14/14 expected outcomes, 14/14 repeat imports and 14/14 CSV duplicate checks. Assessment latency was 3.74 ms p50 and 7.25 ms p95. Draft preparation was 6.07 ms p50 and 8.95 ms p95. The production image reported 17 migrations and zero pending on the local database. Image `careerpilot-local-verify:f767328` returned HTTP 200 for the frontend and PostgreSQL-connected health endpoint. The final Chrome run passed 9/9 scenarios in 36.2 seconds.

| Check | Observed result |
| --- | --- |
| Installation and production build | Fresh workspace verification passed `npm run typecheck` and `npm run build`; the production Docker image `careerpilot-local-verify:2c2cf9a` also built successfully after diagnosing registry idle timeouts and configuring the Debian build to use the reachable npm mirror with bounded retries. |
| Database | Migration 00800 applied to both existing local databases. All eight migrations applied inside the image to a fresh disposable PostgreSQL database. Prisma schema diff was empty. A separate upgrade fixture verified that 00800 preserves both historical applications and scopes a canonical identity to each owner. |
| Container | Fresh image `careerpilot-local-verify:bec8c84` built successfully and started with PostgreSQL/Redis on the local Compose ports; `/api/health` returned `{"status":"ok","database":"connected"}` before clean shutdown. |
| Service tests | Fresh run with PostgreSQL and Redis and `AUTH_RATE_LIMIT=1000`: **125 passed across 38 files, 0 skipped**. Includes model tool-call contracts, live local event delivery, owner-isolated replay, policy approval, Google Calendar contracts, Gmail scheduling and pgvector persistence. |
| Frontend dependency closure | Tailwind v4/Vite, Recharts, Framer Motion and React Testing Library are installed and integrated. Fresh `npx vitest run apps/web/src/ui-primitives.test.tsx` passed **6 tests**, including replay states, notification states, keyboard focus and EventSource live-feed teardown. |
| Fresh service regression | With PostgreSQL and Redis restored, all **125 tests across 38 files passed** using `npm --workspace apps/api test -- --no-file-parallelism` against the disposable `careerpilot_release` database after applying all 17 migrations. Redis was cleared only for synthetic rate-limit state. |
| Production build | Fresh `npm run build` passed for API and web; Vite emitted only the existing Framer Motion `use client` notices and a bundle-size advisory. A subsequent fresh `npm audit --audit-level=high` could not complete because the npm advisory endpoint reset the network connection; the last successful audit remains 0 vulnerabilities. |
| Dependency audit retry | Fresh `npm audit --audit-level=high` completed successfully after registry recovery: **0 vulnerabilities**. |
| Fresh Docker release gate | `careerpilot-final-verify:3c02778` built successfully, reported no pending migrations, and returned `{"status":"ok","database":"connected"}` plus HTTP 200 for the served frontend. |
| Focused qualification and graph regression | 22 passed, 1 Redis-gated skip via assessment, compensation, extraction and evidence suites. Covers degree/graduation alternatives and annual compensation normalization. |
| Chrome end to end | Fresh run: **9 of 9 scenarios passed in 28.6 seconds**. The 15-screen/two-width/two-theme matrix reported zero selected axe violations and zero horizontal overflows; chart interaction, graph-to-interview, roadmap and assisted-handoff safety branches passed. |
| Dependency advisories | `npm audit --audit-level=high` reported zero vulnerabilities. |
| Production build | `npm run build` passed for API and Vite frontend; output 752.61 kB JavaScript / 20.61 kB CSS (217.89 kB / 5.69 kB gzipped) after normalized entities, SSE live feed and accessibility integrations. |
| Authored benchmark | 14/14 expected decisions, 14/14 repeated imports rejected, 14/14 manual-to-CSV duplicate rejections. See [benchmark timings](docs/BENCHMARK.md). |
| Meaningful workflow benchmark | Fresh run: 14/14 exact outcomes, 14/14 duplicate rejections and cross-input duplicate rejections; evaluation p50 3.61 ms / p95 9.46 ms; draft p50 5.95 ms / p95 8.67 ms; health p50 1.41 ms / p95 1.72 ms. |
| Local frontend/API performance | Chrome navigation recorded 22.7 ms DOMContentLoaded and 22.9 ms load. A fresh 100-request localhost health sample measured 53.33 ms p50, 53.86 ms p95, and 58.96 ms max. |
| Outside this run | Live OpenAI, Gmail and Calendar, third-party form compatibility, hosted CI, remote staging, production load, full screen-reader review and live embedding quality benchmarks. |

The restricted-shell service run could not open loopback ports. The local network-enabled retry passed all tests. Docker initially returned an empty reply while forwarding the port before startup. The readiness retry now handles that transient state in CI. Earlier test records are preserved in [Verification](docs/TESTING.md).
