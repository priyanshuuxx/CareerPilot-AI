# CareerPilot final demo (3–5 minutes)

This walkthrough uses synthetic data only. Every external action in the demo is a simulation or a local preview; it does not send email, submit a job application, or create a real calendar event.

1. Start PostgreSQL and Redis with `docker compose up -d --wait postgres redis`, apply migrations with `npm run db:migrate`, and run `npm run dev`.
2. Open `http://localhost:5173`, choose **Explore a synthetic demo**, and point out the isolated workspace, candidate profile, and evidence-backed opportunity list.
3. Open an opportunity. Show the qualification evidence, independent company verification, recruitment-risk indicators, semantic fit score, and the explainable decision timeline.
4. Open the resume studio. Review the deterministic gaps, generate the tailored draft, approve it, and show the versioned resume/cover-letter artifacts. Explain that AI suggestions remain separate from deterministic eligibility checks.
5. In Applications, move the synthetic application through the Kanban columns. Use **Prepare browser handoff** to show the authorized, write-blocked form plan; do not submit an external form.
6. Open the activity replay. Filter the persisted trace by workflow and show model evidence, discovery, application preparation, recruiter extraction, follow-up preparation, and interview practice events. Point out owner isolation and tool arguments.
7. Open Interview practice and the Career Intelligence Graph. Demonstrate a skill-gap recommendation leading to a personalized practice prompt and learning roadmap.
8. End on analytics/automation controls. Show dry-run scheduling, approval gates, rate-limit state, and the explicit “simulated” labels. Mention that Gmail, Calendar, OpenAI live calls, public hosting, and manual VoiceOver require the external setup listed in `docs/DEPLOYMENT.md`.

For a clean reset, remove only the local demo workspace through the UI and recreate it; do not use real candidate data.
