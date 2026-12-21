# Original CareerPilot scope reconciliation

This document separates the compact original product specification in `docs/REQUIREMENTS.md` from the later expanded audit. Competition administration, judging materials and submission forms are not counted as software requirements.

| Original requirement | Mapped evidence | Status |
| --- | --- | --- |
| Candidate profile creation/editing and job-description import | CP-020–028, CP-101 | Verified complete |
| Eligibility results disclose missing facts and cite listing text | CP-036–044 | Verified for deterministic eligibility; live AI assistance remains external |
| Risk assessment reports evidence/uncertainty without unsupported fraud claims | CP-045–051 | Verified complete for evidence-bound deterministic risk controls |
| Personalized draft review and approval before supported send action | CP-056, CP-061–068 | Verified complete locally; live Gmail delivery remains external |
| Application status and evidence tracker | CP-073–077, CP-084–087 | Verified complete |
| Demo mode without paid keys or email sending | CP-087, CP-092–098 | Verified complete |
| Strict TypeScript and boundary validation | CP-006, CP-019 | Verified complete |
| Per-user isolation and authorization | CP-020, CP-100–106, CP-129 | Verified complete with database and replay isolation tests |
| Auditability and secure secret handling | CP-103–109, CP-129 | Verified complete locally; provider activation is separate |
| Responsive accessible UI | CP-091–099, CP-018 | Verified automated coverage; manual screen-reader review remains a production-readiness gap |
| Meaningful tests and regression evidence | CP-017, CP-018, CP-131 | Verified local suites; hosted/live-provider evidence remains open |
| Production-use readiness | CP-010, CP-115, CP-131 | Partial: local Docker/release checks pass, public deployment and manual review are unavailable |

**Original product core:** 11 of 12 rows are verified locally (91.7%). The remaining original-scope gap is production-use readiness, not a missing MVP workflow. The expanded 132-row audit remains useful for implementation detail and external activation, but its competition-administration rows are excluded from this core percentage.
