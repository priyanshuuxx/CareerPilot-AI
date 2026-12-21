# Test results

See [detailed coverage and environment](docs/TESTING.md), the [interaction audit](docs/INTERACTION_AUDIT.md), and the [benchmark procedure](docs/BENCHMARK.md).

## Latest release checks

| Check | Observed result |
| --- | --- |
| Installation and production build | A fresh archive of `a417497` installed 350 packages with `npm ci`, generated Prisma, and passed lint, typecheck and both workspace builds. The clean Linux ARM64 image build stage installed 349 packages. |
| Database | Migration 00800 applied to both existing local databases. All eight migrations applied inside the image to a fresh disposable PostgreSQL database. Prisma schema diff was empty. A separate upgrade fixture verified that 00800 preserves both historical applications and scopes a canonical identity to each owner. |
| Container | Debian system certificates, OpenSSL and Poppler installed over HTTPS. Image `sha256:f64ca0e4a0d83a16cb74ebc0597f86e5453df37289c540815785b75dbe36a985` served the frontend and reached healthy. The PostgreSQL-backed listing and secure session survived a restart. Redis returned PONG and the application reported its worker available before and after restart. The disposable account and database were removed. |
| Service tests | Fresh network-enabled run with PostgreSQL and Redis: **103 passed across 31 files, 0 skipped**. Includes qualification alternatives, compensation normalization, recruitment risk grading, grounded retrieval traces, bounded mock-interview scoring, prompt-injection resistance, lifecycle taxonomy, normalized entities, per-agent budgets, follow-up scheduling, source freshness/withdrawal persistence, AgentExecution telemetry, SSE framing, calendar contracts, Redis limiting, source boundaries and OpenAI-compatible embedding contracts. |
| Frontend dependency closure | Tailwind v4/Vite, Recharts, Framer Motion and React Testing Library are installed and integrated. Production build and `ui-primitives.test.tsx` (**5 tests**) pass, including notification states and focus behavior. |
| Focused qualification and graph regression | 22 passed, 1 Redis-gated skip via assessment, compensation, extraction and evidence suites. Covers degree/graduation alternatives and annual compensation normalization. |
| Chrome end to end | Fresh run: **9 of 9 scenarios passed in 28.6 seconds**. The 15-screen/two-width/two-theme matrix reported zero selected axe violations and zero horizontal overflows; chart interaction, graph-to-interview, roadmap and assisted-handoff safety branches passed. |
| Dependency advisories | `npm audit --audit-level=high` reported zero vulnerabilities. |
| Production build | `npm run build` passed for API and Vite frontend; output 752.61 kB JavaScript / 20.61 kB CSS (217.89 kB / 5.69 kB gzipped) after normalized entities, SSE live feed and accessibility integrations. |
| Authored benchmark | 14/14 expected decisions, 14/14 repeated imports rejected, 14/14 manual-to-CSV duplicate rejections. See [benchmark timings](docs/BENCHMARK.md). |
| Meaningful workflow benchmark | Fresh run: 14/14 exact outcomes, 14/14 duplicate rejections and cross-input duplicate rejections; evaluation p50 3.61 ms / p95 9.46 ms; draft p50 5.95 ms / p95 8.67 ms; health p50 1.41 ms / p95 1.72 ms. |
| Local frontend/API performance | Chrome navigation recorded 22.7 ms DOMContentLoaded and 22.9 ms load. A fresh 100-request localhost health sample measured 53.33 ms p50, 53.86 ms p95, and 58.96 ms max. |
| Outside this run | Live OpenAI, Gmail and Calendar, third-party form compatibility, hosted CI, remote staging, production load, full screen-reader review and live embedding quality benchmarks. |

The restricted-shell service run could not open loopback ports. The local network-enabled retry passed all tests. Docker initially returned an empty reply while forwarding the port before startup. The readiness retry now handles that transient state in CI. Earlier test records are preserved in [Verification](docs/TESTING.md).
