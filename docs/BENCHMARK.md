# Eligibility, risk and draft benchmark

Run `node scripts/benchmark.mjs` with the development preview running on localhost. The script creates a disposable synthetic workspace, adds representative listings, checks two expected outcomes per listing, repeats each import, prepares safe drafts, and removes its fixtures. It refuses externally hosted URLs.

The baseline preserves eight previously authored examples. The stress cohort adds a bounded experience range, an ambiguous graduation batch, mixed fee wording, an expired deadline, unclear compensation, and text that attempts to override the eligibility result. The dry run performs no external sends. Provider failure and invalid output use separate local service tests. No genuine model input or output is needed for either cohort.

The measured API elapsed time includes local HTTP and PostgreSQL. It excludes the candidate’s reading, review and editing time. The benchmark is authored by the implementation team. It is not an independent estimate of job-market accuracy. Cross-provider deduplication, conflicting source adjudication, and a human timed comparison are separate acceptance gaps.

## Latest local run

| Measurement | Result |
| --- | --- |
| Expected assessment and safety outcomes | 14/14. Original 8/8, stress 6/6 |
| Exact repeat imports rejected | 14/14 |
| Manual listings rejected on subsequent CSV import | 14/14 |
| Analyze, 14 requests | 4.14 ms median, 17.43 ms p95 |
| Draft, 5 requests | 6.59 ms median, 10.35 ms p95 |
| Health, 30 requests | 1.49 ms median, 4.38 ms p95 |

The separately authored `apps/api/src/independent-evaluation.test.ts` passed all 12 cases on a fresh local PostgreSQL database. It found two defects before fixes were applied: an original deadline overrode an explicit extension, and higher post-training pay obscured lower probation pay. The suite also checks candidate isolation and concurrent draft creation. In the malformed-response and outage cases the provider is simulated. The Greenhouse attribution test in `apps/api/src/discovery.test.ts` verifies timestamp refresh on an existing record when a manual ATS URL and a board import identify the same posting.
