# Buff Card Scheduler (Web App)

A browser-based replacement for the `buff.py` marimo notebook. A course director or instructor uploads a Buff Card calendar (`.ics`), reviews the standard cleanup recommendations, selects the days the class will meet, validates the result, and exports the final schedule for entry into AMS.

Status: design complete; implementation in progress (core + UI; Playwright E2E passing on Chromium; WebKit/Safari gap documented).

## Repository contents

- `buff.py` - reference marimo notebook that defines the current behavior.
- `2027-2_Buff_Card.ics` - reference Buff Card calendar used as the test fixture. It contains 40 day-1 meetings, 40 day-2 meetings, and non-class events.
- `artifacts/proposal.md` - problem statement, scope, users, workflow, decisions, and risks.
- `artifacts/specs.md` - the requirements baseline for implementation.
- `artifacts/design.md` - architecture, locked decisions, acceptance traceability, and implementation guidance for the web app.

## User flow

1. Upload a Buff Card `.ics` file. Processing happens entirely in the browser; the file is never sent to a server.
2. The app extracts class meetings (summaries starting with `1-` or `2-`) and expects 40 day-1 and 40 day-2 meetings. Deviations show a warning but do not block processing.
3. Review and change the cleanup recommendations in the CLEANUP panel: remove `DEAN Prime` sessions, drop Friday classes in weeks with more than four classes, and remove the final meeting. Plain `DEAN` summaries are not removed by the `DEAN Prime` rule. Recommendations decide what is selected by default; they never remove or hide meetings from AT A GLANCE.
4. The instructor selects meeting dates on the AT A GLANCE week calendar, sees day-type counts, and reviews the 30-row day-1/day-2 schedule. All class meetings are always visible; cleanup-filtered dates are shown unselected by default and can be re-selected manually.
5. Validate the projected pairs in the 30-row day-1/day-2 schedule. Deviations warn but still export `n` rows, where `n` is the greater of the two selected counts.
6. Export the final schedule as a markdown table or CSV with three columns (`Meeting`, `Day 1`, `Day 2`), defaulting to ISO dates (`YYYY-MM-DD`). Download the file or copy the identical content to the clipboard in either format. The same content can be downloaded or copied to the clipboard (markdown or CSV).

## Key decisions

- Static web application; no server-side processing and no remote upload.
- Pairing is positional and defined by the instructor's selection, not by date order or proximity. The instructor decides when either day meets, so the app must not assume the paired dates are close or ordered.
- Cleanup rules are recommendations that determine the default selection only: meetings removed by an enabled rule are shown but start unselected, and the instructor can select them manually. Filters never hide or remove rows from AT A GLANCE.
- AT A GLANCE (the week calendar) is the main focal point and the selection surface: every class meeting is visible and individually selectable.
- The 40/40 meeting count is an expectation, not a hard validation block.
- Exports are limited to markdown and CSV with three columns and no metadata; downloads and clipboard copies share the same deterministic content.
- The parser stays simple and is tuned to the Outlook-derived export; unit tests catch format drift.

## Implementation notes

- `artifacts/design.md` is the architecture and locked-decision baseline; `artifacts/specs.md` is the requirements baseline; `artifacts/proposal.md` provides context.
- The stack is chosen: vanilla TypeScript + plain custom elements, Vite build, no framework or chart library (see design doc §5).
- Fixture golden baseline: 80 class meetings default to a 68-meeting selection (3 `DEAN Prime` removals from the default, 8 Friday drops, 1 final meeting `2-40`); the selection is 34 day-1 + 34 day-2 and exports 34 rows; the 30-row schedule trims rows 31-34.
- Export area provides Download Markdown/CSV and Copy Markdown/CSV actions with identical content.
- Sharing: the app encodes the full class-meeting dataframe plus the current selection into the URL `#share=` fragment (deflate-raw + base64url when supported, raw fallback otherwise). Opening a shared link restores everything without uploading a file; every state change keeps the link current. Building the compressed full payload costs about 1.2 kB, under the ~2,000-character practical share limit. The hash stays in the browser only — it is never sent to a server, but anyone who opens the link can see the schedule, so share links like any personal data.
- Pairing is positional in candidate order filtered to the selection; never re-sort selected rows by date. The 40/40 count is a warning, never a block.
- Packaging as an npm web component was considered and set aside; the app ships as a static web page.
- Accessibility target is WCAG 2.1 AA. Exact visual fidelity to the notebook is not required; the calendar and table views must carry the same information.

## Open items

- Verify the AMS import format against an authorized real sample before finalizing export headers and file names.
- Confirm selection-order semantics with users during implementation (default locked: candidate-order pairing).
