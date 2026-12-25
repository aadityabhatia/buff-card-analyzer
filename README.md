# Buff Card Scheduler

A browser-based tool for course directors and instructors who need to decide the class meeting days for a course and produce the final schedule for entry into AMS. Upload a Buff Card calendar export, review the cleanup recommendations, select the dates the class will meet, validate the result, and export a clean schedule. Everything happens in the browser; nothing is uploaded or stored remotely.

## Who it's for

Course directors and instructors who maintain a Buff Card calendar and need to turn it into a final meeting-day schedule for a course.

## What it does

The flow is:

1. Upload a Buff Card `.ics` file.
2. Review the cleanup recommendations — remove `DEAN Prime` sessions, drop Friday classes in weeks with more than four classes, and remove the final meeting. These are recommendations only: they set the default selection and never hide or remove meetings.
3. Select the meeting dates on the weekly calendar (AT A GLANCE), or via the meeting list, to build the schedule.
4. Validate the result against the 30-day-1 / 30-day-2 target.
5. Export the final schedule as a markdown table or a CSV file, ready for AMS entry.

## How to use it

1. Open the app and choose an `.ics` file with the Choose .ics file button, or drag the file onto the upload panel. Only the first selected file is processed.
2. Wait for processing to finish. The upload panel shows the class-meeting count, first day, and last day. If the counts differ from the expected 40 day-1 and 40 day-2 meetings, a warning appears in the FILTERS panel — this never blocks processing.
3. Review the cleanup recommendations in the FILTERS panel. Each rule can be toggled. Meetings removed by an enabled rule stay visible but start unselected; you can select them manually if you want. Plain `DEAN` summaries are not removed by the `DEAN Prime` rule.
4. Select the dates the class will meet on the WEEKLY CALENDAR (AT A GLANCE): every class meeting is shown as an individually selectable icon. The MEETING LIST table shows the same selection with checkboxes. Day-1 points and Day-2 points are visually distinct, and the panel shows day-type counts.
5. Check the VALIDATION panel. It reports four checks: Day 1 count is 30, Day 2 count is 30, no ISO week has more than 4 selected classes, and no selected meeting contains `DEAN Prime`. Deviations warn but never block the export.
6. Pick a date format (ISO, long English, or short) and choose an export action: Download Markdown, Download CSV, Copy Markdown, or Copy CSV.

## Deployment

The site deploys to GitHub Pages via `.github/workflows/deploy.yml` on every push to `main` and via `workflow_dispatch`.
Deployment uses the Pages artifact flow; it does not use a `gh-pages` branch.
Before the first deploy, set repo Settings → Pages → Build and deployment source to "GitHub Actions".
Site URL: https://aadityabhatia.github.io/buff-card-analyzer/.

## What you get

- A markdown table or a CSV file with exactly three columns: `Meeting`, `Day 1`, and `Day 2`. No extra metadata columns.
- One row per meeting, numbered from 1. Rows are padded with blank cells when one side has fewer meetings, and the row count is the larger of the two selected counts. Pairing follows your selection order exactly — the app does not re-sort or re-pair dates by proximity.
- Date formats: ISO (`YYYY-MM-DD`, the default), long English (weekday, month, day, year), or short (three-letter weekday, two-digit day, three-letter uppercase month, e.g. `Wed 06JAN`). The same choice applies to both formats.
- Deterministic content: the same selection and date format produce the same file every time.
- Copy actions place the exact same content as the downloads on the clipboard, so you can paste straight into AMS or a document.
- Files are named from the source file, e.g. `<source-base>_schedule.md` and `<source-base>_schedule.csv`.

## Privacy and sharing

The `.ics` file is read in the browser only and is never uploaded or persisted remotely. The URL-hash share link also lives in the browser only — but anyone who opens the link can see the schedule, so share links like personal data.

Sharing is automatic: the link in the address bar always reflects the current state (the class-meeting data, your selection, the rule toggles, and the date format). Opening a shared link restores the calendar without uploading a file. There is no copy-link button — copy the URL from the address bar.

## Limitations and known gaps

- AMS import format is unverified against an authorized real sample. Headers and file names are reasonable assumptions; verify the export against an authorized AMS sample before finalizing.
- Browser support: Chromium is verified. Safari/WebKit is not verified in this environment.
- The parser is tuned to the Outlook-derived Buff Card export and is not a general-purpose `.ics` library. Other `.ics` formats may not parse correctly.
- The 40/40 day-1/day-2 meeting count is an expectation, not a hard block. Other counts still export, with a warning.
- The 30-row target is a guideline: exports still work with fewer or more meetings, with the day-1/day-2 columns blank-padded or trimmed accordingly.

## For developers

Technical detail lives in `artifacts/specs.md` (requirements), `artifacts/design.md` (architecture and locked decisions), and `AGENTS.md` (repo conventions).
