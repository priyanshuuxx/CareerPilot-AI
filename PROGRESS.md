# Sprint progress

- Recovered foundation at `d47b087` and checkpointed the previously interrupted scoring, source dates, provider and release work in `184874a`.
- Verified migration 00700 on development and disposable release databases. Recovered the previous run with 25 passing service tests and seven passing Chrome scenarios.
- Parallel read-only review identified false experience rejections, truncated skill identifiers, mixed-fee masking, stale reimport timestamps, lost onboarding progress, and Gmail token-key rotation failure. Implemented and added focused regressions where possible.
- Expanded the authored benchmark, preserved the original eight scenarios, and added judging and live verification records. See [Test Results](TEST_RESULTS.md) and [known issues](KNOWN_ISSUES.md).
- Added ATS listing identity migration 00800 for manual, CSV, and Greenhouse/Lever board imports that share the same canonical posting. The migration preserves existing applications and reserves the oldest row when prior duplicates exist.
- Ran 12 independently authored cases, fixed deadline supersession and contingent-pay handling, and passed the 42-case full service run. Ran all eight Chrome scenarios, including one-click comparison and 60 viewport/theme checks. See [Test Results](TEST_RESULTS.md).
- Moved the keyless demo and its evidence comparison to the first actions on their screens. Added listing result announcements, fixed project skill boundaries, and corrected the analytics date window.
- Prepared the [submission package](docs/COMPETITION_SUBMISSION.md) and [comparative product review](docs/COMPETITIVE_REVIEW.md). The official scoring rules, entry fields and deadline still await the participant materials.
- Added [ACTIONABLE_COMPLETION_MATRIX.md](docs/ACTIONABLE_COMPLETION_MATRIX.md) for all 67 incomplete audit rows. CSV uploads now pre-deduplicate existing and repeated canonical ATS identities, and API mutations have a bounded per-IP write limiter with `Retry-After` responses. The focused lifecycle case and full integration suite passed with 43 service tests.
- Expanded PDF profile suggestions to extract education, graduation year, CGPA, projects, experience and internships, each requiring explicit candidate confirmation. The audit moved CP-026 from partial to implemented and verified. Focused extraction tests pass 2/2.
- Cross-provider Greenhouse/Lever opportunity identity now deduplicates equivalent canonical ATS postings while preserving the existing application record. Discovery regressions cover the match.
- Added focus management for generated eligibility and interview results. The affected Chrome journey passes and the local 100-request health sample measured 73.52 ms p50 and 74.83 ms p95.
- Added rollback and recovery procedures plus a consolidated live credential request. Latest documentation checkpoint is `8e4abbe` with a clean working tree.
- Added a persisted missing-skill node map to the Career Intelligence Graph: `/api/intelligence` derives unconfirmed listing terms and the graph exposes selectable gap nodes linked to role evidence. CP-127 moved to implemented/verified.
- Strengthened common degree and graduation-alternative checks and normalized monthly/hourly compensation to annual values without inventing FX rates. CP-038/039/033 remain partial where semantic equivalence, currency conversion and market evidence are unavailable.
