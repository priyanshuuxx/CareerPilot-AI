# Final local release

This is the frozen, zero-cost release package for local evaluation. It contains tracked source, Prisma migrations, lockfiles, Docker configuration, environment templates, tests, architecture notes, and verification evidence. Secrets, `node_modules`, build output, caches, coverage, and Playwright artifacts are excluded by Git tracking rules.

## Run

```sh
npm ci
cp .env.example .env
docker compose up -d --wait postgres redis
npm run db:generate
npm run db:migrate
npm run dev
```

Run the [final demo script](FINAL_DEMO_SCRIPT.md) at `http://localhost:5173`. The latest release evidence is recorded in [TEST_RESULTS.md](../TEST_RESULTS.md): 125 service tests, 9 Chrome scenarios, 6 focused frontend tests, lint, typecheck, production build, zero high-severity npm advisories, and a successful Docker health/database smoke test.

## Verification boundary

The local release is verified without paid services. Ollama `nomic-embed-text:latest` provides the tested semantic embedding path. Live OpenAI grounded tool calling, Gmail OAuth, Google Calendar OAuth, public HTTPS deployment, hosted CI, and manual macOS VoiceOver review remain externally activated checks; the code and configuration paths are prepared, but those results are not fabricated here.

## Package contents

The accompanying ZIP is generated with `git archive`, so it includes only committed files. Confirm its contents with `unzip -l <zip>`; it must contain `package-lock.json`, `.env.example`, `Dockerfile`, `docker-compose.yml`, `apps/api/prisma/migrations/`, `docs/`, and `submission/`, and must not contain `.env`, `node_modules/`, `dist/`, or caches.
