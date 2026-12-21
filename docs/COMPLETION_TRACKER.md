# CareerPilot release tracker

The [master audit](MASTER_REQUIREMENTS_AUDIT.md) tracks all 132 product requirements and the [execution queue](EXECUTION_QUEUE.md) identifies open work. [Test results](../TEST_RESULTS.md) distinguish local, fixture and live verification.

| Workstream | Implementation and evidence | Remaining acceptance |
| --- | --- | --- |
| CP-011, CP-012, CP-036, CP-057–059, CP-078 | Responses now requests a bounded evidence tool, returns the matching call output and validates final citations. Transport and replay fixtures cover unknown IDs and aggregate usage across both calls. | Run the configured model against synthetic eligibility, application, resume, recommendations and interview cases. Measure supported claims and citations. |
| CP-009 | Local MiniLM runtime, owner-scoped pgvector persistence and ranking, deterministic fallback and a calibration/evaluation script. | Record real model inference and relevance results. Verify the index plan on realistic data volume. |
| CP-015 | Calendar connect, refresh, disconnect and private event creation, update and cancellation. PostgreSQL and component fixtures exercise boundaries and consent. | Controlled Google account consent and live event verification. |
| CP-029, CP-052 | CP-029 is verified: LinkedIn is intentionally URL-only and approved employer pages are fetched, normalized, deduplicated and withdrawn with provenance. CP-052 retains the separate recruiter/contact-page gap. | CP-029 has no remaining local gate. CP-052 still needs broader independent contact-page coverage. |
| CP-092 | Accessible workspace primitives, loading skeletons, empty/error states, toast/status feedback, keyboard activation and owner-scoped live activity feed are covered by RTL and Chrome checks. | No local acceptance gate remains; manual screen-reader review is tracked separately under release readiness. |
| CP-071, CP-072, CP-097 | Consent-gated worker checks tracked Gmail thread metadata, deduplicates replies and exposes status in the workspace. | Live Gmail sync, test-send approval and unrestricted inbox scope. |
| CP-062 | Opt-in policy status and approval evidence are persisted consistently. Chrome checks candidate configuration after reload. PostgreSQL checks approval evidence, custom answers and payment guards. | Verified for draft approval. Live delivery is tracked separately. |
| CP-088, CP-089, CP-106, CP-129 | PostgreSQL serializes claims per owner and agent. The API verifies role changes on subsequent requests, limits administrative audit fields and protects replay ownership. The activity UI can open traces. | Expand orchestration and replay across all agents and run hosted multi-process acceptance. |
| CP-110, CP-111, CP-132 | Organizer messages and the Starter Kit were recovered. See the [official traceability matrix](OFFICIAL_COMPETITION_REQUIREMENTS.md). | The project form returned HTTP 401. The participant will provide the authenticated form. Obtain the contest rubric and deadline where published. |
| CP-115, CP-131 | Existing Docker, worker, migrations and CI workflows support release preparation. | Public HTTPS deployment, managed-service configuration, hosted CI, production load and manual screen-reader acceptance. |

The remaining eligibility, compensation, risk, application and workspace criteria are listed individually in the master audit. Retain partial status wherever the original acceptance criteria exceed the evidence.
