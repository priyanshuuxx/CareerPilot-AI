# Session handoff

Use the existing repository and preserve its history. See [Progress](PROGRESS.md), [Test Results](TEST_RESULTS.md), and [Next Steps](NEXT_STEPS.md).

Development preview uses localhost port 5173 with PostgreSQL and Redis on local Compose ports 55433 and 56380. The ignored server environment already points to these services. Application tests can use the disposable `careerpilot_release` database in the same service. Provider keys and participant materials are pending, and no external send or submission is authorized.

Code checkpoint `cc9bc00` includes the production health check and CI readiness retry, Greenhouse and Lever listing identity migration 00800, deterministic assessment fixes, cross-provider opportunity identity, structured resume extraction, result focus management, and the independent suite. The release passed fresh migration, schema diff, secure-session restart, PostgreSQL persistence and Redis worker availability. See [Test Results](TEST_RESULTS.md) for the image revision and test counts.

Run `docker compose up -d --wait postgres redis && npm run dev` to reopen the local demonstration. See the [submission package](docs/COMPETITION_SUBMISSION.md) for the walkthrough and review materials. Public staging, live providers and official submission decisions remain pending.

The next safe local command is `TEST_DATABASE_URL=postgresql://careerpilot:careerpilot_dev@127.0.0.1:55433/careerpilot_release TEST_REDIS_URL=redis://127.0.0.1:56380 npm test`. The full release evidence is already recorded in [Test Results](TEST_RESULTS.md). Do not rerun the Docker build unless the image or Dockerfile changes.

## Release continuation

The integration checkpoint is `2987d6f`. The follow-up checkpoint is `f767328`. The latest release evidence checkpoint is `673e540`; the working audit is 100 verified, 27 partial, zero missing and five externally blocked.

- Start with [Completion tracker](docs/COMPLETION_TRACKER.md) and [Execution queue](docs/EXECUTION_QUEUE.md).
- Run `npm run lint`, `npm run typecheck`, `npm run build`, then `PLAYWRIGHT_CHROME_CHANNEL=chrome npm run test:e2e`. Set `PLAYWRIGHT_PORT` if the default port is in use. Run service tests with `TEST_DATABASE_URL` and `TEST_REDIS_URL` targeting the development services.
- The semantic benchmark uses `LOCAL_EMBEDDING_MODEL_PATH` and a disposable pgvector test database. The pinned model files were downloaded to `/private/tmp/careerpilot-minilm` during the session. Verify installation of an inference runtime before recording results. See [Deployment](docs/DEPLOYMENT.md).
- Organizer emails and the Starter Kit were recovered. The Starter Kit documents workshop setup. The authenticated project form returned HTTP 401 and the participant will provide it separately. See [Official requirements](docs/OFFICIAL_COMPETITION_REQUIREMENTS.md) and [Submission package](submission/README.md).
- BrowserAct polling found no active registration session on the last attempt. Native Computer Use was denied. No OpenAI or Google credential was found in the local ignored environment. No public remote or deployment target has been configured.
- Latest local checkpoint `1a7bfd1` retains 104 verified, 23 partial, zero missing and five externally blocked. Persisted replay now covers discovery, application, recruiter, follow-up and interview workflows. A zero-cost Ollama `nomic-embed-text` runtime now performs real embeddings through pgvector HNSW ranking; the six-case benchmark completed with semantic top-1 3/3. Ollama Responses was probed for chat/tool use, but its tool request is ordinary text rather than the strict function-call item required by grounded AI. `docs/ORIGINAL_SCOPE_RECONCILIATION.md` records 11/12 original product rows verified locally; public deployment and manual accessibility remain the production-use gap.

## Frozen local release handoff

The frozen release is packaged from final release commit `fc3c77b`. Use `docs/FINAL_RELEASE.md` and `docs/FINAL_DEMO_SCRIPT.md`; do not expand scope. The release ZIP is generated from tracked files only and excludes secrets, dependencies, caches, and generated output. Current local verification remains 104 verified, 23 partial, zero missing and five externally blocked; original-scope reconciliation is 11/12 (91.67%). A clean `git archive` checkout passed `npm ci --ignore-scripts`, `npm run db:generate`, `npm run typecheck`, and `npm run build`. Remaining blockers are live provider credentials/consent, public hosting, and manual VoiceOver verification. No real email, calendar event, or application submission is authorized.
