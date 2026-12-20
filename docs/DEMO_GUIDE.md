# Competition demo

1. Open the app and select **Explore a synthetic demo**. Each session starts a private synthetic workspace with three seeded jobs.
2. Open **Profile** and review the synthetic candidate’s education, experience, and preferences.
3. Open **Resumes** and upload a synthetic, text-based PDF. Expand the version to review extracted text or compare listing keywords.
4. Analyze **Frontend Engineering Intern** to see matched qualifications. Analyze **Platform Engineering Intern** for a failed CGPA threshold. Analyze **Junior Web Developer** for a fee warning that blocks draft preparation.
5. Prepare a draft for the first role, review its text, edit if needed, and approve it. Use **Simulate submission**, then **Simulate recruiter reply**. Expand the application history.
6. Open **Practice interview** on the job. Questions use job and profile evidence. If OpenAI is enabled in a regular workspace, its separate action requests explicit permission to send listing excerpts.
7. Return to **Overview** to see metrics computed from your records. **Applications** can export a CSV. Delete the demo workspace from **Profile** after the walkthrough.

## Presentation outline

- Show how evidence, uncertainty, and candidate control change the workflow.
- Demonstrate an eligible-looking match, a mandatory conflict, and a fee warning.
- Explain why approval, simulation, Gmail verification, and recruiter replies have distinct statuses.
- Show the execution history if using Redis. Use a permitted Greenhouse or Lever board. This calls a public read-only API.
- Walk through the migrations, tests, and genuine Codex evidence. Identify any unresolved acceptance criteria.

## Submission checklist

- [x] Runnable local workflow with synthetic jobs
- [x] Documented data isolation and approval controls
- [x] Development notes and actual verification commands
- [ ] Confirm official submission instructions and deadlines from the organizer
- [ ] Verify live Gmail and OpenAI in authorized test accounts
- [ ] Validate production Docker and staging deployment
- [ ] Record an end-to-end competition demo and submit through the official channel

## Full synthetic route

Use the **Compare job evidence** shortcut on Overview. In the Tern listing, expand **Decision timeline and insights**, then simulate an eligibility insight. The timeline labels this as synthetic. Compare the two other listings to see an academic conflict and a payment restriction.

Check Tern under **Company checks** and discover its synthetic hiring address under **Recruiters**. In the tracker, approve a prepared draft, run the quality dry run, and preview the browser handoff. Simulate submission and a recruiter reply. The history retains the simulated send even after you record an interview outcome or move the card to Offer. The **Email workspace** shows the recorded synthetic reply.

Complete an interview practice answer, upload a synthetic PDF and approve a resume review. **Intelligence** links skills to listing evidence. **Analytics** reports recorded events and identifies estimates explicitly. **Activity replay** shows the sequence of decisions. For the organizer's published process and the remaining submission checks, see [Competition submission](COMPETITION_SUBMISSION.md).

## 60-second pitch

A student finds three promising roles. One requires a higher CGPA, one asks for a fee, and one matches skills they can actually demonstrate. CareerPilot records that evidence, proposes a draft, checks it against the listing and candidate preferences, and waits for the student to approve. The student can track the response, practice for the interview, and see which repeated steps the app handled. The public demo uses synthetic data and clearly labels send and reply simulations.

## Three-minute product walkthrough

| Time | Action |
| --- | --- |
| 0:00–0:40 | Start the synthetic workspace, review the profile, and compare the three job outcomes |
| 0:40–1:20 | Examine eligibility weights, payment evidence, the simulated registry result and a sourced recruitment address |
| 1:20–2:15 | Prepare a draft, check quality, approve it, and simulate a send and reply. Show the resulting tracker history |
| 2:15–3:00 | Practice an interview answer, open the decision replay and show recorded activity with clearly labeled estimates |

## Five-minute technical walkthrough

1. Show PostgreSQL ownership, deduplication and the consent-controlled application state machine.
2. Run a synthetic assessment and explain the six score factors. Show a mandatory-cutoff override and an unknown input.
3. Compare deterministic, synthetic, and configurable live model output paths. Show evidence validation, bounded transient retry and usage reporting.
4. Show the organization registry boundary, mailbox metadata and Redis worker retry and stop tests. The local browser helper has no submission capability.
5. Show the reproducible benchmark, Chrome matrix, genuine commits and remaining release checks.

For a short presentation, use four slides covering student workload, evidence-driven workflow, verification and measured results, and release status. Keep the full engineering record in the repository.
