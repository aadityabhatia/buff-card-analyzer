import type { DateFormat, ScheduleRow } from "../types.js";
import { formatDate } from "./format-dates.js";

export function exportMarkdown(
  rows: readonly ScheduleRow[],
  dateFormat: DateFormat = "iso",
): string {
  const lines = ["| Meeting | Day 1 | Day 2 |", "| --- | --- | --- |"];
  for (const row of rows) {
    const day1 = row.day1 ? formatDate(row.day1.date, dateFormat) : "";
    const day2 = row.day2 ? formatDate(row.day2.date, dateFormat) : "";
    lines.push(
      `| ${row.meeting} | ${day1.replace(/\|/g, "\\|")} | ${day2.replace(/\|/g, "\\|")} |`,
    );
  }
  return lines.join("\n");
}
