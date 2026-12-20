# Threat model

| Boundary | Control | Remaining exposure |
| --- | --- | --- |
| Candidate workspace | Opaque expiring server sessions, owner-scoped queries, uniqueness constraints, and cascade deletion | Local rate limiting. Recovery requires a code generated while signed in. Email verification is pending |
| Browser writes | Exact origin checks, same-site HTTP-only cookies, HTTPS secure cookies in production, Helmet, validated JSON | Production TLS and proxy review still required |
| Resume uploads | Size and PDF signature checks, bounded Poppler subprocess, filename validation, private downloads | Keep Poppler patched. Stronger parser process isolation and retention are pending |
| Job URL and feed | User-supplied links are stored. Only fixed provider hosts are fetched, with validated board names, redirects disabled, bounded response size and request time | Provider data remains untrusted. Requests are rate-limited at the API process |
| Gmail credentials | Single-use expiring OAuth state, PKCE, scoped tokens, authenticated encryption bound to the owner, local token removal on disconnect | Verification requirements and live flow pending. Review revocation and rotation in staging |
| Gmail delivery | Approved status, explicit recipient confirmation, owner-scoped attachments, daily count, serializable claim, no retry after uncertain send | A crash may require manual reconciliation in Sent mail. Contact legitimacy requires human review |
| Prompt injection | Listing excerpts are reference data. No model tools. Structured response and literal-evidence checks. Demo never uses the paid service | Output may still contain poor advice. Keep a human in control |
| Background work | Database ownership and schedule state, limited worker concurrency, exponential retry, deduplication | Rate limits are not distributed. Redis should be private and authenticated for deployment |

Account deletion removes database records through foreign-key cascade. Backup retention is a deployment responsibility. Application logs should contain outcomes and error classes without candidate or token data.

## Competition workflow additions

- The registry adapter connects only to GLEIF over HTTPS. Legal name and optional LEI are validated and encoded as query parameters. Response size and duration are bounded. The system stores uncertainty instead of converting a lookup into a listing endorsement.
- The recruiter directory treats addresses as unverified source evidence. Linked jobs, contacts, resume reviews, and decision events inherit workspace ownership.
- Browser assistance uses an isolated local browser context, an explicitly authorized origin, request filtering, and a small allowlist of editable fields. The helper blocks WebSockets and service workers. It never submits. The local handoff JSON contains candidate data and is ignored by Git.
- OpenAI receives bounded job excerpts and limited candidate facts after a deliberate action. Resume suggestions use skill overlaps only. Validation rejects unknown evidence IDs, and the model has no application mutation tools. Model output remains advisory.
- The Gmail quality guard enforces known eligibility and promised attachments before a send. Possible email categories are subject-only hints and never automatically set an interview or rejection outcome.
