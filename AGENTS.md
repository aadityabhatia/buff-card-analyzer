# Buff Card Scheduler (Static TypeScript Web App)

## Context

- Static browser-only webapp.
- Authority order: `artifacts/specs.md` (requirements) > `artifacts/proposal.md` (scope/decisions) > `artifacts/design.md` (architecture and locked decisions).
- `.ics` files are read with the File API only; nothing is ever uploaded or persisted remotely.
- Only the first selected file is processed.
- Fixture: `fixtures/example-buff-card.ics` = 115 VEVENTs, 80 class meetings (40 day-1, 40 day-2, numbers 1-40), 35 non-class; one class meeting per date; dates `YYYYMMDDTHHMMSS`.
- Malformed parser corpus: `fixtures/malformed/*.ics` (folded lines, repeated fields, missing fields, bad dates, empty summaries, non-class events), imported as `?raw` by `src/tests/malformed-corpus.test.ts`.
- Golden baseline audit: `python/audit_buff.py` re-implements `buff.py` and resolves `fixtures/example-buff-card.ics`. It reproduces the notebook stdout: 80 original / 4 DEAN Prime / 8 Friday / 1 final.

## Commands

```bash
npm ci                 # install pinned deps
npm run dev            # vp dev (Vite 8 dev server)
npm run build          # vp build (production build)
npm run check:budget   # vp build + scripts/check-bundle.mjs (gzip budget check, < 50 kB, no chart dependency)
npm run preview        # vp preview (serve the build locally)
npm test               # vp test (Vitest 5 unit/integration tests, happy-dom)
npm run test:e2e       # Playwright Chromium smoke (upload -> filter -> select on WEEKLY CALENDAR -> download/copy)
npm run typecheck      # vp check --no-fmt --no-lint (tsrs type-check)
npm run lint           # vp lint (Oxlint)
npm run format         # vp fmt (Oxfmt; code files only — docs are hand-maintained)
npm run typecheck && npm run lint && npm test
```

## Conventions

- Vanilla TypeScript + plain custom elements; no framework or chart library. No UI library is installed or referenced (`package.json` has no Lit dependency).
- DOM: light DOM with normal CSS for v1; Shadow DOM and CSS custom properties are reserved for the
  later npm packaging milestone.
- Business logic (`src/core/`) is pure and dom-free; views render state read-only.
- One `AppState` owns all session state; views emit user-intent events, never mutate state directly.
- Cleanup rules are isolated and default-on: `DEAN Prime` -> Friday class drop (post-DEAN set) ->
  final meeting. Never reorder without updating fixture golden tests.
- No date library is used: civil-date parsing and ISO week math are hand-rolled so no `Date` is built from notebook date strings (documented in `artifacts/design.md` §4.4); date-fns was declared but unused and has been removed.
- Escaped `\;` summaries are normalized to a dash with exactly one space on each side (single-space surround), matching FR-2/FR-4 acceptance; the notebook's double-space artifact is a documented deviation.
- 40/40 counts are warnings, never blocks. Notebook deviations are documented in `artifacts/design.md` §Appendix A; do not reintroduce notebook `mo.stop` behavior.
- Final-meeting rule removes exactly one meeting (tie-break last under the FR-9 sort key: date, day
  type, meeting number).
- Selection pairs positionally in candidate order filtered to selection; "selection order" means
  canonical candidate (date, day type, meeting number) order restricted to the selected set. Never re-sort
  selected rows by date or pair by proximity.
- WEEKLY CALENDAR (AT A GLANCE) is the primary selection surface: all class meetings are always shown
  as individually selectable icons (selected icons show a solid accent border, unselected icons no
  border at all; state is also carried by background + ✓ glyph + aria-pressed, not color alone);
  cleanup rules decide the default selection and only unselect
  filtered dates, never hide or remove them.
- The candidate review panel was removed as redundant; selection happens on the WEEKLY CALENDAR icons
  and in the MEETING LIST table. Both are rendered by `src/ui/components/week-calendar.ts`, which emits
  the `at-a-glance`/`meeting-list-panel` sections as visible siblings (no panel toggle).
- Export actions: Download Markdown/CSV and Copy Markdown/CSV; copied content matches the download content. The export panel also renders a `.share-hint` note reading exactly `Share: your schedule lives in the URL — copy the link from the address bar and send it to anyone. Anyone with the link sees the same schedule.` There is intentionally no app-level copy-link button; the link is copied manually from the address bar. When `navigator.clipboard?.writeText` is unavailable (e.g. plain HTTP), the copy buttons render disabled with the hint `Clipboard write is unavailable on this origin (e.g. plain HTTP). Use Download instead.`; on failure the feedback line shows `Copy failed. Use the download buttons instead.` (and `Clipboard is unavailable on this origin. Use the download buttons instead.` when the handler is reached with the clipboard unavailable), both with an error style (`is-error`).
- Count cards render `<strong>selected / total</strong>` (e.g. `34 / 40`) with the label `Day 1 meetings` / `Day 2 meetings` underneath; the third card (`Filtered by rules`) is unchanged.
- Privacy statement (rendered in the footer, always visible): `Privacy Statement: All processing takes place locally within your browser. There is no data transmission or server-side processing or tracking or advertisements in any form. Enjoy!` The footer also carries a `Source on GitHub` link (href `https://github.com/aadityabhatia/buff-card-analyzer`, target `_blank`, rel `noopener noreferrer`).
- Hero header: `<h1>Buff Card Analyzer</h1>` with no eyebrow element and a supporting paragraph reading exactly `Choose your drops, share the link, and export to Markdown or CSV.`
- Upload panel doubles as an `.ics` drop target (`drop-target` class) and keeps the Choose .ics file button; the app is full viewport width with the top row uploading (half width) beside FILTERS. Pre-upload the panel shows the note `Upload the buff card from AMS here. All information processed locally.` and the `.file-name` span (`No file selected`); once a file is uploaded, the note is replaced by `Loaded: <filename>` and the `.file-name` span is hidden. Before any file is uploaded, the page shows only the hero header, the full-width upload panel (top row containing just the upload panel), and the privacy footer — the FILTERS panel, WEEKLY CALENDAR / MEETING LIST, the bottom row (validation + export + schedule), and the copy-feedback line are all hidden.
- Processing status shows only ICS summary information: `${n} class days · First day … · Last day …` (or `no class days found. Check the upload.` when the file has none). Count warnings (40/40) live in the FILTERS panel.
- MEETING LIST table mirrors the WEEKLY CALENDAR selection with native checkboxes.
- VALIDATION panel renders `Day 1: X / 30 · Day 2: Y / 30 · N export rows` plus four ✅/❌ checks:
  Day 1 count is 30, Day 2 count is 30, no ISO week has more than 4 selected classes, no selected
  meeting contains DEAN Prime. Deviations warn, never block; the 30/30 day-count success line stays
  accurate when both counts are exactly 30.
- URL-hash sharing: canonical `#d`/`#r` fragments carry the full class-meeting dataframe (dates, day type, number, summary) plus the current selection/rules/format as deflate-raw + base64url compact JSON (full payload ~1.2 kB compressed, no new dependency); legacy `#share=` links still decode. The hash auto-updates on state changes and restores a calendar without uploading. Keep the encoder deterministic (fixed field order) and the decoder non-throwing.
- Export row count = max(selected day-1, selected day-2), blank-padded; headers exactly `Meeting, Day 1, Day 2`.
- PROJECTED PAIRS table: the visible date cells and their hover-tooltip dates follow the date format selected in the Export box (`state.exportOptions.dateFormat` — `iso`/`long`/`short`, not always ISO).
- Date formats `iso` (default), `long`, and `short` (e.g. `Wed 06JAN`) change both exports together;
  filenames `<source-base>_schedule.md|.csv`.
- Determinism is required: same input + selection -> same output; golden fixture output is the reference.
- Application dependencies are pinned by exact version with a committed lockfile; upgrades are deliberate
  and reviewed.
- Keep the bundle dependency-free of chart libraries; record any new dependency in the design doc first.

## Testing expectations

- Every rule, parser form, export format (`iso`/`long`/`short`), copy action, warning, and the four
  validation checks have a Vitest 5 test.
- Fixture pipeline must produce the §6.11 baseline: 4 DEAN Prime removals, 8 Friday removals (post-DEAN set), 1 final removal -> 67 default-selected meetings (34/33) of the 80 visible meetings; the 30-row schedule trims rows 31-34.
- Final-meeting FR-9 tie-break (date, day type, meeting number) is pinned by a core test.
- No-class-meetings empty state (warning + disabled exports) has a UI test.
- Malformed corpus required and present under `fixtures/malformed/`: folded lines, repeated fields,
  missing fields, bad dates, empty summaries, non-class events (`src/tests/malformed-corpus.test.ts`).
- URL-hash sharing: payload round-trip, determinism, legacy `#share=` decoding, invalid-hash handling,
  restore-without-upload (unit/integration), and copy-the-URL clipboard round-trip (Chromium smoke)
  are all covered. There is no app-level copy-link button (open decision); the link is copied
  manually from the address bar.
- Copy actions place Markdown/CSV content byte-for-byte identical to the downloads for the same
  selection and date format (unit test).
- Playwright Chromium smoke (`@playwright/test` 1.66.1, chromium-only project) verifies upload (Choose .ics + drop target), filter,
  WEEKLY CALENDAR selection, download, and clipboard copy contents. The WebKit/Safari E2E gap is
  an open gap for future improvement, with no immediate plans to address it: `npx playwright install chromium`
  succeeded, but the browser-dependency install for WebKit could not complete (`npx playwright install-deps`
  failed in this environment), so WebKit/Safari stays unverified (documented in `artifacts/design.md` §8);
  Firefox is not exercised by the current config either.

## Style

- Vite+ 1.12.0 (unified toolchain: Vite 8 + Rolldown, Vitest 5, Oxlint, Oxfmt, tsrs) strict; no `Date` objects built from notebook date strings — civil-date parsing and ISO week math are hand-rolled; date-fns is not used (documented in `artifacts/design.md` §4.4).
- Commit messages reference the requirement ID (for example `FR-8: remove exactly one final meeting`).
