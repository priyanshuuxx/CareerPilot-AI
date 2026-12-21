# Sprint progress

- Recovered foundation at `d47b087` and checkpointed the previously interrupted scoring, source dates, provider and release work in `184874a`.
- Verified migration 00700 on development and disposable release databases. Recovered the previous run with 25 passing service tests and seven passing Chrome scenarios.
- Parallel read-only review identified false experience rejections, truncated skill identifiers, mixed-fee masking, stale reimport timestamps, lost onboarding progress, and Gmail token-key rotation failure. Implemented and added focused regressions where possible.
- Expanded the authored benchmark, preserved the original eight scenarios, and added judging and live verification records. See [Test Results](TEST_RESULTS.md) and [known issues](KNOWN_ISSUES.md).
- Added ATS listing identity migration 00800 for manual, CSV, and Greenhouse/Lever board imports that share the same canonical posting. The migration preserves existing applications and reserves the oldest row when prior duplicates exist.
- Ran 12 independently authored cases, fixed deadline supersession and contingent-pay handling, and passed the 42-case full service run. Ran all eight Chrome scenarios, including one-click comparison and 60 viewport/theme checks. See [Test Results](TEST_RESULTS.md).
- Moved the keyless demo and its evidence comparison to the first actions on their screens. Added listing result announcements, fixed project skill boundaries, and corrected the analytics date window.
- Prepared the [submission package](docs/COMPETITION_SUBMISSION.md) and [comparative product review](docs/COMPETITIVE_REVIEW.md). The official scoring rules, entry fields and deadline still await the participant materials.
