# Chrome interaction audit

The fresh-checkout Chrome run passed eight scenarios in 28.7 seconds. **Compare job evidence** calls the analysis API for each seeded listing. The test checked visible fit and cutoff badges, fee evidence, and disabled draft controls on the blocked examples.

Chrome 159 opened every implemented workspace screen at 1280 px and 390 px in light and dark mode. The full-page matrix captured screenshots and checked document overflow and WCAG A/AA axe tags. The test suite also exercised stateful controls in populated synthetic workspaces. These are scoped automated checks. Screen-reader walkthroughs, all keyboard combinations, and live providers remain outside this run.

| Screen | Exercised and observed | Remaining checks |
| --- | --- | --- |
| Sign-in and registration | Create account, switch form, sign in, sign out, generate and redeem recovery code, start synthetic demo | Live OAuth return under a deployed HTTPS origin |
| Overview | Navigation, notification loading/empty/error states, mark-read, eligibility, practice, bookmark and draft actions | Live provider notification population and screen-reader walkthrough |
| Discover jobs | Description import, CSV upload, search, eligibility evidence, interview feedback, synthetic insight, timeline | Public board import through UI on unstable external networks. Adapters had earlier live HTTP checks |
| Saved jobs | Bookmark saved and page opened. Empty state and mobile navigation | Removing a saved job from the populated mobile page |
| Applications | List and Kanban, search, filter, sort, approve, quality checks, browser preview, simulate send and reply, follow-up draft, date, outcome, drag to Offer, CSV | Live Gmail send and sync. Cross-browser drag. Repeated concurrent edits |
| Intelligence | Filter by skill node, select role node, inspect source evidence and ranking | Independent keyboard and screen-reader graph walkthrough |
| Analytics | Source table, change chart period, select a date bar, inspect recorded counts and estimates | Larger historical datasets and time zone display |
| Resumes | Upload PDF, expand extraction, compare keywords, download original, create and approve review, download cover-letter PDF | Chrome coverage for per-field PDF import confirmation, version deletion and live AI |
| Automation | Create, pause, edit, preview, resume, stop, start, refresh, delete. PostgreSQL and Redis worker test covers retry, preparation and stop | Run now and failed retry from the browser against a controlled provider fixture |
| Email workspace | Synthetic reply displayed after application status advance | Live thread sync, mailbox reconnect and Google account switch |
| Integrations | Read configuration without calling providers | Live Gmail OAuth, consent, revoke and authorized send. Live OpenAI model access |
| Company checks | Select synthetic listing, run check, read evidence | Chrome with live registry and offline failure. Live GLEIF route independently returned evidence |
| Recruiters | Discover sourced address, filter, edit notes, create/delete contact and reload | External source link cannot verify contact authority |
| Activity replay | Filter execution type and see stored resume review | Reload failure and pagination beyond 100 events |
| Career twin | Open persisted profile representation and navigate to editor | Every empty profile combination |
| Profile | Section tabs, update preferences, limits and pay policy, reload, theme, export, account deletion; API isolation and recovery | Every input boundary and file-related workflow in live profile |

Shared controls include sidebar collapse and expand, light and dark theme toggles, mobile page selection and browser history. The local browser helper filled name and email on a loopback form and blocked submission. It did not change a legal consent checkbox.

The first expanded run found low contrast in active navigation, avatars, text links, and help text. Color tokens were corrected and both themes were rerun. Ambiguous test locators were scoped to their corresponding cards and badges. No automated WCAG violations or horizontal document overflow were reported in the passing matrix. This document does not certify exhaustive every-control coverage.

The sprint added a separate mobile sign-in axe scan and a registration path that saves and resumes onboarding after reload. The scored fit view explains that a failed mandatory requirement overrides the raw factor scores and names distinct candidate restrictions. Existing desktop and mobile workspace matrices were rerun. See [Test Results](../TEST_RESULTS.md).
