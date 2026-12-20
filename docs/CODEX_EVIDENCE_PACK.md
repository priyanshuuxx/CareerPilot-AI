# Codex evidence pack

## Initial foundation

- Request source: user-provided master development prompt, supplied in this session.
- Workspace inspection: repository was empty, on branch `main`, with no commits and no `AGENTS.md` found.
- Files created: initial documentation, environment example, and Docker Compose services.
- Commands executed: workspace listing and Git status/log inspection.
- Tests: none yet. No application code exists at this stage.
- Human decisions: none recorded beyond the scope in the supplied request.

Update this file with actual commands, outcomes, and decisions. Do not infer model names or fabricate historical evidence.

## Competition brief implementation

- Request source was the pasted **CareerPilot AI — Competition-Grade Development Master Prompt**. One exact instruction was “Inspect the existing repository and immediately resolve the npm installation failure.” The original prompt and subsequent commands are retained in the Codex session.
- The model reported by the runtime for this turn was `gpt-6.2-sol`. Prior build-stage model identities were unavailable in the previous evidence.
- Environment diagnosis used `git status`, `npm ping`, `npm cache ls`, npm debug logs, `pg_isready`, and `docker compose ps`. The sandbox DNS failure returned `ENOTFOUND`. An offline and cache-preferred install both hit an unavailable Babel generator range. Switching Vite to its built-in JSX transform restored installation, and the final clean `npm ci` succeeded.
- The implementation added Prisma-backed ownership and migrations, profile and PDF flows, application approvals and simulation, source adapters, Redis discovery scheduling, Gmail, optional OpenAI practice, and supporting UI and tests.
- Browser tests uncovered ambiguous status and save-action locators and three low-contrast controls. The workflow locators and contrast were corrected, and two browser tests passed.
- A dev startup check found an invalid `tsx watch` flag order. The latest entry point uses Node watch with the tsx loader and was started successfully. One clean dependency reinstall temporarily interrupted a running watch process.
- The first npm audit flagged Zod, semver, and Prisma configuration dependencies. Installed patched Zod and scoped overrides, regenerated the lockfile, checked the patched version resolution, repeated the migrations and build, and obtained a clean npm audit.
- Verification includes `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`, and PostgreSQL restart persistence. Counts and performance observations appear in [Testing](TESTING.md). The user authorized local development and test infrastructure. Public deployment, paid usage, and real application sending were outside that authorization.
- Organizer searches did not establish a definitive public competition rubric. The checklist in [Demo guide](DEMO_GUIDE.md) remains provisional.
- Git entries are captured in local Git history. This repository had no prior commits when implementation began.

## Final local validation

- Baseline implementation commit `c629b9c`. Follow-up added single-use password recovery and configurable Compose host ports.
- Docker Desktop started successfully. Default port 5432 was in use, so Compose PostgreSQL and Redis ran on verified alternate loopback ports. Applied all five migrations and reran 13 service and contract tests and three Chrome workflows successfully against Compose services.
- Aborted the application image build during Docker Hub base-layer transfers after nearly three minutes with only a small portion of the large layers downloaded. No image build or staging rollout is claimed.
- The local preview uses the verified Compose services. Its development environment file is ignored by Git. No external applications or paid API requests were made.

## Competition implementation and continuation

- User direction included “Begin by resolving the failed Playwright tests, browser helper refactoring, and company registry verification.” The runtime identifies the model as `gpt-6.2-sol`.
- Preserved the previous working tree and checkpointed as commit `318950f`. Added migration 00600, company and recruiter evidence, application quality and tracking tools, resume review, job decision events, an authorized browser preview helper, and workflow and accessibility tests.
- Diagnosed the Playwright helper's `import.meta` failure under the test runner by splitting the executable and reusable form helper. Fixed contrast failures from the page matrix and ambiguous selectors that matched hidden select options as well as visible status badges.
- Registry testing first saw a Node connection timeout. IPv4 and IPv6 curl probes returned live data. A later direct Node call and the owner-scoped API route succeeded. Deutsche Bank produced two exact-name records, so the app reported ambiguity. Optional LEI filtering provides evidence for disambiguation.
- Ran a clean `git archive` checkout, `npm ci`, Prisma generation, all six migrations into an empty database, lint, typecheck, service/API tests, build, and Chrome. Reran changes against the same independent database. See [Testing](TESTING.md) for counts and measurement scope.
- Read the organizer’s public page and recorded published rules and unknowns in [Competition submission](COMPETITION_SUBMISSION.md). No private invite materials, live Gmail send authorization, or billable model credentials were provided.
