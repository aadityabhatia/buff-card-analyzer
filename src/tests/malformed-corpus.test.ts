import badDates from "../../fixtures/malformed/bad-dates.ics?raw";
import emptySummaries from "../../fixtures/malformed/empty-summaries.ics?raw";
import foldedLines from "../../fixtures/malformed/folded-lines.ics?raw";
import missingFields from "../../fixtures/malformed/missing-fields.ics?raw";
import nonClassEvents from "../../fixtures/malformed/non-class-events.ics?raw";
import repeatedFields from "../../fixtures/malformed/repeated-fields.ics?raw";
import { describe, expect, it } from "vitest";
import { parseIcs } from "../core/parse/parse-ics.js";

const corpus = [
  {
    name: "folded-lines.ics",
    text: foldedLines,
    meetings: 1,
    skipped: [],
  },
  {
    name: "repeated-fields.ics",
    text: repeatedFields,
    meetings: 1,
    skipped: [],
  },
  {
    name: "missing-fields.ics",
    text: missingFields,
    meetings: 0,
    skipped: ["missing_summary", "missing_dtstart"],
  },
  {
    name: "bad-dates.ics",
    text: badDates,
    meetings: 0,
    skipped: ["invalid_date"],
  },
  {
    name: "empty-summaries.ics",
    text: emptySummaries,
    meetings: 0,
    skipped: ["empty_summary"],
  },
  {
    name: "non-class-events.ics",
    text: nonClassEvents,
    meetings: 0,
    skipped: ["not_class_event", "not_class_event"],
  },
] as const;

describe("malformed ICS fixture corpus", () => {
  it.each(corpus)(
    "parses $name without throwing",
    ({ name, text, meetings, skipped }) => {
      expect(() => parseIcs(text, name)).not.toThrow();

      const result = parseIcs(text, name);
      expect(result.meetings).toHaveLength(meetings);
      expect(result.skipped.map(({ reason }) => reason)).toEqual(skipped);
    },
  );
});
