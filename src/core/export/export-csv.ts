import type { DateFormat, ScheduleRow } from "../types.js";
import { formatDate } from "./format-dates.js";

function quoteCsv(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function exportCsv(
  rows: readonly ScheduleRow[],
  dateFormat: DateFormat = "iso",
): string {
  const lines = ["Meeting,Day 1,Day 2"];
  for (const row of rows) {
    const day1 = row.day1 ? formatDate(row.day1.date, dateFormat) : "";
    const day2 = row.day2 ? formatDate(row.day2.date, dateFormat) : "";
    lines.push([String(row.meeting), day1, day2].map(quoteCsv).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}
