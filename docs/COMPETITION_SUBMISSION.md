# Build with Codex submission

The official organizer page describes an invite-only program for working software professionals with at least a year of full-time experience. It describes a 90-minute live build across five checkpoints, successful submission for the co-branded certificate, and a separate month-long GeeksforGeeks contest. It says the invite provides the session and joining link and a starter kit is sent before the session. The official page lists ₹3 lakh for first place. [GeeksforGeeks Build with Codex](https://www.geeksforgeeks.org/build-with-codex)

The public page does not publish the detailed judging rubric, submission-form fields, exact deadline, or a rule that would establish eligibility of this existing repository. Check the participant invite and starter kit before calling the project eligible or submission-ready. This repository has neither been submitted nor publicly deployed.

## Demonstration package

1. Open the synthetic workspace and show three job examples with distinct eligibility and payment-risk outcomes.
2. Check a company registry result and extract a sourced recruitment contact. The demo clearly marks synthetic records.
3. Upload a synthetic resume, compare listing skills against the original, approve a cover letter, and download the PDF.
4. Run the eligibility insight and display its source evidence. The synthetic workspace illustrates the contract without calling OpenAI.
5. Prepare a draft, inspect the quality checks and handoff preview, then approve and simulate submission and reply.
6. Update a candidate-reported outcome, open the email workspace and complete a practice interview.
7. Open opportunity ranking, the career graph, activity replay, automation dry run, and recorded impact.
8. Show the test counts, source code, migration history, limitations, and production verification status.

See [Demo guide](DEMO_GUIDE.md), [Test results](TESTING.md), and [Master requirements audit](MASTER_REQUIREMENTS_AUDIT.md).

## Materials for review

| Material | Where to find it |
| --- | --- |
| Problem and candidate audience | [Problem statement](PROBLEM_STATEMENT.md) |
| Product positioning and sourced comparisons | [Competitive review](COMPETITIVE_REVIEW.md) |
| Installation, system diagram, and deployment | [README](../README.md), [Architecture](ARCHITECTURE.md), [Deployment](DEPLOYMENT.md) |
| Three-minute script and elevator pitch | [Demo guide](DEMO_GUIDE.md) |
| Demo data | The keyless `POST /api/auth/demo` creates a fresh candidate and three synthetic listings per workspace. See [API documentation](API_DOCUMENTATION.md). |
| Reproducible measurements and independent cases | [Benchmark](BENCHMARK.md), [Test results](../TEST_RESULTS.md) |
| Security, privacy and evaluation boundaries | [Threat model](THREAT_MODEL.md), [Live verification](LIVE_VERIFICATION.md) |
| Evidence and interview preparation | [Codex evidence pack](CODEX_EVIDENCE_PACK.md), [Judge questions](JUDGE_QUESTIONS.md) |
| Judge-facing evidence index | [Submission evidence index](SUBMISSION_EVIDENCE_INDEX.md) |
| Pitch deck outline | [Pitch deck outline](PITCH_DECK_OUTLINE.md) |
| Official rules and readiness | [Official requirements](OFFICIAL_COMPETITION_REQUIREMENTS.md), [Sprint checklist](FINAL_SPRINT_CHECKLIST.md) |

## Presentation content

| Slide | Display | Speaker note |
| --- | --- | --- |
| One listing can waste an afternoon | Three job cards and one candidate profile | Early-career candidates repeatedly check cutoffs, assess fees and rewrite similar applications. Show the CGPA conflict and fee restriction beside a reachable role. |
| Evidence to approval | Candidate facts → assessment → reviewed draft → outcome history | Quote the original listing and explain how the application state changes only after explicit approval. Send and reply are simulated in the public demo. |
| What we measured | Results from the authored benchmark, the independent suite, and Chrome | Explain which fixtures are synthetic and how judges can reproduce them. Use the test log for actual counts and local timings. |
| How it runs | Architecture diagram and deployment checklist | Show the database and worker boundaries, model consent and cited output, and what needs live credentials or organizer confirmation. |

Review the Starter Kit and submission form before recording to confirm format, eligibility, links, dates, and any evidence requirements. Release evidence applies to the tested local environment. The participant must approve the final submission.
