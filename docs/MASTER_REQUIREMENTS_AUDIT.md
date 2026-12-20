# CareerPilot master requirements audit

This inventory covers every section of the original **Master Development Prompt**, including the twelve core modules, technology choices, named data and UI entities, the first-phase instructions, and the requested follow-up differentiators. Closely related fields and controls share a row when they have the same acceptance test. Counts refer to these auditable rows. The expanded competition brief informed the gap descriptions and differentiator rows.

**132 requirements · 62 implemented · 58 partial · 12 missing.**

An implemented row has code or documentation for its stated scope. Verification describes the actual available evidence, including code inspection for documentation and controls, automated tests for exercised behavior, and separately identified live calls. A contract test is insufficient for live provider acceptance. [Test results](TESTING.md) · [Chrome interaction audit](INTERACTION_AUDIT.md) · [Handoff](../HANDOFF.md)

| ID | Area | Requirement | Status | Sources | Verification and gaps |
| --- | --- | --- | --- | --- | --- |
| CP-001 | Technology | React, Vite, TypeScript, and Lucide | Implemented | apps/web/package.json; apps/web/src | Build and Chrome |
| CP-002 | Technology | Tailwind CSS and shadcn/ui | Missing | apps/web/src/style.css | Handwritten CSS and native controls |
| CP-003 | Technology | React Router deep links | Missing | apps/web/src/ui.tsx | In-memory navigation |
| CP-004 | Technology | TanStack Query | Missing | apps/web/src/ui.tsx | Fetch and local state |
| CP-005 | Technology | Recharts and Framer Motion | Missing | apps/web/src/workspace-tools.tsx | Native meters and CSS |
| CP-006 | Technology | Node.js, Express, REST, TypeScript strict mode, Zod, Prisma | Implemented | apps/api/package.json; apps/api/tsconfig.json; apps/api/src/index.ts | Typecheck, unit and API suite |
| CP-007 | Technology | Socket.IO and real-time event feed | Missing | apps/web/src/workspace-tools.tsx | Replay has explicit refresh |
| CP-008 | Technology | PostgreSQL, Redis, BullMQ | Implemented | docker-compose.yml; apps/api/src/discovery.ts | Compose migrations and worker tests |
| CP-009 | Technology | pgvector semantic matching | Missing | docker-compose.yml | Image supports extension, similarity queries absent |
| CP-010 | Technology | Dockerfile and Compose reproducibility | Partial | Dockerfile; docker-compose.yml; .github/workflows/ci.yml | Compose verified, application image needs a successful build |
| CP-011 | Technology | Configurable OpenAI and structured outputs | Partial | apps/api/src/grounded-ai.ts; apps/api/src/interview-ai.ts | Structured contracts, live credentials absent |
| CP-012 | Technology | Tool calling and retrieval-augmented generation | Partial | apps/api/src/workspace-features.ts | Retrieves local evidence and feeds it to models, tool calling absent |
| CP-013 | Technology | Playwright authorized browser workflow | Partial | scripts/assist-application.mjs; scripts/assist-form.mjs; tests/e2e/handoff.spec.ts | Loopback form only, no real third-party site authorized |
| CP-014 | Technology | Gmail OAuth API | Partial | apps/api/src/gmail.ts; apps/api/src/index.ts | Contract tests, live authorization absent |
| CP-015 | Technology | Google Calendar API | Missing | docs/KNOWN_LIMITATIONS.md | No implementation |
| CP-016 | Technology | Configurable scheduled workers | Implemented | apps/api/src/discovery.ts; apps/api/src/scheduling.ts | Worker tests |
| CP-017 | Technology | Vitest, Supertest, Playwright | Implemented | apps/api/src/*.test.ts; tests/e2e | Executed suites |
| CP-018 | Technology | React Testing Library | Missing | apps/web/package.json | No RTL tests |
| CP-019 | Technology | Version lock and architectural decisions | Implemented | package-lock.json; docs/DECISION_LOG.md | npm ci and documented decisions |
| CP-020 | Module 1 | Registration, login, logout, session revocation and recovery | Implemented | apps/api/src/auth.ts; apps/api/src/index.ts | Lifecycle and browser recovery tests |
| CP-021 | Module 1 | Name, contact, education, specialization, graduation year, CGPA, Class 10 and 12 percentages | Implemented | apps/api/src/index.ts; apps/web/src/ui.tsx | Profile form and persistence, field checks |
| CP-022 | Module 1 | Skills, experience, internships, projects, GitHub, LinkedIn, portfolio | Implemented | apps/api/src/index.ts; apps/web/src/ui.tsx | Profile and career twin |
| CP-023 | Module 1 | Roles, locations, salary, minimum stipend, work mode, availability, relocation, exclusions | Implemented | apps/api/src/index.ts; apps/web/src/ui.tsx | Inputs persist, comparison coverage tracked under eligibility |
| CP-024 | Module 1 | Unpaid and fee-based job restrictions | Implemented | apps/api/src/assessment.ts; apps/api/src/quality.ts | Payment is always blocked, unpaid policy configurable |
| CP-025 | Module 1 | PDF upload, text parsing and original versions | Implemented | apps/api/src/index.ts; apps/api/prisma/schema.prisma | Synthetic PDF and Chrome tests |
| CP-026 | Module 1 | Structured candidate extraction and verification before use | Partial | apps/api/src/index.ts; apps/web/src/ui.tsx | Text review and manual confirmation, incomplete automatic extraction |
| CP-027 | Module 2 | Job source adapters and public Greenhouse and Lever imports | Implemented | apps/api/src/sources.ts; apps/api/src/discovery.ts | Provider contracts and prior live read-only imports |
| CP-028 | Module 2 | User-pasted descriptions and URLs, including copied LinkedIn postings | Implemented | apps/api/src/index.ts; apps/web/src/ui.tsx | Pasted text and source links exercised in Chrome |
| CP-029 | Module 2 | LinkedIn URL-only and direct company-site ingestion | Missing | apps/api/src/sources.ts | No direct fetch or scrape |
| CP-030 | Module 2 | Internshala, Naukri, Indeed, Wellfound, Foundit, Unstop and Hirist permitted integrations | Missing | apps/api/src/sources.ts | Use manual text with attribution, no named adapters |
| CP-031 | Module 2 | Official feeds and authorized operations with CAPTCHA and access controls respected | Implemented | apps/api/src/sources.ts; scripts/assist-form.mjs | Fixed feed contracts and blocked-write fixture |
| CP-032 | Module 2 | Normalize title, company, location, description, URL and source | Implemented | apps/api/src/discovery.ts; apps/api/prisma/schema.prisma | Adapter contracts and PostgreSQL |
| CP-033 | Module 2 | Normalize salary or stipend, experience, graduation, academics and skill requirements | Partial | apps/api/src/assessment.ts | Several parsed checks, not normalized structured source fields |
| CP-034 | Module 2 | Normalize recruiter, posting date, and source verification state | Partial | apps/api/src/company.ts; apps/api/src/workspace-features.ts | Recruiter provenance and registry evidence separate, posting date absent |
| CP-035 | Module 2 | Duplicate detection, source attribution and stale vacancies | Partial | apps/api/src/discovery.ts; apps/api/prisma/schema.prisma | Per-source and manual duplicate keys, no stale detection across sources |
| CP-036 | Module 3 | Hybrid deterministic and semantic analysis | Partial | apps/api/src/assessment.ts; apps/api/src/grounded-ai.ts | Advisory model contract verified, live unavailable |
| CP-037 | Module 3 | Graduation, CGPA, Class 10 and 12 minimums, eligibility overrides | Implemented | apps/api/src/assessment.ts | Explicit patterns and failed-threshold tests |
| CP-038 | Module 3 | Degree and general mandatory qualifications | Partial | apps/api/src/assessment.ts; apps/api/src/grounded-ai.ts | Modeled as advisory, incomplete deterministic qualifications |
| CP-039 | Module 3 | Experience and technical skills | Partial | apps/api/src/assessment.ts | Explicit experience patterns and skills, incomplete equivalence |
| CP-040 | Module 3 | Location, compensation and interests | Partial | apps/api/src/assessment.ts | Location and roles used, no currency or stipend comparison |
| CP-041 | Module 3 | Eligible, potentially eligible, ineligible and insufficient information | Partial | apps/api/src/assessment.ts | Three outcomes, no confirmed eligible classification |
| CP-042 | Module 3 | Transparent 0–100 and requested score weighting | Partial | apps/api/src/assessment.ts; apps/api/src/index.ts | Evidence score and ranking reasons, incomplete six-factor weighting |
| CP-043 | Module 3 | Mandatory failures override score and unknowns never confirm a match | Implemented | apps/api/src/assessment.ts | Regression tests |
| CP-044 | Module 3 | Explain decisions with original listing evidence | Implemented | apps/api/src/assessment.ts; apps/api/src/workspace-features.ts | Persisted rationale and source quotations |
| CP-045 | Module 4 | Website/domain and official recruitment channel checks | Partial | apps/api/src/company.ts; apps/api/src/workspace-features.ts | Handoff domain and sources visible, site ownership unverified |
| CP-046 | Module 4 | Independent public company information | Implemented | apps/api/src/company.ts | GLEIF adapter exact-name contract, live probe separately reported |
| CP-047 | Module 4 | Suspicious payments and required assessment or registration fees | Implemented | apps/api/src/assessment.ts; apps/api/src/quality.ts | Rule tests, approval guard |
| CP-048 | Module 4 | Unpaid and performance-only compensation | Implemented | apps/api/src/assessment.ts | Rule classification and user unpaid block |
| CP-049 | Module 4 | Unrealistic compensation, unverified addresses and conflicting info | Partial | apps/api/src/quality.ts; apps/api/src/company.ts | Sourced contact review and conflicting names, no market compensation model |
| CP-050 | Module 4 | Low-risk, caution, high-risk and unverified | Partial | apps/api/src/assessment.ts; apps/api/src/company.ts | Conservative classifications, no verified low-risk grade |
| CP-051 | Module 4 | Show evidence and uncertainty, avoid fraud accusations, enforce candidate restrictions | Implemented | apps/api/src/company.ts; apps/api/src/quality.ts | Registry limitations and application guards |
| CP-052 | Module 5 | Official hiring emails, public recruitment posts and company contact pages | Partial | apps/api/src/company.ts; apps/api/src/workspace-features.ts | Extract published text and preserve URL, no independent contact-page crawl |
| CP-053 | Module 5 | User-provided contact, source attribution and no invented addresses | Implemented | apps/api/src/workspace-features.ts | Provenance and isolation tests |
| CP-054 | Module 5 | Recruiter directory management | Implemented | apps/api/src/workspace-features.ts; apps/web/src/workspace-tools.tsx | Search, notes, CRUD |
| CP-055 | Module 6 | ATS keyword comparison and skill gaps | Implemented | apps/api/src/workspace-features.ts; apps/api/src/impact.ts | Review and demand tests |
| CP-056 | Module 6 | Job-specific resume suggestions and original versions | Implemented | apps/api/src/workspace-features.ts; apps/web/src/workspace-tools.tsx | Persisted review and separate original |
| CP-057 | Module 6 | Personalized cover letters and outreach emails | Partial | apps/api/src/quality.ts; apps/api/src/workspace-features.ts | Deterministic drafts plus AI contracts, model live unavailable |
| CP-058 | Module 6 | Application answers and interview introduction | Partial | apps/api/src/workspace-features.ts | Grounded introduction and limited answer suggestions |
| CP-059 | Module 6 | No invented qualifications, marks or results and approval for material change | Partial | apps/api/src/grounded-ai.ts; apps/api/src/workspace-features.ts | Structured citations and approval, no semantic guarantee for AI prose |
| CP-060 | Module 7 | Discover, normalize, deduplicate, check eligibility, evaluate risk | Implemented | apps/api/src/discovery.ts; apps/api/src/assessment.ts; apps/api/src/quality.ts | API and worker tests |
| CP-061 | Module 7 | Identify channel and prepare materials | Implemented | apps/api/src/index.ts; apps/api/src/workspace-features.ts | Email or HTTPS handoff and a persisted draft |
| CP-062 | Module 7 | Explicit approval and optional policy-driven authorization | Partial | apps/api/src/index.ts | Explicit approval required, autonomous authorization policy absent |
| CP-063 | Module 7 | Submit via supported channel, verify and store evidence | Partial | apps/api/src/gmail.ts; apps/api/src/index.ts | Gmail contract, candidate-reported and demo evidence distinct |
| CP-064 | Module 7 | Official links, assisted forms and manual handoff | Partial | scripts/assist-form.mjs; apps/api/src/workspace-features.ts | Candidate-approved preview and loopback test, official-site validation remains manual |
| CP-065 | Module 7 | Resume attachments, answers, deduplication and daily limit | Partial | apps/api/src/index.ts; apps/api/src/quality.ts | Attachments and limits implemented, form answers limited |
| CP-066 | Module 7 | Dry run shows actions and prevents unapproved external activity | Implemented | apps/api/src/quality.ts; apps/api/src/workspace-features.ts; apps/api/src/index.ts | Quality and automation previews |
| CP-067 | Module 7 | Pause on sensitive fields, CAPTCHA, unsupported forms, legal declarations and unexpected commitments | Partial | scripts/assist-form.mjs | Fills only named text inputs, blocks POST, broad detection absent |
| CP-068 | Module 7 | No claimed submission without confirmation, no unsolicited mass sending or bypass | Implemented | apps/api/src/index.ts; scripts/assist-form.mjs | Gmail evidence requirement and blocked write fixture |
| CP-069 | Module 8 | Minimal Gmail scopes, connect/disconnect and verified authorized sends | Partial | apps/api/src/gmail.ts; apps/api/src/index.ts | MIME and scopes implemented, live consent unverified |
| CP-070 | Module 8 | Attach resume, link threads, verify Sent and detect tracked replies | Partial | apps/api/src/gmail.ts; apps/api/src/index.ts | Contract tests only, no live send |
| CP-071 | Module 8 | Detect confirmations, interview invitations, rejections and classify related mail | Partial | apps/api/src/gmail.ts | Thread reply signal only |
| CP-072 | Module 8 | Follow-up messages and untrusted email isolation | Partial | apps/api/src/gmail.ts; apps/api/src/workspace-features.ts | Metadata-only processing, dates and notes, no generated follow-up |
| CP-073 | Module 9 | Kanban stages and interactive tracker | Implemented | apps/web/src/workspace-tools.tsx; apps/web/src/ui.tsx | Board, keyboard outcome selection and API guards |
| CP-074 | Module 9 | Discovered, eligible, ready, awaiting approval, applied, replied, assessment, shortlisted, interview, offer, rejected, withdrawn and blocked statuses | Partial | apps/api/prisma/schema.prisma; apps/web/src/ui.tsx | Discovery and eligibility separate from application state |
| CP-075 | Module 9 | Store company, role, source, date, score and resume version | Implemented | apps/api/prisma/schema.prisma; apps/api/src/index.ts | Tracks links and snapshots for applicable records |
| CP-076 | Module 9 | Store method, thread or external reference, follow-up date, notes and history | Implemented | apps/api/prisma/schema.prisma; apps/api/src/workspace-features.ts | Persisted tracking workflow tested |
| CP-077 | Module 9 | Search, filter, sorting and CSV | Implemented | apps/web/src/ui.tsx | Application controls and CSV download |
| CP-078 | Module 10 | Technical, HR and project interview preparation with suggested answers | Partial | apps/api/src/index.ts; apps/api/src/interview-ai.ts | Deterministic technical and HR questions, AI contract, no live verification |
| CP-079 | Module 10 | Skill-gap learning roadmap | Partial | apps/api/src/impact.ts; apps/web/src/workspace-tools.tsx | Prioritized skills, no multi-step curriculum |
| CP-080 | Module 10 | Mock interview and feedback | Missing | docs/KNOWN_LIMITATIONS.md | No graded interactive mock |
| CP-081 | Module 11 | Recurring discovery and preparation with candidate timezone | Implemented | apps/api/src/scheduling.ts; apps/api/src/discovery.ts | Timezone calculation and Redis tests |
| CP-082 | Module 11 | Retries, exponential backoff, idempotency, concurrency, cancellation and recovery | Partial | apps/api/src/discovery.ts | Retries and stop guards, no abort of in-flight outbound reads |
| CP-083 | Module 11 | Start, pause, stop, dry run, schedules, limits, history and failure reasons | Implemented | apps/api/src/index.ts; apps/web/src/ui.tsx | Controls and persisted execution outcomes |
| CP-084 | Module 12 | Jobs, eligibility checks, submissions, replies, interviews, rejections and offers | Partial | apps/api/src/workspace-features.ts; apps/web/src/workspace-tools.tsx | Measured job and stage counts, eligibility check count differs from unique eligible vacancies |
| CP-085 | Module 12 | Conversion rates, platform performance and skill demand | Implemented | apps/api/src/impact.ts; apps/api/src/workspace-features.ts | Counts, denominators and demand unit tests |
| CP-086 | Module 12 | Activity over time and estimated manual time saved | Implemented | apps/api/src/workspace-features.ts; apps/web/src/workspace-tools.tsx | Interactive measured timeline and explicitly stated estimate |
| CP-087 | Module 12 | Calculated metrics and synthetic labeling | Implemented | apps/web/src/ui.tsx; apps/api/src/workspace-features.ts | Demo, candidate-reported, Gmail classifications separate |
| CP-088 | Agents | Central orchestration and Discovery, Eligibility, Company, Recruiter, Resume, Application, Email, Follow-up, Interview and Analytics agents | Partial | apps/api/src/index.ts; apps/api/src/workspace-features.ts; docs/AGENT_ARCHITECTURE.md | Typed services and BullMQ, no independent agent runtimes or follow-up worker |
| CP-089 | Agents | Typed responsibilities, tool permissions, logs, timeouts, failures, retries, cost and token tracking | Partial | apps/api/src/discovery.ts; apps/api/src/grounded-ai.ts; apps/api/prisma/schema.prisma | AI usage on supported insight tasks and event replay, incomplete per-agent budgets and coverage |
| CP-090 | Agents | Prefer deterministic operations and avoid unnecessary agents | Implemented | apps/api/src/quality.ts; apps/api/src/assessment.ts | Approval, risks and outcomes remain deterministic |
| CP-091 | UI | Dark and light themes, collapsible sidebar, typography and responsive layout | Partial | apps/web/src/style.css; apps/web/src/ui.tsx | Theme and responsive layout, no desktop sidebar toggle yet |
| CP-092 | UI | Accessible components, skeletons, empty and error states, toasts, keyboard and live feed | Partial | apps/web/src/ui.tsx; apps/web/src/workspace-tools.tsx | Chrome axe and keyboard controls, loading notices and explicit replay refresh |
| CP-093 | UI | Landing, login and registration, and onboarding | Partial | apps/web/src/ui.tsx | Entry flow and grouped profile, no marketing landing or onboarding wizard |
| CP-094 | UI | Dashboard, discovery, job details and eligibility analysis | Implemented | apps/web/src/ui.tsx; apps/web/src/workspace-tools.tsx | Chrome visits and actions |
| CP-095 | UI | Application queue, tracker and recruiter contacts | Implemented | apps/web/src/ui.tsx; apps/web/src/workspace-tools.tsx | Tracker queue view and directory |
| CP-096 | UI | Resume assistant and interview preparation | Implemented | apps/web/src/ui.tsx; apps/web/src/workspace-tools.tsx | In-context views |
| CP-097 | UI | Email inbox | Missing | apps/web/src/ui.tsx | Gmail thread checks only |
| CP-098 | UI | Automation, analytics, profile, integrations and execution logs | Implemented | apps/web/src/ui.tsx; apps/web/src/workspace-tools.tsx | Chrome page visits and linked routes |
| CP-099 | UI | Navigation, no placeholders and every control functional or explicitly unavailable | Partial | docs/INTERACTION_AUDIT.md | Browser coverage matrix distinguishes exercised and unverified actions |
| CP-100 | Database | User, candidate profile, resume, job, recruiter, eligibility evidence and application events | Implemented | apps/api/prisma/schema.prisma | Six migrations and isolation tests |
| CP-101 | Database | Normalized Education, Skill, Experience, Project, Company and JobSource | Partial | apps/api/prisma/schema.prisma | Profile JSON and scoped company/job evidence, no distinct lookup models for all |
| CP-102 | Database | EmailThread, EmailMessage, notification, integration and approval models | Partial | apps/api/prisma/schema.prisma | Gmail metadata and connection plus application events, no separate messages or notifications |
| CP-103 | Database | AgentExecution, AutomationSchedule and AuditLog | Partial | apps/api/prisma/schema.prisma | DecisionEvent and DiscoveryRun, no universal audit log |
| CP-104 | Database | Indexes, constraints, retention and prevention of cross-user data access | Partial | apps/api/prisma/schema.prisma; docs/THREAT_MODEL.md | Relations, isolation and cascade tested, retention automation pending |
| CP-105 | Security | Passwords, HTTP-only secure cookies and token encryption | Implemented | apps/api/src/auth.ts; apps/api/src/gmail.ts; apps/api/src/index.ts | Recovery, encryption and session tests |
| CP-106 | Security | Roles, validation, rate limits, file uploads, CSRF, XSS, SQLi and secrets | Partial | apps/api/src/index.ts; apps/api/src/workspace-features.ts; docs/THREAT_MODEL.md | Ownership and safeguards present, administrative RBAC and centralized rate limits absent |
| CP-107 | Security | Audit logging and prompt injection defenses | Partial | apps/api/src/grounded-ai.ts; apps/api/src/workspace-features.ts | No action tools and evidence checking; incomplete audit coverage |
| CP-108 | Security | User data export and deletion, synthetic and secret-free repository | Implemented | apps/api/src/index.ts; apps/api/prisma/schema.prisma; .gitignore | Lifecycle tests and secret exclusion |
| CP-109 | Security | Traceable and authorized external actions | Implemented | apps/api/src/index.ts; scripts/assist-form.mjs | Consent gates and recorded state |
| CP-110 | Evidence | Understand, Plan, Design, Build, Test, Review, Deploy, Automate lifecycle mapped to official rubric | Partial | docs/CODEX_EVIDENCE_PACK.md; docs/COMPETITION_SUBMISSION.md | Development evidence present, official judging rubric still unconfirmed |
| CP-111 | Evidence | Prompts, actual model identity where available, choices, files, commands, outcomes, bugs, human decisions and commits | Partial | docs/CODEX_EVIDENCE_PACK.md; git history | Measurements and commits recorded, no fabricated evidence |
| CP-112 | Docs | README, AGENTS, CONTRIBUTING, SECURITY, env sample, Compose | Implemented | README.md; AGENTS.md; CONTRIBUTING.md; SECURITY.md; .env.example; docker-compose.yml | Exist and reviewed |
| CP-113 | Docs | Problem, requirements, architecture, database, API, agent, testing, deployment, threat model, roadmap, evidence, decision log, demo | Implemented | docs/ | Files exist, linked where applicable |
| CP-114 | Docs | Mermaid system, database, application and orchestration diagrams | Implemented | docs/ARCHITECTURE.md; docs/DATABASE_DESIGN.md; docs/AGENT_ARCHITECTURE.md | Document source inspection |
| CP-115 | Roadmap | Weeks 1–4 foundation, intelligence, automation, quality and deployment | Partial | TASKS.md; HANDOFF.md; docs/ROADMAP.md | Work tracked, calendar and all releases unverified |
| CP-116 | MVP | Register, upload, set preferences, find or import real jobs, explain assessment and generate email | Implemented | apps/api/src/index.ts; apps/web/src/ui.tsx | Browser and API paths |
| CP-117 | MVP | Approve, send via Gmail, verify and detect replies | Partial | apps/api/src/gmail.ts; apps/api/src/index.ts | Contracts, no live account or send authorization |
| CP-118 | MVP | Track and display results and run a keyless synthetic workflow | Implemented | apps/web/src/ui.tsx; tests/e2e | Chrome workflow and PostgreSQL |
| CP-119 | Execution | Inspect workspace, work incrementally, maintainable modules and strict TypeScript | Implemented | AGENTS.md; TASKS.md; git history | Actual repository inspection |
| CP-120 | Execution | Meaningful tests, lint/typecheck, fix errors, validate claims, commits and known limitations | Implemented | docs/TESTING.md; docs/CODEX_EVIDENCE_PACK.md | Verification and local history |
| CP-121 | Execution | Ask before destructive changes, paid work or external deployment and keep synthetic data | Implemented | docs/THREAT_MODEL.md; docs/DEMO_GUIDE.md | No paid calls, real sends or public deployment |
| CP-122 | Execution | Phase 1 workspace, MVP, risks, architecture, database, roadmap, scaffolding, infrastructure, verification and evidence | Implemented | README.md; docs/; apps/; git history | Original initial execution complete |
| CP-123 | Execution | Report completed work, files, tests, issues, input and next milestone | Implemented | TASKS.md; HANDOFF.md; docs/CODEX_EVIDENCE_PACK.md | Main audit and handoff |
| CP-124 | Expanded | Career Digital Twin reviewable and editable | Implemented | apps/web/src/ui.tsx; apps/api/prisma/schema.prisma | Stored profile and linked editing |
| CP-125 | Expanded | Explainable AI Decision Timeline | Implemented | apps/api/src/workspace-features.ts; apps/web/src/workspace-tools.tsx | Recorded provenance, eligibility, checks and outcomes |
| CP-126 | Expanded | Smart Opportunity Ranking with recency, risk and fit | Partial | apps/api/src/index.ts | Fit, risk, recency and accessible links; compensation omitted |
| CP-127 | Expanded | Interactive Career Intelligence Graph | Partial | apps/web/src/workspace-tools.tsx; apps/api/src/impact.ts | Skill-to-role and project text links, no general graph database or missing-skill node map |
| CP-128 | Expanded | Application Quality Guardian | Partial | apps/api/src/quality.ts; apps/api/src/index.ts | Enforces rules and attachment checks, advises on legitimacy and qualifications |
| CP-129 | Expanded | Agent Activity Replay | Partial | apps/api/src/workspace-features.ts; apps/web/src/workspace-tools.tsx | Evidence, outcome, durations and usage where recorded, no universal tool replay |
| CP-130 | Expanded | Career Impact Analytics and Intelligent Learning Loop | Implemented | apps/api/src/impact.ts; apps/api/src/workspace-features.ts; apps/web/src/workspace-tools.tsx | Persisted outcomes, sample sizes, evidence-backed gaps and clear estimates |
| CP-131 | Expanded | Clean install, all migrations, security and accessibility review, performance and CI/CD | Partial | .github/workflows/ci.yml; docs/TESTING.md; docs/DEPLOYMENT.md | Local checks, further CI and staging work |
| CP-132 | Expanded | Official submission requirements and complete competition readiness | Partial | docs/COMPETITION_SUBMISSION.md; docs/DEMO_GUIDE.md | Working synthetic walkthrough, requirements verification incomplete |
