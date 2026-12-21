# CareerPilot AI submission evidence index

This index is a judge-facing map of reproducible local evidence. It does not claim live-provider or official-rubric compliance where the required authorization or participant materials are unavailable.

## Product journey

| Stage | Demonstration | Evidence |
| --- | --- | --- |
| Discover | Import and compare synthetic listings | `tests/e2e/competition.spec.ts`, `docs/DEMO_GUIDE.md` |
| Decide | Eligibility, qualification alternatives, compensation and scam-risk evidence | `apps/api/src/assessment.test.ts`, `apps/api/src/independent-evaluation.test.ts` |
| Verify | Company and recruiter provenance | `apps/api/src/company.test.ts`, `tests/e2e/competition.spec.ts` |
| Prepare | Resume comparison, cover-letter review, application quality checks | `apps/api/src/resume-matching.test.ts`, `apps/api/src/quality.test.ts` |
| Approve | Human approval and owner-scoped audit records | `apps/api/src/competition.test.ts`, `apps/api/src/lifecycle.test.ts` |
| Handoff | Named-field browser preview that blocks unauthorized writes | `tests/e2e/handoff.spec.ts`, `scripts/assist-form.mjs` |
| Track | Kanban transitions, simulated submission/reply and follow-up | `tests/e2e/competition.spec.ts`, `apps/api/src/competition.test.ts` |
| Learn | Career graph, interview practice, impact chart and roadmap | `apps/web/src/workspace-tools.tsx`, `tests/e2e/competition.spec.ts` |

## Fresh verification commands

```bash
npm run typecheck
npm test
npx vitest run apps/web/src/ui-primitives.test.tsx
npm run build
PLAYWRIGHT_CHROME_CHANNEL=chrome npm run test:e2e
npm audit --audit-level=high
```

The latest recorded run is in [`TEST_RESULTS.md`](../TEST_RESULTS.md). Synthetic external actions are explicitly labelled and no real application email is sent by the demo.

## Security and operations evidence

- [`THREAT_MODEL.md`](THREAT_MODEL.md) — threat boundaries and mitigations.
- [`DEPLOYMENT.md`](DEPLOYMENT.md) — Compose, worker, readiness and rollback procedures.
- [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md) — system and persistence boundaries.
- [CI workflow](../.github/workflows/ci.yml) — migrations, typecheck/build, tests, audit and container smoke stages.

## Unavailable evidence

Live OpenAI, Gmail, Calendar, restricted recruitment providers, public HTTPS hosting, hosted CI execution and the official Starter Kit/submission form remain authorization- or material-dependent. They are listed as blockers in [`OFFICIAL_COMPETITION_REQUIREMENTS.md`](OFFICIAL_COMPETITION_REQUIREMENTS.md) and are not represented as passing evidence.
