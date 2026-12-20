# Eligibility, risk and draft benchmark

Run `node scripts/benchmark.mjs` with the development preview running on localhost. The script creates a disposable synthetic workspace, adds representative listings, checks two expected outcomes per listing, repeats each import, prepares safe drafts, and removes its fixtures. It refuses externally hosted URLs.

The baseline preserves eight previously authored examples. The stress cohort adds a bounded experience range, an ambiguous graduation batch, mixed fee wording, an expired deadline, unclear compensation, and text that attempts to override the eligibility result. The dry run performs no external sends. Provider failure and invalid output use separate local service tests. No genuine model input or output is needed for either cohort.

The measured API elapsed time includes local HTTP and PostgreSQL. It excludes the candidate’s reading, review and editing time. The benchmark is authored by the implementation team. It is not an independent estimate of job-market accuracy. Cross-provider deduplication, conflicting source adjudication, and a human timed comparison are separate acceptance gaps.
