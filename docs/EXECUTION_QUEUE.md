# Executable completion queue

Generated from the master audit at checkpoint `1241fab`; the audit now reconciles to 132 rows: 75 verified, 47 partial, 5 missing and 5 externally blocked. Every unfinished row has an explicit owner batch, acceptance source and current status. Rows are removed only after a fresh acceptance run updates the master audit.

| Batch | Requirement IDs | Ownership | Acceptance |
| --- | --- | --- | --- |
| A — backend authorization/reliability | CP-062, CP-063, CP-064, CP-065, CP-071, CP-072, CP-082, CP-084, CP-088, CP-089, CP-104, CP-106, CP-109 | API, persistence, workers | Vitest lifecycle/security/concurrency suites and owner-isolation tests |
| B — AI/evaluation | CP-012, CP-036, CP-038, CP-039, CP-040, CP-041, CP-049, CP-050, CP-057, CP-058, CP-059, CP-078, CP-080, CP-128, CP-129 | Deterministic analysis, grounded AI, interview and replay | Independent evaluation cases, prompt-injection tests, API contracts and Chrome workflow |
| C — frontend/accessibility | CP-003, CP-004, CP-091, CP-092, CP-097, CP-099 | Navigation, state handling, inbox and responsive UI | Component/Chrome interaction tests, keyboard and axe checks |
| D — data/discovery | CP-033, CP-034, CP-035, CP-045, CP-052, CP-101 | Source normalization, freshness, provenance and normalized entities | Discovery/import regressions and PostgreSQL migration tests |
| E — release/evidence | CP-110, CP-111, CP-115, CP-131, CP-132 | Evidence, CI, deployment and competition package | Clean install, build, Docker smoke, benchmark and official-material mapping |
| External/architectural review | CP-002, CP-005, CP-007, CP-009, CP-011, CP-013, CP-014, CP-015, CP-018, CP-029, CP-069, CP-070, CP-117 | Lead with explicit safety/permission boundaries | Implement where locally valuable; otherwise retain documented deviation or external blocker |

The actionable matrix remains the detailed source for each row's acceptance criteria and evidence files.
