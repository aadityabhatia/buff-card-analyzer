# Specification: Static TypeScript Buff Card Web App

This specification defines the requirements for the browser application that replaces the marimo notebook `buff.py`. The primary user is a course director or instructor deciding the class meeting days for a course and producing the final schedule for entry into AMS. Implementation choices such as framework, chart library, and project structure are left open unless a requirement depends on them.

The reference fixture `fixtures/example-buff-card.ics` is readable and used as the basis for the parsing and export requirements below. It contains 40 day-1 meetings (`1-1` through `1-40`) and 40 day-2 meetings (`2-1` through `2-40`), plus non-class events that are skipped because they carry no day prefix. Each date carries at most one class meeting. Dates are written as `YYYYMMDDTHHMMSS` with no timezone.

## Functional requirements

### Upload and parse

FR-1 File upload

- The user can select a Buff Card `.ics` file from their device.
- Only the first selected file is processed, matching the notebook behavior.
- The file is read in the browser; it is never sent to a server.
- Acceptance: after selection the file name is shown and processing starts.

FR-2 Meeting extraction

- The app extracts calendar events from the file.
- Events without a usable summary or start date are skipped.
- Repeated values for the same field are combined into one value.
- The escaped separator `\;` in a summary is displayed as " - ".
- The parser is intentionally simple and tuned to the Outlook-derived Buff Card export; it is not a general-purpose `.ics` library.
- Acceptance: the reference fixture yields exactly 80 class meetings (40 of each day type), verified by unit tests.

FR-3 Date handling

- Start dates are accepted in the forms `YYYYMMDDTHHMMSSZ`, `YYYYMMDDTHHMMSS`, and `YYYYMMDD`, matching the notebook's parser and the reference fixture.
- Events whose date cannot be read are skipped.
- Week numbers follow ISO-8601 week rules, as Python's `isocalendar()` does in the notebook.
- Weekday names are the English full names (Monday through Sunday), and calendar displays use Monday through Friday.
- Acceptance: fixture dates display as the correct calendar day and weekday, and week grouping matches the notebook.

### Validation and classification

FR-4 Meeting classification

- A summary beginning with `1-` is a day-1 meeting; a summary beginning with `2-` is a day-2 meeting.
- Any other summary is skipped.
- The meeting number is the first integer run after the day prefix; the remaining text is the summary text.
- Acceptance: a meeting like `1-25 CMDT` is shown as day type 1, meeting 25, summary CMDT; `2-1  No Labs SeminarA-1` is shown as day type 2, meeting 1, summary `No Labs SeminarA-1`.

FR-5 Meeting count expectations

- The app expects exactly 40 day-1 meetings and 40 day-2 meetings.
- A count of 39 or any other deviation is not a hard block: the app continues processing and shows a clear warning that the count differs from the expected 40.
- Acceptance: a file with 39 meetings of one type still produces the schedule and a visible count warning.

### Filtering recommendations

FR-6 Remove DEAN Prime sessions (recommendation)

- By default, any meeting whose summary contains the literal text `DEAN Prime` is excluded from the default selection (the meeting stays visible but is unselected).
- Filtered meetings remain visible in AT A GLANCE and in the accessible meeting-details table; they start unselected and can be selected manually, overriding the recommendation.
- Summaries that contain only `DEAN` (without `Prime`) are not matched; they stay visible and remain selected by default; this matches the notebook filter.
- The user can override the recommendation and keep those meetings selected.
- The user is shown how many meetings the recommendation removed from the default selection.
- Acceptance: the reference fixture leaves exactly the four `DEAN Prime` meetings (2-15, 2-20, 2-27, 2-34) unselected by default, and no plain `DEAN` meeting is unselected by default.

FR-7 Friday drop rule (recommendation)

- By default, meetings are grouped by ISO calendar week across both day types combined.
- In a week with more than four classes, the recommendation excludes those Friday meetings from the default selection (they remain visible and can be selected again).
- Filtered Friday meetings remain visible in AT A GLANCE and start unselected; the instructor can select them manually to override the recommendation and restore them.
- The user is shown how many Friday meetings the recommendation removed from the default selection.
- Acceptance: a week with five classes loses its Friday meeting from the default selection; a week with four or fewer classes is unchanged; the user can restore a dropped Friday meeting by selecting it.

FR-8 Remove the final meeting (recommendation)

- By default, exactly one meeting is excluded from the default selection: the very last meeting in chronological order. There are no assumptions about which weekday it falls on.
- The reference fixture has at most one class meeting per date, so no tie-break is required; if a future file has two class meetings on the final date, the last one in date-then-day-type order is filtered out of the default selection.
- The filtered meeting remains visible in AT A GLANCE and starts unselected; the instructor can select it manually to override the recommendation and keep it.
- The user is shown which meeting was removed from the default selection.
- Acceptance: exactly one meeting is excluded from the default selection, and it is the chronologically last class meeting shown in AT A GLANCE.

FR-9 Final candidate meeting list

- The full class-meeting list is displayed in the AT A GLANCE view, sorted by date, then day type, then meeting number; nothing is removed by filters.
- Each meeting is individually selectable; filters show affected meetings unselected.
- Acceptance: all parsed meetings are visible, the same input file produces the same ordered list, and selection is reflected immediately.

### Views

FR-10 Weekly calendar view

- Weeks run along the horizontal axis and weekdays (Monday through Friday) along the vertical axis.
- Each candidate meeting is shown as a point; day-1 and day-2 meetings are visually distinguished.
- A tooltip or equivalent detail view shows week, date, weekday, day type, meeting number, and summary.
- Acceptance: the instructor can read which day, week, and day type each candidate meeting belongs to.

FR-11 Day-type counts

- The app shows total, filtered, and selected day-1 and day-2 meeting counts.

FR-12 Day-1 / Day-2 schedule

- Candidates are paired into rows by position: the first day-1 meeting with the first day-2 meeting, the second with the second, and so on. Positional pairing is intended.
- The instructor decides when either day meets, so the app must not assume that a paired day-1 and day-2 date are close to each other or that the day-1 date comes before the day-2 date. Pairing is not inferred from date order or date adjacency, and the app must not sort or re-pair selected meetings by date.
- Exactly 30 rows are displayed by default: rows are padded with empty cells when there are fewer than 30 meetings, and trimmed when there are more.
- Each row shows the row number, the day-1 date, and the day-2 date.
- Acceptance: row N shows the Nth day-1 date and the Nth day-2 date in the instructor's selected order, regardless of how far apart those dates are.

### Selection and validation

FR-13 Select the meeting dates

- The instructor selects the dates the class will meet. The class meets on 30 paired rows: 30 day-1 meetings and 30 day-2 meetings.
- Selection happens on the AT A GLANCE view: clicking a meeting icon selects or unselects that meeting, and the accessible meeting-details table provides the same controls.
- Every meeting in the full set is selectable, including meetings currently filtered out of the default selection.
- Filtered dates remain selectable: the instructor can manually select any date, including ones currently unselected by a recommendation.
- Selection changes update the validation counts and warnings and the export preview immediately.
- Acceptance: changing a selection on AT A GLANCE updates the validated row count and the export preview immediately.

FR-14 Validate the final selection

- After selecting dates, the app validates the final set against the instructor's target of 30 day-1 and 30 day-2 meetings. The VALIDATION panel reports four ✅/❌ checks: Day 1 count is 30, Day 2 count is 30, no ISO week has more than 4 selected classes, and no selected meeting contains DEAN Prime.
- If the selection deviates from the target, the app shows a warning and still allows export.
- Export contains `n` meeting rows, where `n` is the greater of the selected day-1 count and the selected day-2 count; rows are padded with empty cells when one side has fewer meetings.
- Acceptance: a selection of, for example, 28 day-1 and 31 day-2 meetings exports 31 rows with the day-1 column blank from row 29 onward, and the warning explains the deviation.

### Exports

FR-15 Export formats

- The app exports the instructor's selected final schedule as a markdown table and as a CSV file.
- Exports reflect the instructor's selection, not merely the filtered or default meeting list.
- Acceptance: downloaded files contain the selected schedule and open correctly in a spreadsheet or text editor.

FR-16 Export content and controls

- Exports use exactly three columns with the header labels `Meeting`, `Day 1`, and `Day 2`. No extra metadata columns are included.
- The date format defaults to ISO `YYYY-MM-DD` (for example `2027-01-06`) in both export formats.
- The user can configure the date format, which changes both export formats together; ISO remains the default. The options are ISO `YYYY-MM-DD`, long English (for example `Wednesday, January 6, 2027`), and short `Mon 04JAN` style (for example `Wed 06JAN`, three-letter weekday plus a two-digit day plus a three-letter uppercase month).
- Pairing and row order in the export follow the instructor's selection exactly; no date-proximity or date-order assumptions are applied.
- The first column is the meeting row number starting at 1 and running to `n`.
- The markdown export is a standard markdown table with a header separator row; the CSV export uses a header row and standard CSV escaping for the configured date strings.
- Downloads are UTF-8 text files named from the source file base name plus a descriptive suffix and matching extension, for example `2027-2_Buff_Card_schedule.md` and `2027-2_Buff_Card_schedule.csv`.
- The app also provides Copy Markdown and Copy CSV actions that copy the same deterministic content as the corresponding downloads, using the same configured date format.
- Acceptance: the exported or copied markdown and CSV have the same meeting rows, the same header labels, the same configured date format, and no metadata columns.

### Feedback

FR-17 Filtering and selection feedback

- After each step the instructor can see the total meeting count, the number filtered by each recommendation, the number restored by the instructor, the total and selected day-1 and day-2 counts, the number of meetings excluded by the enabled rules, and the resulting export row count. Counts reconcile total, filtered, selected, and exported rows.
- Acceptance: the displayed counts reconcile with the exported schedule: total meetings equal the meetings shown in AT A GLANCE, and export rows equal the greater of the two selected counts.

## Non-functional requirements

NFR-1 Usability

- Standard browser controls; clear inline status, warning, and error messages.
- Typical file processing completes quickly enough that the instructor perceives it as immediate.
- Every warning or error state tells the user what happened and what to do next.
- The app follows the user's system light/dark color scheme (no manual theme setting required).

NFR-2 Privacy and offline use

- All processing happens in the browser. The `.ics` file is never uploaded to a remote service.
- The app is usable from a local static copy without network access after it has loaded.
- URL-hash sharing (feature): the share payload lives in the URL fragment as `#<marker><token>` (marker `d` for deflate-raw compression, `r` for raw; legacy `#share=` links still decode), which browsers never send to the server; opening a shared link restores the calendar client-side with no upload. The hash does appear in browser history/bookmarks, so shared links expose the schedule data to whoever opens them.

NFR-3 Accessibility

- Use semantic table markup and keyboard-operable controls, including selection controls.
- Do not rely on color alone to distinguish day types; include labels, patterns, or a legend.
- The calendar view is either accessible or paired with an equivalent accessible list/table view.
- Target WCAG 2.1 AA contrast and visible focus behavior.

NFR-4 Browser support

- Works in current versions of mainstream browsers: Chrome, Firefox, Safari, and Edge.

NFR-5 Responsiveness

- Usable on desktop and tablet; long result lists scroll without breaking the layout.
- The 30-row schedule remains readable when the viewport is narrow.

NFR-6 Determinism and data integrity

- The same input file and the same selection always produce the same output.
- Sorting is stable and explicit; no result depends on file read order or randomized iteration.
- Duplicate or malformed events are handled predictably rather than crashing the app.

NFR-7 Export fidelity

- Exported markdown and CSV content is deterministic for a given selection and date format.
- CSV output uses standard, parseable structure and escapes fields containing commas, quotes, or line breaks correctly (the configured dates themselves are simple, but the format must remain CSV-safe).
- Export behavior is covered by unit tests against the reference fixture.

NFR-8 Maintainability

- Each cleanup rule is isolated so its default behavior and override can be changed in one place.
- Behavior is traceable to the notebook so changes can be reviewed against it.
- Export formats are isolated per format so a new format can be added without touching selection or parsing code.

NFR-9 Parser robustness

- Parser unit tests cover the reference fixture and common malformed inputs (missing fields, unexpected date formats, empty summaries, non-class events) so format drift is caught before it affects users.

## Constraints

- Candidate results must stay consistent with the notebook for the standard Buff Card workflow. Any deliberate improvement must be documented and agreed on.
- Cleanup rules (DEAN Prime, Friday drop, final meeting) are institutional recommendations and must be overridable by the instructor.
- The 40/40 meeting count is an expectation, not a hard validation block; deviations are warnings.
- Input files come from the institution's scheduling export, typically Outlook-derived and not expected to change much. The parser stays simple and relies on unit tests to catch drift.
- The reference fixture `fixtures/example-buff-card.ics` is the baseline for parser and export tests.
- Date pairing is not rigid: the instructor decides when either day meets, and the app must not assume any proximity or ordering between a paired day-1 and day-2 date.
- Exports are limited to markdown and CSV with three columns (meeting number, day-1 date, day-2 date); no metadata columns. The date format is user-configurable and defaults to ISO `YYYY-MM-DD`.
- The app is a static web application with no server-side processing.
- Exports are for manual AMS entry; the app does not integrate with AMS.
- Buffer card files may contain personal scheduling information, reinforcing the client-side-only constraint.

## Open questions

1. If the app is later packaged as a web component for npm: what is the acceptable bundle size, should the chart be a separate build or lazy-loaded, who owns publishing and maintenance, and what browsers must be supported?
2. Are there styling or specific accessibility targets beyond WCAG 2.1 AA?

## Risks

- Rule ambiguity: a wrong reading of the Friday-drop or final-meeting rules changes the instructor's final schedule; overrides reduce but do not remove this risk.
- Selection semantics: the 30-row target and the export row-count rule (`max` of the two sides) must be implemented exactly as described or instructors will mistrust the validation.
- Parser drift: exports may differ from the reference fixture; unit tests are the primary guard.
- Export mismatch: the three-column format and date formats must match what AMS accepts; a sample expected export should be checked before finalizing.
- Fidelity versus UX: the notebook's interactive table and chart may not map one-to-one onto web UI; agree on acceptable fidelity before building.
- Scope creep: accounts, AMS integration, scheduling writes, and extra export formats are out of scope unless explicitly added.
- Data exposure: although the design is client-side only, confirm no accidental upload path is introduced.
- Web component publishing: adds API stability, versioning, and maintenance obligations if the npm idea is pursued.
