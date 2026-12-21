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
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Optional OpenAI Responses API credentials and model |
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
| OpenAI | `OPENAI_API_KEY` from a project authorized to use the Responses API and `OPENAI_MODEL` with Structured Outputs support | Execute one authorized test for each task using synthetic evidence. Optional `OPENAI_INPUT_USD_PER_MILLION` and `OPENAI_OUTPUT_USD_PER_MILLION` provide cost estimates |
| Gmail | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, exact `GMAIL_REDIRECT_URI`, and a generated `GMAIL_TOKEN_KEY` | Enable Gmail API, add the test Google account to the OAuth consent configuration, then authorize that account in the browser. A separate explicit authorization and a controlled recipient are required for a live test email |

Use **Integrations → Check provider configuration** to verify presence of configuration. This action makes no external calls and reports configuration separately from evidence of live provider success.

If Docker Hub is slow, the base image may be supplied through a digest-matched official mirror using `--build-arg NODE_BASE_IMAGE=...`. The release check is a successful final image build and container smoke test. Resolving a mirror manifest alone does not satisfy that check.
