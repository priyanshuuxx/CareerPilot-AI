# Interaction audit

This audit covers implemented screens. API tests and browser tests measure different paths. Provider credentials were absent for live OpenAI and Gmail.

| Screen | Interactions | Verification |
| --- | --- | --- |
| Entry | Register, sign in, recover password, launch demo | Registration, login, demo and recovery in Playwright. Session invalidation through API tests |
| Overview | Navigate, analyze, practice interview, bookmark, prepare draft | Browser workflow exercises these actions |
| Discover jobs | Import pasted description, search, listing details, public board import | Mobile import/search in Playwright. Provider schema tests and successful live API route imports |
| Saved jobs | Add bookmark and visit saved list | Playwright |
| Profile | Edit sections, save, choose theme, export, delete, sign out | Profile save in Playwright, isolation/export/deletion/sign-out via API. Theme manually unverified |
| Resumes | Upload, expand extracted text, compare, download, delete | Valid and invalid upload and cross-account delete via API. Upload, text review, comparison and download via Playwright |
| Intelligence | Rank opportunities and filter by matched skill | Playwright |
| Analytics | View source and response data | Playwright checks the data table in a demo workspace |
| Applications | Review and edit draft, approve, withdraw, simulate, export, check Gmail | Approval, simulation, CSV in Playwright. Editing, duplicate and invalid transitions through API tests. Live Gmail unverified |
| Integrations | Connect and disconnect Gmail | Gmail MIME, token encryption and thread contract tests. Live OAuth and browser confirmation unverified |
| Automation | Configure schedule, run, pause/resume, refresh, edit, delete | Worker retry and idempotence with actual Redis and PostgreSQL. Create, pause, edit interval, and delete via Playwright. Run now, resume and refresh require expanded coverage |

Mobile navigation fits the tested 390 px viewport. The automated axe scan covers the mobile discovery screen in light mode.
