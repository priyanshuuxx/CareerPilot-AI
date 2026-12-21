# Decision log

## 2026-12-20 — MVP begins with candidate-controlled workflow

Use imported job descriptions and deterministic eligibility rules as the first workflow. Broad job-board automation and unsupervised sending carry access, accuracy, and user-consent risks. Revisit integrations individually when permitted APIs and authorization flows are known.

## 2026-12-20 — Persistence, sends, and provider boundaries

- PostgreSQL owns the candidate workspace and application state. Redis owns discovery scheduling and queue execution only.
- Application email is a user-edited draft followed by explicit approval and a separate user-confirmed Gmail send. A failed or uncertain send cannot be repeated automatically. A Gmail Sent record is required before promotion to applied.
- Use text evidence and conservative uncertainty in the local assessment. OpenAI is optional, receives bounded job excerpts only, and cannot call any tools or mutate application state.
- Keep the synthetic mode on the same schema and services as regular accounts and use distinct simulated statuses.
- Pin patched transitive dependencies where required. Confirm installed versions with `npm ls` and exercise Prisma generation, migrations, lint, tests, build, and npm audit.

## 2026-12-20 — Competition verification and source boundaries

- Use GLEIF for independent legal-entity evidence. Preserve ambiguity, document uncertainty, and allow a candidate to supply a known LEI. A legal-entity match leaves domain, listing, and recruiter authority unverified.
- Use the candidate’s browser for assisted preview with a fixed permitted origin. Restrict filled inputs and block writes. Candidate-supplied outcome references have a separate status from Gmail-confirmed and simulated outcomes.
- Use server-controlled OpenAI credentials and Structured Outputs. Candidate consent gates the listing excerpts and minimal profile facts. Preserve deterministic eligibility and manual application approval.
- Store job decision events, review approvals, scheduled run outcomes, and candidate-reported pipeline events. Compute impact from these records and label time estimates separately.

## Final sprint architecture deviations

- Keep native controls and the existing CSS in place of Tailwind and shadcn/ui. The original technology rows remain visible. Native controls provide accessible form behavior and the Chrome matrix verifies the interface.
- Keep hash navigation and native fetch instead of adding React Router and TanStack Query. Browser history, refresh and API error handling are covered. Query caching and invalidation are handled explicitly in the workspace.
- Keep the accessible native activity chart and CSS rather than replacing them with Recharts and Framer Motion. Chart data comes from persisted activity. No motion framework is needed for the current interaction.
- Retain Vitest, Supertest and Chrome functional tests as the primary suites. The React Testing Library row remains visible as a deviation.
- Limit OpenAI retry to short, explicit transient rejections. A timeout or uncertain billing outcome does not trigger an automatic second request. Capture actual reported model tokens and elapsed time once credentials are configured.
- Deduplicate CSV imports before the Prisma write. Existing fingerprints and canonical Greenhouse or Lever identities are checked per owner, repeated rows in one batch are counted as duplicates, and a duplicate cannot abort a fresh row in the same upload.
- Apply a bounded in-memory write limiter to API mutations. Authentication retains its tighter limit, origin checks remain in place, and the response includes `Retry-After` when a client exceeds 120 writes in one minute. A distributed limiter is still required for multi-instance deployment.

## Applicability decisions for the eight missing technology or source rows

- CP-002 and CP-005 remain architectural deviations. Native controls, CSS, and HTML meters provide the tested accessible surface without adding a utility CSS or animation dependency. The audit and completion matrix keep the original requested stack visible.
- CP-007 remains deferred because the product has no requirement for a live multi-user feed. Activity replay is persisted and refreshable, and adding a socket channel would increase deployment and authorization surface without improving the single-candidate workflow.
- CP-009 remains deferred because deterministic evidence matching is the current safety gate. pgvector is available in the database image, but an embedding model, migration, distance threshold, and independent validation set are required before semantic similarity could influence a candidate decision.
- CP-015 remains deferred because Calendar access is outside the demonstrated job-screening and application-approval lifecycle and would require a separate OAuth scope and permission review.
- CP-018 remains a test-stack deviation. The browser suite and API contract tests cover the current product entry points. Adding React Testing Library without component-level seams would create shallow duplication rather than stronger acceptance evidence.
- CP-029 remains a source-policy boundary: direct scraping of LinkedIn and company sites requires provider permission and legal or terms-of-service review. CP-030 now has named permission-safe adapters for user-pasted listings from the requested job boards; no scraping or access-control bypass is performed.
- CP-009 was evaluated against the current recommendation path. The repository has pgvector available, but no authorized embedding provider or independent semantic validation set is configured; deterministic evidence matching remains safer and is benchmarked at 14/14 exact outcomes. pgvector will not influence decisions until a real embedding model and validation threshold exist.
