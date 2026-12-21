# CareerPilot AI — Codex Evidence Pack

**Project:** CareerPilot AI  
**Repository:** https://github.com/priyanshuuxx/CareerPilot-AI  
**Runnable release:** https://github.com/priyanshuuxx/CareerPilot-AI/releases/tag/v1.0.0  
**Latest source checkpoint:** `a44c88b` (CI teardown hardening after v1.0.0)  
**Evidence scope:** local, synthetic, zero-cost verification. No live provider call, email, calendar event, job submission, or paid service is claimed.

## Participant evidence

- Workshop session evidence: **December 20, 2026, 11:00 AM IST**, from the GeeksforGeeks “Build with Codex” confirmation/reminder correspondence in the authorized Gmail account. This establishes the scheduled/confirmed session, not an independently exported attendance log.
- Codex account email evidence: **priyanshusinghz1pro@gmail.com**, supported by the OpenAI Google-account security alert and the challenge correspondence. A direct Codex profile export was not available in this environment, so this is explicitly evidence-supported rather than presented as a hidden credential lookup.

## Product objective

CareerPilot gives early-career candidates an evidence-first workflow for discovering opportunities, checking eligibility and recruitment risk, tailoring application materials, obtaining human approval, tracking outcomes, and learning from the resulting career graph.

## Eight working lifecycle stages

These are the product lifecycle stages used in the reproducible demo. The official contest’s exact stage names/rubric were not available in the authenticated materials, so no official equivalence is claimed.

1. **Discover** — synthetic/manual, CSV, Greenhouse, Lever, and employer-authorized listing imports with cross-provider identity deduplication.
2. **Decide** — deterministic eligibility, compensation normalization, scam indicators, semantic fit, and explainable evidence.
3. **Verify** — independent company legal-entity and recruiter provenance checks with source citations.
4. **Prepare** — resume-to-role matching, resume studio, cover letter, quality guardian, and interview preparation.
5. **Approve** — owner-scoped policy gates and explicit human approval before delivery.
6. **Handoff** — browser-assisted preview restricted to authorized origins, write-blocked requests, and manual final submission.
7. **Track** — Kanban application history, simulated submission/reply states, recruiter/follow-up replay, and notifications.
8. **Learn** — Career Intelligence Graph, skill-gap roadmap, interview practice, impact analytics, and persisted decision timeline.

## Reproducible verification

From a clean checkout:

```sh
npm ci
cp .env.example .env
docker compose up -d --wait postgres redis
npm run db:generate
npm run db:migrate
npm run lint
npm run typecheck
TEST_DATABASE_URL=postgresql://careerpilot:careerpilot_dev@127.0.0.1:55433/careerpilot_release \
TEST_REDIS_URL=redis://127.0.0.1:56380 \
npm --workspace apps/api test -- --no-file-parallelism --pool=threads --maxWorkers=1
npm run build
```

Observed local results: **128 API tests across 38 files passed**, lint passed, typecheck passed, and production build passed. Earlier release verification also recorded **9/9 Chrome E2E scenarios**, seven focused frontend tests, Docker health/database smoke, 17 applied migrations, and `npm audit --audit-level=high` with zero advisories. The current GitHub Actions workflow is being rerun after a deterministic BullMQ/ioredis test-teardown fix; its latest result must be checked at the repository Actions page before treating hosted CI as green.

## Architecture and evidence map

- API and persistence: `apps/api/src/`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/`
- Web application: `apps/web/src/`
- Agent/replay runtime: `apps/api/src/agent-runtime.ts`, `apps/api/src/replay-trace.ts`, `apps/api/src/replay-trace.test.ts`
- Semantic ranking: `apps/api/src/semantic.ts`, `apps/api/src/semantic-ranking.ts`, `scripts/semantic-benchmark.ts`
- Deployment: `Dockerfile`, `docker-compose.yml`, `.github/workflows/ci.yml`
- Architecture: `docs/ARCHITECTURE.md`, `docs/AGENT_ARCHITECTURE.md`, `docs/DATABASE_DESIGN.md`
- Security: `docs/THREAT_MODEL.md`, `SECURITY.md`
- Demo: `docs/FINAL_DEMO_SCRIPT.md`, `docs/DEMO_GUIDE.md`
- Full audit: `docs/MASTER_REQUIREMENTS_AUDIT.md`, `docs/ORIGINAL_SCOPE_RECONCILIATION.md`

## Zero-cost semantic configuration

On Apple Silicon, Ollama with `nomic-embed-text:latest` provides the verified local embedding path:

```sh
ollama serve
ollama pull nomic-embed-text:latest
export LOCAL_EMBEDDING_PROVIDER=ollama
export OLLAMA_EMBEDDING_MODEL=nomic-embed-text:latest
```

The 768-dimensional output is projected to the existing 384-dimensional pgvector schema and stored with model metadata. The benchmark recorded semantic top-1 **3/3** on its declared synthetic cases. Ollama chat was not counted as a substitute for mandatory OpenAI grounded tool calling because its tool request was plain text rather than a strict function-call item.

## External activation boundary

Live OpenAI Responses, Gmail OAuth, Google Calendar OAuth, public hosting/CI, restricted recruitment providers, and manual macOS VoiceOver review require account consent or infrastructure outside this local release. No credentials are included. The local synthetic demo remains runnable without them.

## Development evidence

The repository preserves incremental Git history, `AGENTS.md`, environment templates, migrations, lockfiles, test sources, release documentation, and the final local ZIP. The original v1.0.0 release was published before the latest CI teardown-only fixes; source history after that release is preserved rather than rewriting commit dates.

## Models, conversations, and token accounting

The repository records the model/configuration names available to the implementation (including the historical Codex model reference in `docs/CODEX_EVIDENCE_PACK.md`, the configurable `OPENAI_MODEL`, and local Ollama `nomic-embed-text:latest`). No authoritative provider token-usage ledger was present in the project artifacts, so this pack does **not** invent token counts. The request history and implementation checkpoints are preserved in the repository’s Git history and evidence documents; live provider conversations were not claimed because no live API credential was activated.
