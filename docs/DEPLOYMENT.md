# Deployment

Use Node.js 24, PostgreSQL 16, and Poppler. Redis is required for scheduled discovery. The local Compose services publish both database ports only on loopback. The image uses Node.js 24 on Debian, includes Poppler, and runs as the `node` user.

## Database and service configuration

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string used by Prisma and the API |
| `REDIS_URL` | Redis connection string for BullMQ. Omit to disable scheduling |
| `NODE_ENV` | Set to `production` to require HTTPS session cookies |
| `HOST`, `PORT` | API listener. Use `0.0.0.0` inside the container |
| `WEB_ORIGIN` | Exact browser origin, including port if applicable |
| `SERVE_WEB` | Set to `true` to serve the built frontend and API on the same origin |
| `ALLOW_DEMO` | Set to `false` to disable creating synthetic workspaces |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Optional OpenAI Responses API credentials and model. Current recommended model: `gpt-5.4-mini` (Responses, function calling and Structured Outputs supported). |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` | Optional Google OAuth web-client credentials |
| `GMAIL_REDIRECT_URI` | Registered URL ending in `/api/gmail/callback`, through the browser origin |
| `GMAIL_TOKEN_KEY` | Secret containing 64 hexadecimal characters. Generate with `openssl rand -hex 32` |
| `GMAIL_DAILY_LIMIT` | Maximum live send attempts per account per UTC day. Default 5, range 1–50 |

Use a development database for local tests. Create a separate production database with private connectivity and injection of secrets through the hosting service. Preserve the encryption key across restarts. Reconnecting accounts is required after replacing the key.

## Build and release

```sh
docker build -t careerpilot:local .
docker run --rm --env-file /path/to/deployment.env careerpilot:local npm run db:migrate
docker run --rm --env-file /path/to/deployment.env -p 127.0.0.1:4000:4000 careerpilot:local
```

Both database and Redis URLs must be reachable from the container. Put a TLS reverse proxy in front of the API and use the exact public URL for `WEB_ORIGIN`. Check `/api/health` for database readiness. Back up PostgreSQL before applying migrations. Use `pg_dump --format=custom --file=careerpilot.dump` with a protected connection configuration, then verify restore with `pg_restore --exit-on-error --dbname=careerpilot_restore careerpilot.dump` against a separate empty database. Manage backup access and retention as you would production candidate data.

### Rollback and recovery

Keep the previous image tag and migration backup until the new instance has passed `/api/health`, the container health check, and the authenticated smoke test. A code-only rollback can restart the previous image against the same database when no newer migration has run. After a migration, restore the protected dump into a separate database, validate it with the previous image, and switch the database connection as one deployment change. Do not delete the current database while diagnosing a failed release. Redis discovery jobs are idempotent by schedule and listing identity, so a worker restart can resume the queue after health is restored. Record the image digest, migration list, smoke output and restore result in the release log.

## Gmail setup

Create a Google OAuth **Web application** client, enable the Gmail API, and configure consent, test users, and the exact redirect URI. The implementation uses `gmail.send` for approved sending and `gmail.metadata` for Sent and reply checks. Google may require app verification and a security assessment before public use with restricted scopes. [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) · [Google web server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server)

Open **Integrations** and connect Gmail. Test using a controlled recipient only after getting authorization for the send. Confirm that an application appears in Sent and use **Check Gmail thread** to check replies. If Gmail cannot confirm a send, check Sent manually. CareerPilot suppresses retries of uncertain sends.

## Release gate

CI config includes lint, typecheck, schema comparison, PostgreSQL and Redis tests, production build, Chromium, dependency audit and image restart checks. The Linux ARM64 image passed locally with a new database and Redis. The Docker health check probes the internal `/api/health` endpoint. Staging checks for backup restore, OAuth consent and scopes, and public TLS remain open. [Local release evidence](../TEST_RESULTS.md)

For a split deployment, run the API and worker as separate processes. The worker entry point is `npm run start:worker`; it owns BullMQ discovery consumers and runs bounded audit/notification retention at startup and daily thereafter. Compose exposes the optional worker under the `worker` profile (`docker compose --profile worker up --build`). Keep the API health check and worker liveness/log monitoring separate so a failed worker cannot make the HTTP process appear healthy. Roll back by pinning both processes to the previous image digest, restoring the pre-migration PostgreSQL backup when required, and restarting the worker only after the API schema is compatible.

## Employer-authorized recruitment sources

Set `CAREER_PAGE_URLS` to a comma-separated list of exact public employer-approved HTTPS job detail URLs. Each page needs a single [JobPosting JSON-LD record](https://developers.google.com/search/docs/appearance/structured-data/job-posting). The import control appears on Discover jobs for signed-in candidates once an approved URL is configured. Rechecking a posting refreshes existing evidence. An explicit 404, 410, or elapsed expiry marks its imported copy withdrawn. Transient errors retain the prior evidence. The fetched URL is stored as source attribution.

Set `RECRUITMENT_SOURCE_URLS` to a JSON object keyed by the employer name shown on the listing, with arrays of exact authorized contact pages or recruitment announcements. The Recruiters form can inspect an approved URL and save publicly listed recruitment addresses with page citations. An approved page is evidence of publication, and employer affiliation and deliverability remain separate checks. Configure only public URLs intended for read-only access. Use an outbound allowlist where production infrastructure supports it.

LinkedIn's [partner Job Posting API](https://learn.microsoft.com/en-us/linkedin/talent/job-postings/api/overview) publishes postings to LinkedIn. URL-only retrieval requires a provider-approved read product or feed. Candidate-supplied LinkedIn listing text continues to work through manual import.

## Browser-assisted preview

Approve a draft, open **Prepare browser handoff**, and download the form plan. Keep the file private because it contains candidate information. Use copy and paste on unsupported sites. On a site that permits assistance, use the local preview helper:

```sh
PLAYWRIGHT_CHROME_CHANNEL=chrome node scripts/assist-application.mjs /path/to/careerpilot-handoff.json https://permitted-company.example
```

The helper requires separate authorization for the exact origin. It opens an isolated page, blocks write requests and off-origin navigation, pauses on detected sign-in or verification challenges, and fills only recognized, editable text fields. Complete legal declarations, attachments, and the final submission yourself on the official site. Record a confirmation reference in the tracker only when you have one. A candidate-reported submission remains distinct from Gmail-verified and simulated submissions.

## Provider credentials

Configure values in the server secret store. In a private local workspace, use the ignored `.env` file. Do not add these values to frontend variables or paste them into chat.

| Provider | Required | Live verification |
| --- | --- | --- |
| OpenAI | `OPENAI_API_KEY` from a project authorized to use the Responses API and `OPENAI_MODEL` with Structured Outputs support | Recommended current configuration: `OPENAI_MODEL=gpt-5.4-mini`, `OPENAI_INPUT_USD_PER_MILLION=1.50`, `OPENAI_OUTPUT_USD_PER_MILLION=9.00`. Verify prices at the official pricing page before enabling billing. Execute one authorized test for each task using synthetic evidence. |
| Local AI (zero cost) | Ollama with `nomic-embed-text:latest` for embeddings; optional local chat model is not treated as OpenAI live verification | Install Ollama on Apple Silicon, run `ollama serve`, ensure `ollama list` contains `nomic-embed-text:latest`, then set `LOCAL_EMBEDDING_PROVIDER=ollama` and `OLLAMA_EMBEDDING_MODEL=nomic-embed-text:latest`. The provider projects 768-dimension output to the existing 384-dimension pgvector schema and is benchmarked by `npx tsx scripts/semantic-benchmark.ts`. |

Ollama's local `/v1/responses` endpoint was probed with `qwen2.5-coder:7b`: plain JSON responses work, but its tool request is emitted as ordinary text rather than the strict Responses `function_call` item required by CareerPilot's grounded-AI contract. It therefore remains a useful zero-cost local experiment, not a substitute for live OpenAI verification of the mandatory tool-calling workflow.
| Gmail | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, exact `GMAIL_REDIRECT_URI`, and a generated `GMAIL_TOKEN_KEY` | Enable Gmail API, add the test Google account to the OAuth consent configuration, then authorize that account in the browser. A separate explicit authorization and a controlled recipient are required for a live test email |
| Google Calendar | `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, exact `GOOGLE_CALENDAR_REDIRECT_URI`, and a separate generated `GOOGLE_CALENDAR_TOKEN_KEY` | Enable Calendar API, add the controlled Google test account, and connect it from Integrations. Explicit approval is required to create, update, or remove a synthetic event in the test calendar |

Use **Integrations → Check provider configuration** to verify presence of configuration. This action makes no external calls and reports configuration separately from evidence of live provider success.

For recurring Gmail checks, configure the same Gmail OAuth values and token encryption key on the API and standalone worker. Start the worker using the documented worker command or Compose worker profile. A connected candidate can opt in under **Integrations → Gmail**. Redis schedules bounded sweeps of eligible tracked threads, with a minimum 15-minute interval between attempts for each application. The worker reads only tracked thread metadata, never sends follow-ups, and skips candidates who have disabled the setting.

For Calendar, use a dedicated Google Cloud project and a Web application OAuth client so Calendar consent and revocation stay separate from Gmail. Register `http://localhost:5173/api/calendar/callback` for local development, or the exact public HTTPS origin followed by `/api/calendar/callback` in production. Generate a dedicated 32-byte key as 64 hex characters using `openssl rand -hex 32` and store it in the server secret store. Calendar requests only `calendar.events.owned`. In the application tracker, mark a synthetic application as Interview scheduled, expand **Google Calendar interview event**, and choose a start time and duration in the displayed local time zone. Confirm the single private event in the test calendar, submit a changed time to verify updating, then remove it and confirm removal. See [Google OAuth for web servers](https://developers.google.com/identity/protocols/oauth2/web-server) and [Calendar event authorization](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert).

If Docker Hub is slow, the base image may be supplied through a digest-matched official mirror using `--build-arg NODE_BASE_IMAGE=...`. The release check is a successful final image build and container smoke test. Resolving a mirror manifest alone does not satisfy that check.

## Local semantic ranking

Provision the model config, tokenizer files and `onnx/model_quantized.onnx` from the pinned [MiniLM revision](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9) in a local directory. Set `LOCAL_EMBEDDING_MODEL_PATH` to the absolute path. Install `@huggingface/transformers@4.3.2` in the API workspace, or set `LOCAL_EMBEDDING_PYTHON` to the absolute path of a Python 3.12 interpreter with `onnxruntime==1.23.2` and `tokenizers==0.22.2`. Both runtime paths read local model files. Deterministic ranking remains available when the model or index is unavailable.

Run `node --env-file-if-exists=.env --import tsx scripts/semantic-benchmark.ts` with `LOCAL_EMBEDDING_MODEL_PATH` and `TEST_DATABASE_URL` pointed at a disposable pgvector database. The benchmark discloses its calibration and held-out fixture sizes, thresholds, errors and timings.
