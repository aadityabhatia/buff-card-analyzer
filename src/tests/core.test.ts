import fixture from "../../fixtures/example-buff-card.ics?raw";
import { describe, expect, it } from "vitest";
import { classifySummary } from "../core/parse/classify.js";
import { isoWeekMonday, parseDate } from "../core/parse/parse-date.js";
import { parseIcs } from "../core/parse/parse-ics.js";
import { applyRules } from "../core/rules/apply-rules.js";
import {
  buildExportRows,
  buildScheduleRows,
} from "../core/selection/schedule.js";
import {
  createSelection,
  selectedInCandidateOrder,
} from "../core/selection/selection.js";
import { validateSelection } from "../core/selection/validation.js";
import { exportCsv } from "../core/export/export-csv.js";
import { exportFilename } from "../core/export/export-filename.js";
import { exportMarkdown } from "../core/export/export-markdown.js";
import {
  buildSharePayload,
  encodeSharePayload,
  parseShareHash,
  parseSharePayload,
  serializeSharePayload,
} from "../core/share/share-url.js";

const parsedFixture = parseIcs(fixture, "2027-2_Buff_Card.ics");

describe("ICS parser and date handling", () => {
  it("parses the reference fixture into 80 class meetings and 35 skipped events", () => {
    expect(parsedFixture.ok).toBe(true);
    expect(parsedFixture.meetings).toHaveLength(80);
    expect(parsedFixture.skipped).toHaveLength(35);
    expect(
      parsedFixture.skipped.every(({ reason }) => reason === "not_class_event"),
    ).toBe(true);
    expect(
      parsedFixture.meetings.filter(({ dayType }) => dayType === "1"),
    ).toHaveLength(40);
    expect(
      parsedFixture.meetings.filter(({ dayType }) => dayType === "2"),
    ).toHaveLength(40);
    for (const dayType of ["1", "2"] as const) {
      expect(
        parsedFixture.meetings
          .filter((meeting) => meeting.dayType === dayType)
          .map(({ meetingNumber }) => meetingNumber)
          .sort((a, b) => a - b),
      ).toEqual(Array.from({ length: 40 }, (_, index) => index + 1));
    }
    expect(
      parsedFixture.meetings.find(
        ({ dayType, meetingNumber }) => dayType === "2" && meetingNumber === 1,
      )?.summary,
    ).toBe("No Labs SeminarA-1");
    expect(
      parsedFixture.meetings.find(
        ({ dayType, meetingNumber }) => dayType === "1" && meetingNumber === 25,
      )?.summary,
    ).toBe("CMDT");
  });

  it("accepts all three civil-date forms and computes ISO weekday/week", () => {
    for (const input of ["20270106T000000Z", "20270106T000000", "20270106"]) {
      expect(parseDate(input)).toEqual({
        year: 2027,
        month: 1,
        day: 6,
        isoWeekYear: 2027,
        isoWeek: 1,
        weekday: "Wednesday",
      });
    }
    expect(parseDate("20270132")).toBeUndefined();
    expect(parseDate("20270229")).toBeUndefined();
  });

  it("returns the Monday of an ISO week", () => {
    expect(isoWeekMonday(2027, 1)).toEqual({
      year: 2027,
      month: 1,
      day: 4,
      isoWeekYear: 2027,
      isoWeek: 1,
      weekday: "Monday",
    });
    expect(isoWeekMonday(2027, 19)).toMatchObject({
      year: 2027,
      month: 5,
      day: 10,
    });
    expect(isoWeekMonday(2025, 1)).toMatchObject({
      year: 2024,
      month: 12,
      day: 30,
      isoWeekYear: 2025,
      isoWeek: 1,
      weekday: "Monday",
    });
  });

  it("unfolds lines, takes first DTSTART, and joins repeated SUMMARY values", () => {
    const text = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "DTSTART:20270106T000000",
      "DTSTART:20270107T000000",
      "SUMMARY:1-1 Folded summary that is long",
      " continued here",
      "SUMMARY:second line",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const result = parseIcs(text, "folded.ics");
    expect(result.meetings).toHaveLength(1);
    expect(result.meetings[0]?.date.day).toBe(6);
    expect(result.meetings[0]?.summary).toBe(
      "Folded summary that is longcontinued here\nsecond line",
    );
  });

  it("normalizes escaped separators to a single-spaced separator", () => {
    expect(
      classifySummary("2-1  1st Day of Class\\; No Labs SeminarA-1"),
    ).toEqual({
      dayType: "2",
      meetingNumber: 1,
      summary: "1st Day of Class - No Labs SeminarA-1",
    });
    expect(classifySummary("1-25 DEAN")?.summary).toBe("DEAN");
    expect(classifySummary("1-")).toBeUndefined();
    expect(classifySummary("2-0 invalid")).toEqual({
      dayType: "2",
      meetingNumber: 0,
      summary: "invalid",
    });
    expect(classifySummary("Other event")).toBeUndefined();
  });

  it("skips malformed events with counted, specific reasons", () => {
    const text = [
      "BEGIN:VEVENT\nDTSTART:20270106\nEND:VEVENT",
      "BEGIN:VEVENT\nSUMMARY:1-1 no date\nEND:VEVENT",
      "BEGIN:VEVENT\nSUMMARY:1-2 bad date\nDTSTART:20270230\nEND:VEVENT",
      "BEGIN:VEVENT\nSUMMARY:\nDTSTART:20270106\nEND:VEVENT",
      "BEGIN:VEVENT\nSUMMARY:Not a class\nDTSTART:20270106\nEND:VEVENT",
      "BEGIN:VEVENT\nSUMMARY:1-0 invalid number\nDTSTART:20270106\nEND:VEVENT",
    ].join("\n");
    const result = parseIcs(text);
    expect(result.meetings).toHaveLength(0);
    expect(result.skipped.map(({ reason }) => reason)).toEqual([
      "missing_summary",
      "missing_dtstart",
      "invalid_date",
      "empty_summary",
      "not_class_event",
      "invalid_meeting_number",
    ]);
  });
});

describe("fixture rules, selection, and exports", () => {
  const result = applyRules(parsedFixture.meetings);

  it("applies ordered cleanup rules while retaining all meetings", () => {
    expect(
      result.rules[0]?.removed.map(
        ({ dayType, meetingNumber }) => `${dayType}-${meetingNumber}`,
      ),
    ).toEqual(["2-15", "2-20", "2-27", "2-34"]);
    expect(result.rules[1]?.removed).toHaveLength(8);
    expect(
      result.rules[1]?.removed.map(
        ({ dayType, meetingNumber }) => `${dayType}-${meetingNumber}`,
      ),
    ).toEqual(["2-3", "1-5", "2-8", "1-12", "1-17", "1-24", "1-29", "1-40"]);
    expect(
      result.rules[2]?.removed.map(
        ({ dayType, meetingNumber }) => `${dayType}-${meetingNumber}`,
      ),
    ).toEqual(["2-40"]);
    expect(result.meetings).toHaveLength(80);
    expect(result.filtered).toHaveLength(13);
    expect(result.defaultSelection).toHaveLength(67);
    expect(
      result.meetings.filter(({ dayType }) => dayType === "1"),
    ).toHaveLength(40);
    expect(
      result.meetings.filter(({ dayType }) => dayType === "2"),
    ).toHaveLength(40);
    const defaultSelected = result.meetings.filter(({ id }) =>
      result.defaultSelection.includes(id),
    );
    expect(
      defaultSelected.filter(({ dayType }) => dayType === "1"),
    ).toHaveLength(34);
    expect(
      defaultSelected.filter(({ dayType }) => dayType === "2"),
    ).toHaveLength(33);
    expect(result.meetings).toEqual(
      [...result.meetings].sort(
        (a, b) =>
          a.date.year - b.date.year ||
          a.date.month - b.date.month ||
          a.date.day - b.date.day ||
          Number(a.dayType) - Number(b.dayType) ||
          a.meetingNumber - b.meetingNumber,
      ),
    );
    const fridayWithoutDean = applyRules(parsedFixture.meetings, {
      deanPrime: false,
    });
    expect(fridayWithoutDean.rules[1]?.wouldRemove).toHaveLength(12);
  });

  it("keeps the filtered set and default selection exact", () => {
    const filteredMeetings = result.meetings.filter(({ id }) =>
      result.filtered.includes(id),
    );
    const selectedIds = new Set(result.defaultSelection);
    expect(
      result.meetings.every(
        ({ id }) => selectedIds.has(id) !== result.filtered.includes(id),
      ),
    ).toBe(true);
    expect(
      new Set(
        filteredMeetings.map(
          ({ dayType, meetingNumber }) => `${dayType}-${meetingNumber}`,
        ),
      ),
    ).toEqual(
      new Set([
        "2-15",
        "2-20",
        "2-27",
        "2-34",
        "2-3",
        "1-5",
        "2-8",
        "1-12",
        "1-17",
        "1-24",
        "1-29",
        "1-40",
        "2-40",
      ]),
    );
  });

  it("filters exactly the last meeting under the FR-9 final-date tie-break", () => {
    const sameFinalDate = parseIcs(
      [
        "BEGIN:VCALENDAR",
        "BEGIN:VEVENT",
        "DTSTART:20270510T100000",
        "SUMMARY:1-40 Class",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "DTSTART:20270510T110000",
        "SUMMARY:2-1 Class",
        "END:VEVENT",
        "BEGIN:VEVENT",
        "DTSTART:20270510T120000",
        "SUMMARY:2-2 Class",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n"),
      "tie-break.ics",
    );
    const rules = applyRules(sameFinalDate.meetings, {
      deanPrime: false,
      fridayDrop: false,
    });

    expect(sameFinalDate.meetings).toHaveLength(3);
    expect(
      sameFinalDate.meetings.every(
        ({ date }) => date.year === 2027 && date.month === 5 && date.day === 10,
      ),
    ).toBe(true);
    expect(rules.rules[2]?.removed).toHaveLength(1);
    expect(
      rules.rules[2]?.removed.map(
        ({ dayType, meetingNumber }) => `${dayType}-${meetingNumber}`,
      ),
    ).toEqual(["2-2"]);
    expect(rules.filtered).toEqual(["tie-break.ics#3"]);
  });

  it("projects default selection into 30 canonical positional rows", () => {
    const allSelected = createSelection(result.defaultSelection);
    const rows = buildScheduleRows(result.meetings, allSelected);
    expect(rows).toHaveLength(30);
    expect(rows[0]?.day1?.date).toMatchObject({
      year: 2026,
      month: 8,
      day: 17,
    });
    expect(rows[0]?.day2?.date).toMatchObject({
      year: 2026,
      month: 8,
      day: 18,
    });
    expect(rows[29]?.day1?.date).toMatchObject({
      year: 2026,
      month: 11,
      day: 25,
    });
    expect(rows[29]?.day2?.date).toMatchObject({
      year: 2026,
      month: 12,
      day: 1,
    });
    expect(rows[30]).toBeUndefined();
  });

  it("exports the new 34-row default fixture schedule", () => {
    const expectedPairs = [
      ["2026-08-17", "2026-08-18"],
      ["2026-08-19", "2026-08-20"],
      ["2026-08-24", "2026-08-25"],
      ["2026-08-26", "2026-08-27"],
      ["2026-08-31", "2026-09-01"],
      ["2026-09-02", "2026-09-03"],
      ["2026-09-08", "2026-09-09"],
      ["2026-09-10", "2026-09-11"],
      ["2026-09-14", "2026-09-15"],
      ["2026-09-16", "2026-09-17"],
      ["2026-09-21", "2026-09-22"],
      ["2026-09-23", "2026-09-24"],
      ["2026-09-28", "2026-09-29"],
      ["2026-09-30", "2026-10-01"],
      ["2026-10-05", "2026-10-06"],
      ["2026-10-07", "2026-10-08"],
      ["2026-10-13", "2026-10-14"],
      ["2026-10-15", "2026-10-16"],
      ["2026-10-19", "2026-10-20"],
      ["2026-10-21", "2026-10-22"],
      ["2026-10-26", "2026-10-27"],
      ["2026-10-28", "2026-10-29"],
      ["2026-11-02", "2026-11-03"],
      ["2026-11-04", "2026-11-05"],
      ["2026-11-09", "2026-11-10"],
      ["2026-11-13", "2026-11-12"],
      ["2026-11-16", "2026-11-17"],
      ["2026-11-18", "2026-11-19"],
      ["2026-11-23", "2026-11-24"],
      ["2026-11-25", "2026-12-01"],
      ["2026-12-02", "2026-12-03"],
      ["2026-12-04", "2026-12-08"],
      ["2026-12-07", "2026-12-10"],
      ["2026-12-09", ""],
    ];
    const rows = buildExportRows(
      result.meetings,
      createSelection(result.defaultSelection),
    );
    const markdown = exportMarkdown(rows, "iso");
    const csv = exportCsv(rows, "iso");
    expect(rows).toHaveLength(34);
    expect(markdown).toBe(
      [
        "| Meeting | Day 1 | Day 2 |",
        "| --- | --- | --- |",
        ...expectedPairs.map(
          ([day1, day2], index) => `| ${index + 1} | ${day1} | ${day2} |`,
        ),
      ].join("\n"),
    );
    expect(csv).toBe(
      [
        "Meeting,Day 1,Day 2",
        ...expectedPairs.map(
          ([day1, day2], index) => `${index + 1},${day1},${day2}`,
        ),
        "",
      ].join("\r\n"),
    );
  });

  it("keeps canonical selected order and pads export rows for asymmetric selections", () => {
    const day1 = result.meetings
      .filter(({ id }) => result.defaultSelection.includes(id))
      .filter(({ dayType }) => dayType === "1")
      .slice(0, 28);
    const day2 = result.meetings
      .filter(({ id }) => result.defaultSelection.includes(id))
      .filter(({ dayType }) => dayType === "2")
      .slice(0, 31);
    const selection = createSelection([...day1, ...day2].map(({ id }) => id));
    const candidates = result.meetings.filter(({ id }) =>
      result.defaultSelection.includes(id),
    );
    expect(selectedInCandidateOrder(result.meetings, selection)).toEqual(
      result.meetings.filter(({ id }) => selection.meetingIds.has(id)),
    );
    const validation = validateSelection(result.meetings, selection);
    expect(validation).toEqual({
      day1: 28,
      day2: 31,
      target: 30,
      warnings: [
        "Selection: Day 1 28 and Day 2 31 (target 30 each). Export will contain 31 rows.",
      ],
      exportRowCount: 31,
    });
    const rows = buildExportRows(result.meetings, selection);
    expect(rows).toHaveLength(31);
    expect(rows[27]?.day1).toBeDefined();
    expect(rows[28]?.day1).toBeUndefined();
    expect(rows[30]?.day2).toBeDefined();
    expect(buildScheduleRows(result.meetings, selection)).toHaveLength(30);
    expect(candidates).toHaveLength(67);
  });

  it("exports matching deterministic markdown and RFC 4180 CSV with long dates", () => {
    const selected = result.meetings.filter(({ id }) =>
      result.defaultSelection.includes(id),
    );
    const day1 = selected.filter(({ dayType }) => dayType === "1").slice(0, 1);
    const day2 = selected.filter(({ dayType }) => dayType === "2").slice(0, 1);
    const rows = buildExportRows(
      result.meetings,
      createSelection([...day1, ...day2].map(({ id }) => id)),
    );
    const markdown = exportMarkdown(rows, "long");
    const csv = exportCsv(rows, "long");
    expect(markdown).toBe(
      "| Meeting | Day 1 | Day 2 |\n| --- | --- | --- |\n| 1 | Monday, August 17, 2026 | Tuesday, August 18, 2026 |",
    );
    expect(csv).toBe(
      'Meeting,Day 1,Day 2\r\n1,"Monday, August 17, 2026","Tuesday, August 18, 2026"\r\n',
    );
    expect(exportCsv(rows, "long")).toBe(csv);
    expect(exportMarkdown(rows, "iso").split("\n")[0]).toBe(
      "| Meeting | Day 1 | Day 2 |",
    );
    expect(exportCsv(rows, "iso").split("\r\n")[0]).toBe("Meeting,Day 1,Day 2");
  });

  it("exports short dates consistently in Markdown and CSV", () => {
    const selected = result.meetings.filter(({ id }) =>
      result.defaultSelection.includes(id),
    );
    const day1 = selected.filter(({ dayType }) => dayType === "1").slice(0, 1);
    const day2 = selected.filter(({ dayType }) => dayType === "2").slice(0, 1);
    const rows = buildExportRows(
      result.meetings,
      createSelection([...day1, ...day2].map(({ id }) => id)),
    );

    expect(exportMarkdown(rows, "short")).toContain(
      "| 1 | Mon 17AUG | Tue 18AUG |",
    );
    expect(exportCsv(rows, "short")).toContain("1,Mon 17AUG,Tue 18AUG\r\n");
  });

  it("derives safe output names from source basenames", () => {
    expect(exportFilename("2027-2_Buff_Card.ics", "markdown")).toBe(
      "2027-2_Buff_Card_schedule.md",
    );
    expect(exportFilename("unsafe/name.ics", "csv")).toBe(
      "unsafe_name_schedule.csv",
    );
    expect(exportFilename("..", "csv")).toBe("schedule_schedule.csv");
  });
});

describe("empty-file pipeline", () => {
  it("keeps an empty ICS file at zero meetings and zero export rows", () => {
    const parsed = parseIcs("", "empty.ics");
    const rules = applyRules(parsed.meetings);
    const selection = createSelection(rules.defaultSelection);
    const validation = validateSelection(rules.meetings, selection);
    const rows = buildExportRows(rules.meetings, selection);

    expect(parsed).toMatchObject({ filename: "empty.ics", ok: true });
    expect(parsed.meetings).toHaveLength(0);
    expect(rules.meetings).toHaveLength(0);
    expect(rules.filtered).toHaveLength(0);
    expect(rules.defaultSelection).toHaveLength(0);
    expect(validation.exportRowCount).toBe(0);
    expect(rows).toHaveLength(0);
    expect(exportMarkdown(rows, "iso")).toBe(
      "| Meeting | Day 1 | Day 2 |\n| --- | --- | --- |",
    );
    expect(exportCsv(rows, "iso")).toBe("Meeting,Day 1,Day 2\r\n");
  });
});

describe("share payloads", () => {
  const rules = {
    deanPrime: true,
    fridayDrop: true,
    finalMeeting: true,
  };
  const defaultFixture = applyRules(parsedFixture.meetings);
  const selectedIndices = defaultFixture.meetings.flatMap((meeting, index) =>
    defaultFixture.defaultSelection.includes(meeting.id) ? [index] : [],
  );
  const payload = buildSharePayload(
    parsedFixture,
    defaultFixture.meetings,
    selectedIndices,
    rules,
    "long",
  );
  const defaultPayload = buildSharePayload(
    parsedFixture,
    defaultFixture.meetings,
    selectedIndices,
    rules,
    "iso",
  );

  it("round-trips the complete fixture, selection, rules, and date format", () => {
    const serialized = serializeSharePayload(payload);
    const restored = parseSharePayload(serialized);

    expect(payload.meetings).toHaveLength(80);
    expect(payload.selected).toHaveLength(67);
    expect(payload.rules).toEqual(rules);
    expect(payload.fmt).toBe("long");
    expect(restored).toEqual(payload);
  });

  it("serializes a payload deterministically", () => {
    expect(serializeSharePayload(payload)).toBe(serializeSharePayload(payload));
  });

  it("accepts legacy share-prefixed hashes", () => {
    const token = encodeSharePayload(payload);
    expect(parseShareHash(`#share=${token.slice(1)}`)).toEqual({
      marker: "r",
      body: token.slice(2),
    });
  });

  it("rejects unsupported share hash markers", () => {
    expect(parseShareHash("#xbogus")).toBeUndefined();
  });

  it("rejects malformed, unsupported, and out-of-range share payloads", () => {
    const oneMeeting = {
      v: 1,
      src: "schedule.ics",
      meetings: [{ i: 0, d: "20270105", t: "1", n: 1, s: "Class" }],
      selected: [0],
    };

    expect(parseSharePayload("not JSON")).toBeUndefined();
    expect(parseSharePayload(JSON.stringify({ ...oneMeeting, v: 2 }))).toBe(
      undefined,
    );
    expect(
      parseSharePayload(
        JSON.stringify({
          ...oneMeeting,
          meetings: [{ ...oneMeeting.meetings[0], d: "20270230" }],
        }),
      ),
    ).toBeUndefined();
    expect(
      parseSharePayload(JSON.stringify({ ...oneMeeting, selected: [1] })),
    ).toBeUndefined();
    expect(
      parseSharePayload(JSON.stringify({ ...oneMeeting, unexpected: true })),
    ).toBeUndefined();
  });

  it("keeps the fixture payload compact enough to encode as an uncompressed fallback", () => {
    const compactJson = serializeSharePayload(defaultPayload);
    expect(new TextEncoder().encode(compactJson).byteLength).toBeGreaterThan(
      2000,
    );

    const encoded = encodeSharePayload(defaultPayload);
    expect(encoded.length).toBeLessThan(20_000);
    expect(encoded.length).toBeGreaterThan(2_000);
  });
});
