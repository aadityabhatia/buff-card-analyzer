import { classifySummary, normalizeSummary } from "./classify.js";
import { parseDate } from "./parse-date.js";
import type {
  Meeting,
  ParsedFile,
  SkipReason,
  SkippedEvent,
} from "../types.js";

interface EventProperties {
  summaries: string[];
  dtstarts: string[];
}

function unfoldLines(input: string): string[] {
  const physicalLines = input.replace(/\r\n?/g, "\n").split("\n");
  const lines: string[] = [];
  for (const line of physicalLines) {
    if (/^[ \t]/.test(line) && lines.length > 0)
      lines[lines.length - 1] += line.slice(1);
    else lines.push(line);
  }
  return lines;
}

function parseProperty(
  line: string,
): { name: string; value: string } | undefined {
  const colon = line.indexOf(":");
  if (colon < 0) return undefined;
  const name = line.slice(0, colon).split(";", 1)[0]!.toUpperCase();
  return { name, value: line.slice(colon + 1) };
}

function makeMeeting(
  summaryValue: string,
  dateValue: string,
  filename: string,
  eventIndex: number,
): Meeting | SkipReason {
  const normalized = normalizeSummary(summaryValue);
  if (!normalized.trim()) return "empty_summary";
  const date = parseDate(dateValue);
  if (!date) return "invalid_date";
  const classified = classifySummary(summaryValue);
  if (!classified) return "not_class_event";
  if (
    !Number.isSafeInteger(classified.meetingNumber) ||
    classified.meetingNumber < 1
  ) {
    return "invalid_meeting_number";
  }
  return {
    id: `${filename}#${eventIndex}`,
    date,
    weekday: date.weekday,
    isoWeekYear: date.isoWeekYear,
    isoWeek: date.isoWeek,
    dayType: classified.dayType,
    meetingNumber: classified.meetingNumber,
    summary: classified.summary,
    rawSummary: summaryValue,
    source: { file: filename, eventIndex },
  };
}

export function parseIcs(input: string, filename = "calendar.ics"): ParsedFile {
  const meetings: Meeting[] = [];
  const skipped: SkippedEvent[] = [];
  let event: EventProperties | undefined;
  let eventIndex = 0;

  const recordSkip = (index: number, reason: SkipReason) =>
    skipped.push({ eventIndex: index, reason });
  for (const line of unfoldLines(input)) {
    const upper = line.toUpperCase();
    if (upper === "BEGIN:VEVENT") {
      if (event) recordSkip(eventIndex, "missing_dtstart");
      event = { summaries: [], dtstarts: [] };
      eventIndex += 1;
      continue;
    }
    if (upper === "END:VEVENT") {
      if (!event) continue;
      if (event.summaries.length === 0)
        recordSkip(eventIndex, "missing_summary");
      else if (event.dtstarts.length === 0)
        recordSkip(eventIndex, "missing_dtstart");
      else {
        const result = makeMeeting(
          event.summaries.join("\n"),
          event.dtstarts[0]!,
          filename,
          eventIndex,
        );
        if (typeof result === "string") recordSkip(eventIndex, result);
        else meetings.push(result);
      }
      event = undefined;
      continue;
    }
    if (!event) continue;
    const property = parseProperty(line);
    if (property?.name === "SUMMARY") event.summaries.push(property.value);
    if (property?.name === "DTSTART") event.dtstarts.push(property.value);
  }
  if (event)
    recordSkip(
      eventIndex,
      event.summaries.length ? "missing_dtstart" : "missing_summary",
    );

  return { filename, ok: true, meetings, skipped };
}
