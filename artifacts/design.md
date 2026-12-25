# Design Document: Buff Card Scheduler (Static TypeScript Web App)

- **Status:** implementation complete. Verification: the unit and integration suites pass against the new fixture; the fixture golden baseline was reproduced by an independent audit (`python/audit_buff.py`); the Playwright smoke passes on Chromium; `vp check` (Oxfmt + Oxlint + tsrs type-check) and `vp test` (Vitest 5) both pass. The WebKit/Safari gap is documented as an open gap for future improvement, with no immediate plans to address it (§8). The decisions below describe the shipped implementation.
- **Date:** 2026-11-19
- **Related artifacts:** `artifacts/specs.md` (requirements authority: FR-1..FR-17 / NFR-1..NFR-9), `artifacts/proposal.md` (context), `buff.py` (reference notebook), `fixtures/example-buff-card.ics` (reference fixture), `fixtures/malformed/` (parser corpus), `python/audit_buff.py` (independent golden-baseline audit), `AGENTS.md` (conventions and commands).
- **How decisions were made:** library/tooling research via Context7 and live registry checks; prior-art research via Exa; reference behavior verified by reimplementing `buff.py` and running it against the fixture (exact numbers in §6.11).

## 1. Overview

The Buff Card Scheduler is a single static web application that replaces the marimo notebook `buff.py`. A course director or instructor uploads a Buff Card `.ics` export, sees every class meeting on the AT A GLANCE weekly calendar (meetings excluded by the cleanup recommendations start unselected but stay visible and individually selectable), selects the dates the class will meet, and exports the final schedule for AMS entry. All processing happens in the browser; the file is never sent to a server.

## 2. Scope

In scope

- Upload a local Buff Card `.ics` file (client-side only).
- Extract day-1 (`1-`) and day-2 (`2-`) class meetings and warn (not block) when counts deviate from 40/40.
- Apply three overridable cleanup recommendations that define the default selection and show how many meetings each excludes; excluded meetings stay visible and selectable.
- Render AT A GLANCE: the weekly calendar of every meeting, with each meeting individually selectable, plus day-type counts and a 30-row day-1/day-2 schedule.
- Let the instructor select the meeting dates on AT A GLANCE or in the Meeting list table, validate the result, and download or copy the markdown and CSV exports.

Out of scope (v1)

- Scheduling, registration, AMS integration, accounts, persistence/login.
- Editing the `.ics` file or exporting a modified calendar.
- Publishing to npm as a web component: set aside (user decision — the app ships as a static web page).
- Any server-side processing or runtime network access.

## 3. Users and workflow

1. Select a `.ics` file; the app shows the file name and processes it in the browser.
2. The app extracts all class meetings (with count warnings) and applies the default cleanup recommendations; excluded meetings render unselected on AT A GLANCE, where all meetings stay visible.
3. The instructor toggles each recommendation and sees the default selection update immediately; manual selections persist and can override the recommendations.
4. The instructor selects the dates the class will meet directly on the AT A GLANCE points or in the meeting-details table, reviews the 30-row schedule, and validates.
5. The instructor downloads or copies the selected schedule as markdown or CSV (both formats change together when the date format changes).

## 4. Architecture

### 4.1 Shape

- **Static SPA, no server.** `npm run build` produces `dist/` (HTML + hashed JS/CSS); the result is copied to any static host and works offline after load. NFR-2 satisfied: no runtime network access, file data never leaves the browser.
- **Single page, full-viewport-width layout, sectioned, not routed;** responsive for desktop and tablet; long lists scroll and the two-column top row stacks on mobile (NFR-5). The page is: hero header → top row (upload drop target, half width, with the Processing status inside it | FILTERS, half width) → the WEEKLY CALENDAR panel (the AT A GLANCE grid) → the MEETING LIST panel (its semantic table + sr-only list twin, a sibling panel directly below the calendar, no toggle) → bottom row (validation + export on the left, PROJECTED PAIRS 30-row schedule on the right) → transient copy-feedback line → privacy footer. The hero header renders `<h1>Buff Card Analyzer</h1>` with no eyebrow element and a supporting paragraph reading exactly `Choose your drops, share the link, and export to Markdown or CSV.` Only the first selected file is processed.
- **Empty state (no file uploaded):** only the hero header, the upload panel (full-width top row containing just the upload panel), and the privacy footer are rendered. The FILTERS panel, the WEEKLY CALENDAR / MEETING LIST panels, the bottom row (validation + export + schedule), and the copy-feedback line are all hidden.
- **Vanilla TypeScript with plain custom elements.** No framework: the UI is tables/lists/forms/grid, where a framework buys little and adds 10–50 kB. No UI library is installed or referenced in `package.json` (there is no Lit dependency and no import of one); the "optional Lit" idea was forward-looking only and never shipped. **DOM decision (locked): v1 uses light DOM with normal CSS — no Shadow DOM.** Shadow DOM is deferred to the npm-packaging milestone; light DOM keeps styling, tooltips, and `happy-dom` testing simple, and the app is not yet a distributed component.
- **No persistence.** State lives in memory for the session; a plain reload resets it, while a reload with the canonical `#d…`/`#r…` share fragment restores the encoded state (§4.6; legacy `#share=` links still decode). Server-side persistence is explicitly out of scope (a future option, not a v1 requirement).
- **Panel emphasis (current):** emphasis is carried by thick **top** borders only — the WEEKLY CALENDAR/AT A GLANCE (`border-top: 4px solid var(--accent)`) and FILTERS/cleanup (`border-top: 4px solid var(--cleanup-border)`, which resolves to `--accent`), so the two panels read as a matched pair. No panel uses a left-edge/rail emphasis (the earlier FILTERS left emphasis is gone).

### 4.2 Module layout

```
src/
  main.ts              # entry: <app-shell> custom element, layout render + event wiring
  core/
    types.ts           # Meeting, CivilDate, CandidateList, Selection, Validation, ExportOptions, RuleState
    parse/
      parse-ics.ts     # VEVENT extraction (RFC 5545 line folding, escaped separators)
      parse-date.ts    # civil-date parsing from the three accepted DTSTART forms
      classify.ts      # summary → day type / meeting number / cleaned summary
    rules/
      dean-prime.ts    # rule 1: filter summaries containing "DEAN Prime"
      friday-drop.ts   # rule 2: filter Friday classes in ISO weeks with >4 classes
      final-meeting.ts # rule 3: filter exactly one, the last meeting
      apply-rules.ts   # order: DEAN Prime → Friday → final; returns all meetings + filtered/default-selection ids
    selection/
      selection.ts     # stable membership set + canonical candidate order
      schedule.ts      # positional pairing, trim/pad to 30, max() export rows
      validation.ts    # 30/30 day-count target, four-check list, warnings, export row count
    export/
      format-dates.ts  # ISO default + long English format via fixed name tables
      export-markdown.ts
      export-csv.ts
      export-filename.ts
    share/
      share-url.ts     # deterministic compact dataframe payload + strict non-throwing decoder
  ui/
    store.ts           # single AppState owner, actions, pure selectors
    render.ts          # minimal DOM render helper + event delegation
    share-sync.ts      # #d/#r fragment read/encode/decode (deflate-raw + base64url, raw fallback; legacy #share= decode)
    components/        # file-upload.ts (drop target, half-viewport upload column),
                       # status-bar.ts (ICS summary: class-day count, first/last day),
                       # counts-panel.ts (FILTERS rules, per-rule tallies, 40/40 count warnings),
                       # week-calendar.ts (WEEKLY CALENDAR grid + MEETING LIST table twin, all selectable),
                       # schedule-30.ts (PROJECTED PAIRS), validation-panel.ts, export-panel.ts
    styles/            # tokens.css (CSS custom properties), layout.css, grid.css
  tests/               # core.test.ts, ui.test.ts, malformed-corpus.test.ts, e2e/smoke.spec.ts
fixtures/              # repo-root reference calendar (example-buff-card.ics) + malformed/ parser corpus (not under src/)
python/                # audit_buff.py — independent re-implementation of the notebook baseline
```

Business logic (`core/`) is pure and DOM-free so it is unit-testable without the DOM; views render read-only. Rules are isolated per NFR-8 and each returns the meetings it excludes from the default selection plus what it would exclude when disabled, so counts reconcile with the UI (FR-17). Parsing is deterministic and never throws: malformed input yields collected skip reasons.

View note: `week-calendar.ts` is the primary selectable view — every parsed meeting is rendered as an individually selectable point (selected/unselected state on the WEEKLY CALENDAR grid, native checkboxes in the MEETING LIST table twin). The separate `candidate-list` and `selection-panel` components were removed as redundant: the WEEKLY CALENDAR shows the full ordered meeting list with per-point selection, and that ordering still defines positional pairing.

### 4.3 Data model

- `CivilDate { year, month, day }` (1-based) plus `isoWeekYear`, `isoWeek`, `weekday` (full English name Monday…Sunday). Notebook-style date strings are parsed into these integers — never into `Date` objects built from the string, because that would apply the browser's local timezone and can shift the civil date (specs `YYYYMMDDTHHMMSS` is a civil date, not local midnight).
- `Meeting`: `{ id, date, weekday, isoWeekYear, isoWeek, dayType: '1'|'2', meetingNumber, summary, source: { file, eventIndex } }`. `id` is stable under re-render, so selection survives view updates and duplicates stay distinct rows.
- `ParsedFile`: `{ filename, ok, meetings, skipped: SkippedEvent[], error? }`; malformed events counted by reason (missing summary, unparseable date, not a class event, unparseable meeting number).
- Rule state: `{ id, enabled, removed: Meeting[], wouldRemove: Meeting[] }` per rule — `removed` holds the meetings excluded from the default selection by the enabled rule, `wouldRemove` the same set if the rule were enabled; all rules default-on.
- Selection: membership set of meeting ids; the canonical presentation order is candidate order filtered to the membership (never click order, never a date re-sort).
- Export options: `{ format (download choice), dateFormat: 'iso' | 'long' | 'short', fileNameBase }`; the date format is shared by markdown and CSV.
- No second copy of truth: derived views (counts, schedule rows, validation, export rows) are functions of this state.

### 4.4 Tooling and process

Dev/build and test commands live in `package.json`; nothing here changes the runtime model. Versions pinned at review time (2026-12-24): Vite+ **1.12.0** (unified toolchain: Vite 8 + Rolldown for builds, Vitest 5 for tests, Oxlint for linting, Oxfmt for formatting, tsrs for type-checking; strict), happy-dom 21.0.4, `@testing-library/dom` 10.4.2, Playwright 1.66.1, Node v26.13.1 / npm 11.20.0. There is **no runtime dependency at all** — the date-fns dependency was removed. No UI library is installed or referenced (`package.json` has no Lit dependency and no source file imports one); the earlier "optional Lit" idea was forward-looking only and was never adopted.

**Hand-rolled date math (no date-library dependency):** civil-date parsing, ISO week/year computation, ISO week monday, and week/weekday helpers are hand-rolled in `parse-date.ts` and `format-dates.ts` with fixed in-repo name tables, so no `Date` is constructed from a notebook date string (which would apply the browser's local timezone and can shift the civil date). This keeps parsing and output deterministic across browsers and keeps the runtime dependency-free. If a future milestone prefers library helpers, adding one is a deliberate dependency change (pinning policy below); no date library is needed today.

**Pinning policy:** application dependencies are pinned by exact version with a committed lockfile; upgrades happen only through deliberate, reviewed dependency-update changes, never automatically.

CI runs: `vp check` (format + lint + type-check), `vp test` (Vitest 5/happy-dom), Playwright E2E smoke, and a bundle-budget check (`vp build` + `scripts/check-bundle.mjs`; gzip dist JS+CSS, assert < 50 kB; the shipped bundle measures 12.84 kB). The <50 kB figure is an internal performance target, not a spec mandate (framework/across-browser choices in the proposal stay open; no chart library is used because none is needed).

**E2E environment gap (open):** the Chromium Playwright smoke passes with `@playwright/test` 1.66.1 (`npx playwright install chromium` succeeded). WebKit/Safari remains unverified: the Playwright browser system dependencies (`npx playwright install-deps`) could not be completed for WebKit in this environment, so the WebKit/Safari E2E run cannot be executed here and cross-browser parity beyond Chromium remains unverified (§8). This is an environment gap, not a reported test failure, and it is recorded as an open gap for future improvement — there are no immediate plans to address it.

### 4.5 State ownership and view wiring

- One `AppState` class owns all session state (`sourceName`, parsed file, rule states, selection, export options, status/copy-feedback messages). It exposes query selectors (`meetings`, `counts`, `schedule`, `exportRows`, `validation`, `ruleStates`, `isFiltered`) and mutation methods (`setRules`, `setRule`, `selectMeeting`, `selectAll`, `setDateFormat`, `setExportFormat`, `setCopyFeedback`, `setStatusMessage`) and emits a single `statechange` event per mutation.
- View custom elements are stateless renderers: each renders from `AppState`, re-renders on `statechange`, and emits user-intent events instead of mutating state directly. Views never mutate state.
- `main.ts` wires the flow: file selection → parse (pure) → `applyRules` (pure) → `AppState` update → views re-render. Every mutation funnels through `AppState`, so counts, warnings, calendar, schedule, and export preview cannot diverge (FR-17).
- Element API (v1, actual): the app is a single custom element `<app-shell>` (defined in `main.ts`) that owns the `AppState`, renders the whole layout, delegates input through `renderInto`, and restores focus to the equivalent element after re-renders (including focus inside the WEEKLY CALENDAR/MEETING LIST and FILTERS controls). It is composed of presentational render functions — `fileUpload()`, `statusBarContents()`, `countsPanel()`, `weekCalendar()` (which renders both the WEEKLY CALENDAR grid and the MEETING LIST table twin), `schedule30()`, `validationPanel()`, `exportPanel()` — each returning HTML for a given state and imported directly by `main.ts` and the tests. The stable contract is DOM/data-attribute driven: `data-action="upload|rule|selection|select-all|date-format|export|copy"`, `data-rule`, `data-id`, `data-format`, plus stable labels (`Choose an ICS calendar file`, `Download Markdown`, `Download CSV`, `Copy Markdown`, `Copy CSV`) and panel hooks (`filters-title`, `meeting-list-title`, `validation-title`, `.copy-feedback`); shared state travels in the canonical `#d…`/`#r…` URL fragment (legacy `#share=` decodes too). The earlier plan for separate `<file-input>`/`<rule-toggle>`/`<calendar-view>` elements was superseded: v1 collapsed to `<app-shell>` plus these functions.
- npm milestone (forward-looking): the same `core/` modules become the component engine; a small published element API would then need to grow the documented public surface (attributes, properties, events, methods returning markdown/CSV).

### 4.6 URL-hash sharing

Added on request so a calendar can be shared by copying the URL, with no server involvement.

- **Format:** canonical `#<marker><token>` — the marker is the first character of the fragment, with no `share=` prefix. Legacy `#share=` links still decode for backward compatibility. Marker `d` = deflate-raw compressed, `r` = raw; token is base64url of deterministic compact JSON. `base64url` avoids `#`, `/`, and `+` in the fragment.
- **Payload:** `{ v: 1, src: <filename>, meetings: [{ i, d, t, n, s }], selected: [indices], rules?, fmt? }` — every parsed **class meeting** with stable source identity (`i` = parsed event index), civil date (`YYYYMMDD`), day type, meeting number, and summary/description. Non-class (irrelevant) events are intentionally excluded, along with their skip reasons. The current selection, rule toggles, and date format are included (`fmt` is `iso` | `long` | `short`).
- **Measured sizes** (fixture): all 80 meetings with descriptions = 4,016 raw / 5,355 base64url / **1,238 deflated+base64url**; selection-only = 615 raw / 182 compressed. The compressed full payload is ~1.2 kB, comfortably under the ~2,000-character practical share ceiling (Firefox bookmarks/history cap at 2,000; iOS Safari copy/paste truncates around 4,096; Chromium hard cap is 2 MB but copy/paste truncates around 32 KB). Compression is therefore needed for a _full_ standalone share; selection-only sharing would fit uncompressed.
- **Compression:** `CompressionStream`/`DecompressionStream` (`deflate-raw`) are baseline since Chrome 80, Edge 80, Firefox 113 (May 2023), and Safari 16.4 (Mar 2023); no dependency added; the sharing code keeps the shipped bundle within the measured 12.84 kB gzip figure (§4.4). Raw fallback is used when the Web APIs are absent and remains loadable.
- **Behavior:** on connect, a valid `#d…`/`#r…` fragment (or a legacy `#share=` link) restores the full calendar and selection without an upload (no `.ics` needed); on every state change the fragment is rewritten via `history.replaceState`, so copying the URL at any time shares the current state. Uploads override decoded state. Undecodable fragments show a one-time status warning and never crash.
- **Privacy:** the hash is never sent to a server (fragments are stripped from HTTP requests) and stays client-side, but it does live in browser history/bookmarks/clipboard; opening a shared link exposes that schedule to the opener — document this in the UI copy.
- **Open decision:** sharing is automatic (state changes update the hash); there is no explicit "copy link" button — users copy the URL from the address bar. Add a copy-link affordance if user testing shows discoverability is a problem.

## 5. Locked technology decisions

| ID   | Decision                                                                                                                                                                                                                                                                                            | Rationale                                                                                                                                                     |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | Static SPA, no server, single page, memory-only state                                                                                                                                                                                                                                               | Matches proposal §6, specs FR-1/NFR-2; simplest correct architecture                                                                                          |
| D-02 | Vanilla TS + plain custom elements, light DOM, no framework in v1                                                                                                                                                                                                                                   | UI is table/list/grid; keeps bundle tiny, tooltips and happy-dom tests simple; Shadow DOM deferred to packaging for the npm milestone                         |
| D-03 | Hand-rolled `.ics` parser per FR-2 (no `ical.js`)                                                                                                                                                                                                                                                   | Spec mandates simplicity; `ical.js` is MPL-2.0, ~23 kB gzip, generic; parser isolated and unit-tested                                                         |
| D-04 | Parser supports RFC 5545 line folding (unfold continuation lines)                                                                                                                                                                                                                                   | Cheap and prevents format drift; tested with a folded fixture; documented deviation from the notebook (no other change)                                       |
| D-05 | Hand-rolled civil-date parsing for `YYYYMMDDTHHMMSSZ`, `YYYYMMDDTHHMMSS`, `YYYYMMDD`; ISO week/year helpers and civil-date math also hand-rolled (no `Date` built from notebook date strings); **date-fns is not used**; fixed in-repo name tables for long/short/weekday names (no locale imports) | Avoids timezone-dependent `Date` shifting and locale-dependent output; deterministic across browsers; zero runtime dependencies                               |
| D-06 | Week grid rendered as CSS Grid/SVG **without a chart library**, paired with an equivalent semantic table/list                                                                                                                                                                                       | Internal choice: ECharts ~368 kB gzip, Chart.js ~70 kB with no accessible canvas; spec requires an equivalent accessible view (FR-10/NFR-3)                   |
| D-07 | Hand-rolled markdown + RFC 4180 CSV exporters, isolated per format                                                                                                                                                                                                                                  | Spec's simple 3-column output; NFR-8 isolation; CSV escaping is easy to test                                                                                  |
| D-08 | Pairing follows canonical meeting order restricted to the selection; never re-sorted by date; export row count = `max(selected day-1, selected day-2)`, blank-padded. Filtered meetings are never removed: they start unselected and can be added back manually or by disabling the rule            | FR-12/FR-14 (see §6.8 conformance note); preserves notebook output when all meetings are selected while applying no proximity/heuristic re-pairing            |
| D-09 | 40/40 count is a warning (visible), never a block; cleanup filtering changes only the default selection — meetings stay visible and selectable                                                                                                                                                      | FR-5; documented deviation from the notebook's hard stop                                                                                                      |
| D-10 | Rule order: DEAN Prime → Friday → final meeting; Friday rule counts the post-DEAN-removal set, matching the notebook's resulting list                                                                                                                                                               | FR-6/7/8; the resulting candidate list is identical either way (only the reported Friday count differs, 8 vs 12)                                              |
| D-11 | Final meeting rule filters exactly one meeting from the default selection: the chronologically last; tie-break = last under the FR-9 key (date, day type, meeting number)                                                                                                                           | FR-8 exactly-one requirement; deterministic (NFR-6) for future files with multiple meetings on the last date; no tie exists in the fixture                    |
| D-12 | Internal bundle target: no chart dependency, CI budget < 50 kB gzip                                                                                                                                                                                                                                 | Non-binding performance goal (the proposal's bundle-size question stays open for the future npm milestone); NFR-2 favors fewer/larger-at-runtime dependencies |
| D-13 | npm web-component publish set aside by the user; the app ships as a static web page; `core/` + UI remain structured so a future packaging can reuse them                                                                                                                                            | User decision (static page delivery); avoids API-stability obligations before a future milestone is requested                                                 |
| D-14 | Export filenames `<source-base>_schedule.md` / `.csv`, UTF-8, `iso` dates by default; `long` and `short` are opt-in and shared by both formats                                                                                                                                                      | FR-16                                                                                                                                                         |
| D-15 | AT A GLANCE week column headers show the ISO week number plus the first day of that week as `DDMMM` (e.g. `W1 04JAN`)                                                                                                                                                                               | FR-3/FR-10; cross-year ISO week correctness covered by tests                                                                                                  |
| D-16 | Day 1 and Day 2 are additionally distinguished by color: Day 1 blue, Day 2 green (light/dark palettes), in addition to shape, glyph, and labels; color is never the only cue                                                                                                                        | FR-10/NFR-3 (WCAG 1.4.1); palette in `tokens.css` light/dark overrides                                                                                        |
| D-17 | The UI follows the user's system light/dark color scheme via `prefers-color-scheme`; no explicit theme toggle, so both modes share the same content                                                                                                                                                 | NFR-1 usability.                                                                                                                                              |

## 6. Functional design

### 6.1 Upload and parsing (FR-1, FR-2, FR-3)

- Only the first selected file is processed. The app displays the file name and a processing status. The upload panel note switches on upload: pre-upload it renders `Upload the buff card from AMS here. All information processed locally.` and the `.file-name` span shows `No file selected`; once a file is uploaded, the note is replaced by `Loaded: <filename>` and the `.file-name` span is hidden.
- Parser steps: split into lines; unfold RFC 5545 continuation lines; walk `BEGIN:VEVENT`…`END:VEVENT` blocks; for each event take `SUMMARY` (repeated values joined with `\n`, notebook parity) and `DTSTART` (first value when repeated); skip events with no summary or unreadable date.
- Summary cleaning: replace escaped `\;` with a single-space-surrounded dash `-`, collapsing whitespace adjacent to the separator so it is always displayed as a dash with exactly one space on each side (per FR-2 and the FR-4 acceptance example `1st Day of Class - No Labs SeminarA-1`). Whitespace elsewhere in the summary is preserved literally. The notebook's double-space artifact (`… Class -  No Labs …`) is not reproduced — resolved in favor of the specs' acceptance text (Appendix A).
- Class detection: only summaries whose cleaned form starts with `1-` (day-1) or `2-` (day-2) are class meetings; the meeting number is the first integer run after the prefix; the rest is the summary text. Everything else is skipped.
- Accepted dates: the three forms above; anything else is skipped and counted as a warning. Weekday names are full English names (Monday…Sunday); the calendar axis is Monday through Friday.

### 6.2 Count expectations (FR-5)

- After parsing, compare day-1 and day-2 counts to 40/40. Deviations (39 or any other value) show a visible warning with actual vs expected counts and an action hint (`check the upload`, `continue processing`). Processing continues.

### 6.3 Cleanup recommendations (FR-6, FR-7, FR-8)

The three recommendations are default-on and overridable, and **they never remove meetings from the list**. Each computes a `filtered` set of meeting ids that is excluded from the **default selection**; filtered meetings render unselected but remain fully visible and individually selectable, so the instructor can restore any of them manually at any time (or by disabling the rule).

Isolated modules, each with `enabled` (default true) and provenance (`filtered`, plus what it would filter when disabled):

1. **DEAN Prime:** filters meetings whose cleaned summary contains the literal `DEAN Prime`. Plain `DEAN` is not filtered. Count = filtered meetings.
2. **Friday class drop:** groups remaining meetings by ISO `(isoYear, week)`; in a week with more than four classes, filters Friday classes. Weeks with four or fewer classes are unchanged. Count = filtered Fridays.
3. **Final meeting:** filters exactly one meeting — the chronologically last meeting; tie-break = last under the FR-9 key (date, day type, meeting number). Shows which meeting is filtered.

Applied in order 1→2→3. Counts are displayed and let the instructor reconcile original → filtered → default-selection counts (FR-17). On the fixture the rules filter 4 + 8 + 1 = 13 of the 80 meetings, leaving a default selection of 67 (34 day-1 + 33 day-2). Toggling a rule recomputes the default selection and all views immediately. For meetings whose filtered status changes, the default wins: leaving the filtered set selects the meeting, entering it unselects it (even if it had been manually selected). Meetings whose filtered status does not change keep the instructor's current selection, so a manually selected filtered meeting stays selected across unrelated rule toggles.

### 6.4 Full meeting list (FR-9)

The full ordered meeting list is presented in the **WEEKLY CALENDAR** panel (the AT A GLANCE grid): every parsed meeting is rendered as its own selectable point, sorted by date, then day type, then meeting number; stable for equal keys. Columns in the accessible table twin (the **MEETING LIST** panel): date (`YYYY-MM-DD`), week (ISO week-year and number), weekday (full name), day type (`Day 1`/`Day 2` with a shape badge — never color alone), meeting number, summary. This canonical order still defines positional pairing. Same input → same ordered output (NFR-6). A separate candidate review panel was removed as redundant: selection happens at the WEEKLY CALENDAR points and in the MEETING LIST table; there is no second list to review.

### 6.5 Week calendar — WEEKLY CALENDAR (AT A GLANCE) (FR-10)

The **WEEKLY CALENDAR** panel (the AT A GLANCE view, panel heading `WEEKLY CALENDAR`) is the focal view of the app and the primary selection surface, rendered directly above its **MEETING LIST** twin. Weeks run on the horizontal axis (ascending), Monday–Friday on the vertical axis; week columns are headed by the ISO week number and the first day of the week (`W1 04JAN` … `W19 10MAY`); weeks with no meetings are still shown for continuity. **Every class meeting is rendered as its own selectable point** — day-1 and day-2 are distinguished by shape, in-cell glyph (`D1`/`D2`), day-type color (Day 1 blue, Day 2 green), and a legend (color never the only cue, WCAG 1.4.1). Each point carries its selection state in both visual and accessible form: **selected** points (default or manual) render with a solid accent 2px border and highlighted background (`is-selected`, plus the `✓` glyph), while **unselected** points render with **no border** (`is-unselected`, `border-style: none`) and a muted background. Cleanup-filtered points that are still unselected additionally carry `is-filtered`, but filtering never hides a point: cleanup-filtered meetings stay on the grid and can be selected again. Border presence is a non-color cue (solid accent border for selected, no border for unselected), and the state is also carried by background, the `✓` glyph, and `aria-pressed` — never by color alone; toggling a point updates the selection immediately. The legend reads `● Day 1` / `◆ Day 2` / `✓ Selected` / `○ Not selected`. Detail (week, date, weekday, day type, meeting number, summary) is available on hover, tap, and keyboard focus. An equivalent semantic table twin (including ISO week and ISO week-year columns, one row per meeting with a native checkbox) and a screen-reader-only list of full item descriptions are rendered in the MEETING LIST panel (panel heading `MEETING LIST`), which stays visible (no toggle) directly below the calendar; the grid itself is supplementary. Interactions live on the table rows/points with real hit targets; padded/empty cells are never tabbable.

### 6.6 Counts (FR-11, FR-17)

The status area shows, next to the filter controls and again near the schedule: the total meeting count (every parsed class meeting, e.g. 80 on the fixture), the filtered count (meetings excluded from the default selection by the currently enabled rules, e.g. 13 on the fixture), and the selected day-1/day-2 counts. The FILTERS panel renders three count cards: `<strong>selected / total</strong>` (e.g. `34 / 40`) with the label `Day 1 meetings` underneath (Day 1), `<strong>selected / total</strong>` with the label `Day 2 meetings` underneath (Day 2), and the filtered total with the label `Filtered by rules` (unchanged). Filtering changes only which meetings start selected — totals stay constant and selected = total − filtered on load; after manual changes the selected counts reflect the instructor's choices. All counts reconcile with the exported row count (FR-17).

### 6.7 Day-1 / Day-2 schedule (FR-12)

The schedule is the **projection of the current selection**, not a separate candidate listing: row _N_ pairs the _N_-th selected day-1 meeting with the _N_-th selected day-2 meeting, in canonical candidate order. The default selection is every meeting except those filtered by the active rules (67 of 80 on the fixture), so the schedule shows the first 30 projected rows (rows 31–34 trimmed); fewer than 30 meetings are blank-padded to 30. Exactly 30 rows are displayed (trim when more, pad when fewer). Paired dates are never assumed adjacent or ordered; the app never sorts or re-pairs selected meetings by date. Each row shows the row number, day-1 date, and day-2 date; the visible date cells and their hover-tooltip dates follow the date format selected in the Export box (`state.exportOptions.dateFormat` — `iso`/`long`/`short`, not always ISO); date cells carry hover tooltips with the linked meeting's calendar details (week, date, weekday, day type, meeting number, summary) instead of linking to another view. The table header reads `Day 1` / `Day 2` (no column cue needed inside rows).

### 6.8 Selection and validation (FR-13, FR-14)

- The instructor selects meeting dates directly on the WEEKLY CALENDAR points or in the MEETING LIST table (native checkboxes); the selection updates the schedule and export preview immediately. Cleanup-filtered meetings can be selected manually and override the recommendations; manual selections persist when rules are toggled.
- **Pairing semantics (locked, conformance note):** pairing is positional — the Nth selected day-1 meeting pairs with the Nth selected day-2 meeting. "Selection order" is defined as canonical candidate order (date, day type, meeting number) restricted to the selected set: selecting is a subset operation, not a reordering, so the Nth selection is the Nth candidate in list order. The app never re-sorts or re-pairs selected meetings by date, proximity, or any heuristic. This satisfies FR-12's positional pairing and FR-14/FR-16's "selection exactly", and preserves notebook output when all rows are selected. The v1 UI has no reorder affordance; if one is added later it must drive the pairing explicitly. A unit test pins arbitrary subsets to list-order pairing.
- Validation (VALIDATION panel) reports the selection counts in a header line `Day 1: X / 30 · Day 2: Y / 30 · N export rows`, then a four-item check list with ✅/❌ per check: **Day 1 count is 30**, **Day 2 count is 30**, **No ISO week has more than 4 selected classes**, **No selected meeting contains DEAN Prime** (each item carries an sr-only `Passed`/`Failed` label). When both day counts are exactly 30 the line `Selection matches the 30-meeting target for both days.` is shown; when either deviates, a warning states the actual counts, the target, and the resulting export row count instead. The four checks are advisory: deviations warn but export still proceeds (nothing blocks).
- **Export row count:** `n = max(selected day-1, selected day-2)`; rows blank-padded when one side has fewer. Example: 28 day-1 + 31 day-2 exports 31 rows, day-1 blank from row 29 onward.

### 6.9 Exports (FR-15, FR-16)

- Source of truth: the instructor's selection (defaults to all meetings except those filtered by the active rules; 67 on the fixture).
- Markdown table and CSV with exactly three columns: `Meeting`, `Day 1`, `Day 2`. No metadata columns.
- Row order and pairing follow the selection projection in §6.7 exactly; row numbers run 1..n; empty side padded with blank fields.
- Date formats (enumerated; the same option applies to both formats, the EXPORT panel radio group offers all three): `iso` = `YYYY-MM-DD` (default), e.g. `2027-01-06`; `long` = `<Weekday>, <Month> <D>, <YYYY>` (English, fixed name tables), e.g. `Monday, January 6, 2027`; `short` = `<Wdd> <DD><MMM>` (weekday first 3 letters, zero-padded day, month initials uppercased), e.g. `Wed 06JAN` for 2027-01-06. Long dates contain commas, so RFC 4180 escaping is load-bearing; `iso` and `short` contain no commas. All three formats are covered by tests.
- Markdown: `| Meeting | Day 1 | Day 2 |`, separator `| --- | --- | --- |`, one row per meeting; LF endings; UTF-8. CSV: header row plus CRLF row terminators and standard RFC 4180 quoting for comma, quote, and newline characters; UTF-8.
- Deterministic byte-for-byte output for a given selection, rule state, and format; export module isolated per format so new formats touch only that directory (NFR-8).
- Downloads named `<source-base>_schedule.md` / `.csv` (e.g. `2027-2_Buff_Card.ics` → `2027-2_Buff_Card_schedule.md`), unsafe characters sanitized.
- Copy actions: `Copy Markdown` and `Copy CSV` place the same content the downloads would produce for the current selection and date format; they call the same export functions, and feedback confirms which format was copied. When `navigator.clipboard?.writeText` is unavailable (e.g. plain HTTP), the copy buttons render disabled with the hint `Clipboard write is unavailable on this origin (e.g. plain HTTP). Use Download instead.`; on failure the feedback line shows `Copy failed. Use the download buttons instead.` (and `Clipboard is unavailable on this origin. Use the download buttons instead.` when the handler is reached with the clipboard unavailable), both rendered with an error style.
- Share hint: the export panel renders a `.share-hint` note reading exactly `Share: your schedule lives in the URL — copy the link from the address bar and send it to anyone. Anyone with the link sees the same schedule.` There is intentionally no app-level copy-link button (§4.6); the link is copied manually from the address bar.

### 6.10 Feedback, strings, edge cases, and performance (FR-17, NFR-1)

- Inline status after each step: the Processing status inside the upload panel shows the shipped `${n} class days · First day … · Last day …` summary; FILTERS shows per-rule filtered/would-filter counts (with the exact filtered meetings listed for the final-meeting rule) and the 40/40 count-deviation warnings; the WEEKLY CALENDAR shows the meeting/selected count line; validation shows the day-count/export-row line and the four ✅/❌ checks; copy feedback confirms the copied format. All counts are selectors over the store, so they always reconcile with the exported file.
- **Frozen user strings (v1, shipment-verified):** status line `${n} class days · First day: <date> · Last day: <date>` (e.g. `80 class days · First day: 2026-08-17 · Last day: 2026-12-14`; pre-upload `Select a Buff Card to begin.`); empty/no-class state `no class days found. Check the upload.`; invalid share link warning `The shared schedule link is invalid or unsupported.`; count warnings `Day 1: 39 (expected 40). Processing continues.`; WEEKLY CALENDAR count line `80 meetings · 34 Day 1 · 33 Day 2` (total, then selected day-type counts); validation line `Day 1: 34 / 30 · Day 2: 33 / 30 · 34 export rows`, deviation warning `Selection: Day 1 34 and Day 2 33 (target 30 each). Export will contain 34 rows.`, day-count success `Selection matches the 30-meeting target for both days.` (shown when both counts are exactly 30); four validation checks `Day 1 count is 30`, `Day 2 count is 30`, `No ISO week has more than 4 selected classes`, `No selected meeting contains DEAN Prime` (each rendered with a ✅/❌ icon and an sr-only `Passed`/`Failed` label); rule toggles (`Drop DEAN Prime sessions`, `Drop Friday classes in full weeks`, `Drop final meeting`); copy feedback strings (`Copied to clipboard: markdown.`, `Copied to clipboard: csv.`, `Copy failed. Use the download buttons instead.`, `Clipboard is unavailable on this origin. Use the download buttons instead.`); clipboard-unavailable hint `Clipboard write is unavailable on this origin (e.g. plain HTTP). Use Download instead.` (shown in the export panel when `navigator.clipboard?.writeText` is unavailable); privacy statement `Privacy Statement: All processing takes place locally within your browser. There is no data transmission or server-side processing or tracking or advertisements in any form. Enjoy!` (rendered in the footer, always visible); the footer also carries a `Source on GitHub` link (href `https://github.com/aadityabhatia/buff-card-analyzer`, target `_blank`, rel `noopener noreferrer`). Tests and UI agree on these canonical strings; there is no "drop it here" requirement or string.
- **Edge cases (locked):**
  - Empty or unparseable file / no class meetings: show a clear error state ("no class meetings found", plus the action hint to check the upload); export controls stay disabled until at least one meeting exists.
  - Nothing selected after filtering (pathological input): views render zero selected counts and empty schedule rows while all meetings stay listed; export controls disabled with guidance to re-enable rules or select meetings; no export file is produced (no header-only output).
  - Fewer than 30 selected meetings: the schedule blank-pads rows; export uses the actual selection size.
  - Malformed events never throw: skipped and counted by reason (NFR-6/NFR-9), covered by tests in §8.
- Performance: fixture processing (parse + filter + render) is perceptible as immediate — target comfortably under a few hundred milliseconds on a typical device, asserted by the Playwright smoke with a generous timeout.

### 6.11 Fixture expectations (verification baseline)

Verified by the independent audit script committed at `python/audit_buff.py`, which re-implements the `buff.py` logic and resolves the fixture relative to the repo root as `Path(__file__).resolve().parent.parent / "fixtures" / "example-buff-card.ics"`; run with `python3 python/audit_buff.py`. The reference calendar is read from `fixtures/` (that directory holds both the reference calendar `fixtures/example-buff-card.ics` and the malformed parser corpus `fixtures/malformed/`). Notebook stdout reproduced exactly: `Original meetings: 80 / DEAN Prime events removed: 4 / Friday classes removed: 8 / Last day of classes removed: 1`.

- 115 VEVENTs total; 80 class meetings (40 day-1 + 40 day-2, numbers 1–40); 35 non-class events; one class meeting per date; zero folded lines; all dates `YYYYMMDDTHHMMSS`; calendar years: 2026; ISO weeks 34–51. First class date: 2026-08-17; last class date: 2026-12-14.
- DEAN Prime removals (4): `2-15` (2026-09-25 Friday), `2-20` (2026-10-09 Friday), `2-27` (2026-10-30 Friday), `2-34` (2026-11-20 Friday) — all day-2 Fridays.
- Friday drops (post-DEAN set, 8 ISO weeks each with 5 classes): `2-3` (2026-08-21), `1-5` (2026-08-28), `2-8` (2026-09-04), `1-12` (2026-09-18), `1-17` (2026-10-02), `1-24` (2026-10-23), `1-29` (2026-11-06), `1-40` (2026-12-11). Total 8 (the original-set reading would report 12; the final list is identical).
- Final-meeting removal: `2-40` (`40 Lsn Classes only\; Otherwise Reading Day`), 2026-12-14 (Monday) — excluded from the default selection, still visible and selectable.
- All 80 meetings remain listed; **13 are filtered** by the three recommendations (4 DEAN Prime + 8 Friday + 1 final). The default selection is 34 day-1 + 33 day-2 = **67**, sorted by date/day type/meeting number; the 30-row schedule trims rows 31–34; the default export has 34 rows.
- Cleaned summary under the locked normalization: `2-1` → `No Labs SeminarA-1` (raw `2-1  No Labs SeminarA-1`); `1-25` → `CMDT` (raw `1-25 CMDT`).
- Sample schedule rows: row 1 = Day 1 `2026-08-17`, Day 2 `2026-08-18`; row 30 = Day 1 `2026-11-25`, Day 2 `2026-12-01`.

## 7. Accessibility plan (NFR-3)

- Semantic markup: real tables and lists for the meeting list, counts, calendar twin, and 30-row schedule; status messages via `role="status"`/`aria-live`.
- Selection controls are keyboard-operable with visible focus (`:focus-visible` not removed): native checkboxes on the MEETING LIST table twin and `aria-pressed` selectable points on the WEEKLY CALENDAR (AT A GLANCE); the table twin carries the same per-meeting selection state and is available from the MEETING LIST summary. Calendar point state also uses a non-color border cue (solid/accented for selected, none for unselected) so the visual state never depends on color alone.
- The calendar view is never the sole representation: semantic table twin plus screen-reader-only list; week and ISO year are first-class columns; detail is reachable by hover, tap, and keyboard focus.
- Day types and statuses are distinguished by shape/pattern/labels and a legend with words, never by color alone (WCAG 1.4.1); every visual point/row also carries its text label/number, so meaning does not depend on the encoding at all.
- Padded/empty cells are excluded from the accessibility tree and tab order; each meaningful cell has an accessible name.
- The UI follows the user's system light/dark color scheme (`prefers-color-scheme`); the dark palette keeps AA contrast for text and 3:1 for non-text, and both palettes stay color-blind friendly via shape/glyph/label cues.
- Contrast targets WCAG 2.1 AA (4.5:1 text, 3:1 non-text). Mobile: stacked layout and horizontal scroll keep the 30-row table readable; min 320 px content width (NFR-5).

## 8. Testing strategy

- **Unit (Vitest 5 + happy-dom):** parser (all three date forms, folding, escaped separator normalization, repeated SUMMARY/DTSTART fields, malformed/missing fields, empty/whitespace summaries, non-class events), summary classification (single-space `-` output), each cleanup rule (≤4-class weeks unchanged, all overrides; filtered ids exclude from the default selection without hiding meetings), WEEKLY CALENDAR rendering (all meetings shown regardless of filters; filtered meetings start unselected; toggling a point updates the selection), default-selection transitions when rules are enabled/disabled (manual selections survive), manual override of a filtered meeting, the removed candidate review panel is not rendered, full FR-9 final-date tie-break (last meeting under date/day type/number), selection/ordering conformance (arbitrary subsets pair in list order; never re-sorted by date; selection state survives rule toggles and re-renders), validation warnings, export row count (`max` rule + padding), markdown and CSV content with golden fixture exports, long-format CSV escaping (commas in dates), filename derivation, determinism (repeated serializations identical), copy/download parity (copied content byte-identical to the downloaded files for the same selection and date format), share payload round-trip/determinism/legacy `#share=` decoding/invalid-payload rejection, and the malformed corpus suite `src/tests/malformed-corpus.test.ts` (folded lines, repeated fields, missing fields, bad dates, empty summaries, non-class events — no throws, counted skip reasons).
- **Integration:** full pipeline on the fixture asserting the exact §6.11 numbers (80 listed, 13 filtered, 67 default selected) and ordered meeting list; fixture export golden output for markdown and CSV from the default state and from a modified selection; copy/download parity; count-warning path with a synthetic 39-meeting file; URL-hash upload sync and restore-without-upload in a fresh shell; invalid-hash warning path; edge cases: empty file, no-class file, nothing selected, `n=0` (export disabled, header-only outputs not produced).
- **E2E (Playwright):** one Chromium smoke suite with two tests. Test 1: upload (Choose) → assert status/rules/validation → toggle the Friday rule → unselect all → select WEEKLY CALENDAR points → assert export rows → reload the `#d`/`#r` share fragment and assert the selection restores without re-uploading (legacy `#share=` links still decode) → copy the URL to the OS clipboard (`window.location.href`) and open the pasted URL → assert restoration → download CSV and assert its contents → copy Markdown/CSV and assert clipboard contents plus copy feedback. Test 2: drag-and-drop upload onto the `.upload-panel .drop-target` and assert the resulting status. URL-hash restore-without-upload is covered both here and in the unit/integration suite (above).
- **E2E environment note (gap):** the `playwright.config.ts` project is Chromium only; the latest Chromium run reports a clean result (`.last-run.json`: `"status": "passed"`, no failed tests) with `@playwright/test` 1.66.1 (`npx playwright install chromium` succeeded). WebKit/Safari remains unverified: the Playwright browser system dependencies (`npx playwright install-deps`) could not be completed for WebKit in this environment, so the WebKit/Safari run cannot be executed here — it remains an open gap for future improvement, with no immediate plans to address it (see also §4.4), not a test failure. Firefox and WebKit are not exercised in the current config; treat cross-browser parity beyond Chromium as unverified.
- **Type check:** `vp check` (tsrs) runs in CI. The audit script is committed under `python/` to keep the §6.11 baseline reproducible; the malformed-input corpus lives under repo-root `fixtures/malformed/`.

## 9. Risks and mitigations

| Risk                                                                         | Mitigation                                                                                                                                                               |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cleanup-rule misinterpretation changes the instructor's schedule             | Rules isolated and overridable; unit tests pin fixture numbers; notebook is the parity reference for default outcomes                                                    |
| Pairing/selection semantics diverge from FR-12/FR-14                         | Locked conformance note in §6.8; canonical-order pairing; explicit test for arbitrary subsets; §10.1 records only whether an explicit reorder affordance is wanted later |
| AMS export format cannot be verified from public sources (AMS is login-only) | Format recorded as an assumption; verify with an authorized sample before finalizing; CSV/MD chosen for easy entry; `.ics` export deferred                               |
| Timezone/civil-date bugs (`Date` local-time shifting; ISO week edge cases)   | Civil-date strings + hand-rolled ISO week/year civil-date math + fixed name tables (no date-library dependency, §4.4); tests at year boundaries and negative offsets     |
| Parser drift from Outlook exports (folding, new fields, repeats)             | Unfold support, combined repeated fields, focused unit tests, malformed corpus, documented limitations                                                                   |
| Whitespace normalization vs notebook parity                                  | FR-4/FR-2 acceptance wins: separator normalized to a dash surrounded by single spaces; double-space artifact documented as a deliberate deviation                        |
| Accessibility gaps in the custom calendar                                    | Visual grid is never the sole representation; semantic table twin with week columns; keyboard/tap/focus detail; WCAG checklist review                                    |
| Bundle growth                                                                | No chart dependency; CI size budget; future npm split into core/no-chart plus optional extras                                                                            |
| Scope creep                                                                  | Explicit out-of-scope list; new formats/routes go through a design decision first                                                                                        |

## 10. Open questions

1. Selection-order semantics: "candidate order restricted to the selection" is locked as the v1 meaning; confirm with users whether an explicit instructor reordering affordance is desired later.
2. AMS export: what does a real AMS-importable file look like (headers, format naming)? Blocked until an authorized sample is available.
3. Visual fidelity vs. the notebook: the calendar is a custom grid, not the ECharts view. Accepted if it carries the same information (decided: yes; styling is unconstrained).
4. npm web-component publishing: resolved — packaging is set aside by the user (D-13); the app ships as a static web page. If a future milestone revisits packaging: plain custom elements (Shadow DOM opt-in, CSS custom properties), library build (tsup/esbuild) with `.d.ts` per entry, `custom-elements.json` via the CEM analyzer after build, `publint`/`attw` gates, trusted publishing/OIDC, SemVer discipline, named maintenance owner.

## 11. Implementation guidance

- Lifecycle (canonical list in `AGENTS.md`): `npm ci` → `npm run dev` (vp dev) → `npm run build` (vp build, production build) → `npm run check:budget` (vp build + `scripts/check-bundle.mjs`) → `npm run preview` (vp preview) → `npm run test` (vp test, Vitest 5/happy-dom) → `npm run test:e2e` (Playwright Chromium) → `npm run typecheck` (vp check --no-fmt --no-lint) → `npm run lint` (vp lint) → `npm run format` (vp fmt).
- Milestone order: project scaffold + views shell → parser + counts + warnings → cleanup rules with overrides → calendar + table + schedule views → selection + validation + export preview → markdown/CSV exporters → accessibility pass → Playwright smoke → bundle-budget check.
- Iteration rule: parser output for the fixture must stay byte-for-byte identical to §6.11 as the only default-path reference.

## Appendix A — Documented deviations from the notebook

- 40/40 count: notebook stops (`mo.stop`); the app warns only (FR-5).
- Final-meeting rule: notebook removes all rows on the max date; the app excludes exactly one meeting from the default selection and it stays visible/selectable (FR-8).
- Selection surface (deliberate change from the original workflow): cleanup recommendations no longer remove meetings from the list; they only set the default selection, and filtered meetings remain visible and selectable on the WEEKLY CALENDAR (AT A GLANCE). The separate candidate review panel/list selection was replaced by WEEKLY CALENDAR selectable points plus the MEETING LIST table twin.
- Pairing: notebook pairs by date order; the app pairs by canonical meeting order restricted to the selection (never re-sorted) — identical output when all rows are selected.
- Whitespace: the notebook's `replace("\\;", " - ")` leaves double spaces (e.g. `… Class -  No Labs …`); the app normalizes the separator to a dash surrounded by single spaces (FR-2/FR-4 acceptance).
- ISO week grouping: the notebook keys weeks by week number alone; the app keys by `(isoYear, week)` so week numbers cannot collide across year boundaries (identical for the single-year fixture).
- RFC 5545 line folding: the notebook does not unfold continuation lines; the app unfolds them (tested with a folded fixture).
- Stale proposal risk: proposal §9's claim that the fixture was unreadable is obsolete — the calendar (now at `fixtures/example-buff-card.ics`) is readable and its content is fully verified here.

## Appendix B — Acceptance traceability (FR-1..FR-17, NFR-1..NFR-9)

| ID    | Acceptance criterion                                                                                                                                 | Design §                                      |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| FR-1  | File selected, name shown, processing starts; first file only; browser-only                                                                          | §4.1, §4.5, §6.1                              |
| FR-2  | Exactly 80 class meetings extracted (40/40); unusable/escaped handling; repeats combined                                                             | §6.1, §6.11                                   |
| FR-3  | Accepted start forms; bad dates skipped; ISO weeks; full English weekday names; Mon–Fri axis                                                         | §6.1, §4.3                                    |
| FR-4  | `1-`/`2-` classification, first integer run as number, remainder as summary, `-` separator                                                           | §6.1                                          |
| FR-5  | 39 or other deviation warns but processing continues                                                                                                 | §6.2                                          |
| FR-6  | DEAN Prime excluded from the default selection by default (still visible), plain DEAN kept, count shown, overridable                                 | §6.3                                          |
| FR-7  | Week with >4 classes excludes Friday classes from the default selection; ≤4 unchanged; count shown, overridable                                      | §6.3                                          |
| FR-8  | Exactly one last meeting excluded from the default selection; identity shown; tie-break date/day-type/number                                         | §6.3                                          |
| FR-9  | Deterministic ordered meeting list at AT A GLANCE, sorted date/day type/meeting number, all columns; no separate review panel                        | §6.4, §6.5                                    |
| FR-10 | Calendar reads week/day/day type; every meeting selectable; detail; equivalent accessible table                                                      | §6.5, §7                                      |
| FR-11 | Day-type counts shown                                                                                                                                | §6.6                                          |
| FR-12 | Positional pairing in canonical meeting order restricted to the selection; no date re-sorting; 30 rows trimmed/padded                                | §6.7, §6.8                                    |
| FR-13 | Selection on AT A GLANCE points and in the accessible meeting-details table; changes apply immediately; filtered meetings restorable manually        | §6.5, §6.8                                    |
| FR-14 | 30/30 target warns on deviation, never blocks; export rows `n = max(day1, day2)` blank-padded                                                        | §6.8                                          |
| FR-15 | Exports reflect selection; open correctly                                                                                                            | §6.9                                          |
| FR-16 | Headers `Meeting, Day 1, Day 2`; ISO default; shared configurable format; deterministic; source-based filenames; download and copy content identical | §6.9                                          |
| FR-17 | Feedback reconciles counts with selection and export                                                                                                 | §6.10                                         |
| NFR-1 | Clear status/warning/error; immediate processing; next steps; frozen strings                                                                         | §6.2, §6.10                                   |
| NFR-2 | Client-side only; never uploaded; offline after load                                                                                                 | §4.1, §4.4                                    |
| NFR-3 | Semantic tables; keyboard-operable controls; no color-only cues; calendar twin; WCAG 2.1 AA                                                          | §7, §4.5                                      |
| NFR-4 | Chrome, Firefox, Safari, Edge current — cross-browser parity unverified beyond Chromium; WebKit/Safari gap documented                                | §8 (Chromium smoke passing; Safari gap), §4.4 |
| NFR-5 | Desktop/tablet usable; long lists scroll; readable narrow                                                                                            | §4.1, §6.7, §7                                |
| NFR-6 | Deterministic, stable sorting; malformed input handled predictably                                                                                   | §6.1, §6.8, §8                                |
| NFR-7 | Deterministic exports; RFC 4180 escaping; unit tests vs fixture                                                                                      | §6.9, §8                                      |
| NFR-8 | Rules isolated/overridable; traceable to notebook; formats isolated                                                                                  | §4.2, §5, §6.3, §6.9                          |
| NFR-9 | Parser tests cover fixture and malformed inputs                                                                                                      | §6.1, §8                                      |
