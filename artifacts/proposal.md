# Proposal: Static TypeScript Buff Card Web App

## 1. Problem statement

Today the Buff Card analysis lives in a Python marimo notebook (`buff.py`). To use it, someone must have Python and marimo installed and be able to run notebook code. The user's goal is simpler: take a Buff Card calendar export (`.ics`), see the class meetings, apply the standard Buff Card cleanup recommendations, select and validate which days the class will meet, and export the result in formats that can be entered into the course registration system (AMS).

We propose replacing the notebook with a static web application written in TypeScript. A course director or instructor opens the app in a browser, uploads the `.ics` file, works through the cleanup and selection steps, and downloads the final schedule — no local installation or code execution required.

## 2. Scope

In scope

- Upload a Buff Card `.ics` calendar from the user's device
- Extract the class meetings from the file
- Expect 40 day-1 and 40 day-2 meetings, but tolerate deviations (for example 39) without blocking the user
- Apply the recommended cleanup rules: remove DEAN Prime sessions, drop Friday classes in weeks with more than four classes, remove the final meeting. All three are recommendations the instructor can override.
- Present the results: filtered candidate list, weekly calendar view, day-type counts, and a 30-row day-1/day-2 schedule
- Let the instructor select the dates the class will meet and validate the final set (classes meet 30 times out of 40)
- Export the final schedule for AMS entry as a markdown table and CSV

Out of scope

- Scheduling, registering for, or dropping classes
- Editing the `.ics` file or exporting a modified calendar
- Accounts, syncing, or any server-side processing
- Replacing the institution's official scheduling system

## 3. Users and jobs

- Primary user: a course director or instructor deciding the class meeting days for their course.
- Job: "Show me the candidate meetings after the standard Buff Card cleanup recommendations are applied."
- Job: "Let me choose which days the class will actually meet and validate the result."
- Job: "Give me the final schedule as a markdown table or CSV so I can enter it into AMS."

## 4. High-level workflow

```mermaid
flowchart LR
    A[Upload .ics file] --> B[Parse class meetings]
    B --> C[Expect 40 day-1 and 40 day-2 meetings, warn on mismatch]
    C --> D[Apply recommended cleanup rules, overridable]
    D --> E[Final candidate meeting list]
    D --> H[Week-by-week calendar view]
    D --> I[Day-1 / Day-2 counts]
    D --> J[30-row day-1 and day-2 schedule]
    E --> K[Instructor selects meeting dates]
    K --> L[Validate the selected set (30/30 + week and DEAN Prime checks)]
    L --> M[Export markdown and CSV]
```

## 5. Expected outcome and success criteria

- An instructor with a Buff Card `.ics` file can produce the same validated, filtered candidate list as the notebook.
- The instructor can see the effect of each cleanup rule and override any recommendation.
- The instructor can select the dates the class will meet and see a validated final set.
- The final schedule can be exported as a markdown table or CSV suitable for AMS entry, defaulting to ISO dates, with long English and short date formats available for both.
- No Python runtime or local installation is required; all processing happens in the browser.

## 6. High-level design intent

- A single static client application; parsing, filtering, selection, and export all happen in the browser, with no server involved.
- The user-facing flow mirrors the notebook sections and adds the selection and export steps the instructor needs.
- Business rules and data shapes follow the notebook so candidate results stay consistent with what users already see there.
- Each cleanup rule is isolated so it can be overridden by the user and changed in one place.

## 7. Decisions and confirmed answers

- Audience: course director or instructor choosing class meeting days. There are 40 assigned days of each type (day 1 vs day 2), and classes meet 30 times out of 40 during the semester.
- Users select the dates and validate the final output; the selection (not the raw file) drives the exports.
- Exports are expected, for easy entry into AMS: a three-column markdown table (`Meeting`, `Day 1`, `Day 2`) and a CSV file, both defaulting to ISO `YYYY-MM-DD` dates and named from the source file. Long English and short `Mon 04JAN` dates are also selectable and apply to either format. Header labels and file names are reasonable assumptions and can be adjusted after review.
- Drop rules are recommendations; instructors can override them. The Friday rule is confirmed: drop Friday classes in weeks with more than four classes.
- "Remove the last day of classes" removes exactly one meeting, the very last one. No assumptions about which weekday it falls on.
- The 40/40 expectation is not a hard block: the file should have 40 of each but might have 39. Expect 40 and warn, but do not prevent processing.
- Validation never blocks export: the VALIDATION panel reports ✅/❌ checks for the 30/30 target (Day 1 count is 30, Day 2 count is 30) and for two rule-based checks (no ISO week has more than 4 selected classes, no selected DEAN Prime meeting). A 30/30 deviation also shows a warning, and export always uses the greater of the two selected counts.
- Dependencies are pinned by exact version with a committed lockfile. Vite+ 1.12.0 (the unified toolchain: Vite 8 + Rolldown for builds, Vitest 5 for tests, Oxlint for linting, Oxfmt for formatting, tsrs for type-checking); civil-date parsing, ISO week math, and date output are hand-rolled, so no date-formatting library dependency is needed.
- The `.ics` parser should stay simple; the file is typically exported from Outlook and the format is not expected to change much. Unit tests should catch parsing errors.
- Positional day-1/day-2 pairing is intended. The instructor decides when either day meets, so the app must not assume any proximity or ordering between a paired day-1 and day-2 date; pairing is not inferred from date order or adjacency.
- No specific branding expectations.
- An example file, `fixtures/example-buff-card.ics`, is present in the project directory and is used directly by the parser and export tests.

## 8. Exploratory: web component published to npm

The user is considering packaging the functionality as a web component and publishing it to npm, with a demo static page importing it through a CDN. This is feasible and was not decided. Initial assessment:

- Build a framework-agnostic custom element (for example `buff-card-app`) with Shadow DOM for style isolation, compile TypeScript to standards-compliant ESM, and publish library types (`.d.ts`) to npm.
- A demo page can load it from a CDN (jsDelivr, unpkg, or similar) with a module script and use the element directly; that works on static hosts such as GitHub Pages.
- Define a small, stable public API: attributes for configuration, properties and events for programmatic use (file chosen, validation result, export ready), and methods returning markdown and CSV strings. Shipping a documented TypeScript type surface is part of the work.
- Keep the bundle predictable: ship the chart library as a bundled dependency but lazy-load it, or publish a second entry point without the chart for consumers who do not need it. Expect a few hundred kilobytes gzipped with the chart included.
- Use CSS custom properties for theming rather than hard-coded colors; Shadow DOM keeps the host page's styles out of the component, at the cost of some theming flexibility.
- Testing should cover parser and filter units plus component behavior (Testing Library or Playwright) and a visual demo (Storybook or a static examples page).
- Publishing requires npm namespace/name checks, versioning discipline, provenance or signed publishes, and a maintenance owner; consumers pin versions, so avoid breaking changes in the public API.
- A hosting decision for the demo page is still needed; npm distribution and hosting are separate concerns.

This can be decided later without changing the core application requirements in `artifacts/specs.md`.

## 9. Risks summary

- Misinterpreting the cleanup rules would change the instructor's final schedule; overrides reduce but do not remove this risk.
- The "final one meeting" removal needs a tie-break rule when the last date contains both a day-1 and a day-2 meeting.
- The exact meaning of "30 times out of 40" needs confirmation: 30 paired day-1/day-2 rows, or 30 total meetings.
- The simplified parser may fail on exports that differ from the reference example; unit tests are the primary guard.
- Export formats must match what AMS accepts; agreed column layouts and a sample expected file are needed.
- Web component publishing adds API stability, versioning, and maintenance obligations.

## 10. Next steps

1. Confirm the open questions in `artifacts/specs.md`.
2. Scaffolding: create the TypeScript project and import the example `.ics` at `fixtures/example-buff-card.ics` as a test fixture with expected counts.
3. Implement parsing, validation (warning only), and filtering with override support first, then selection, views, and exports.
4. Acceptance: compare app output against the notebook on the fixture files and verify exported markdown and CSV content.
