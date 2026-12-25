import type { Meeting, ScheduleRow, Selection } from "../types.js";
import { selectedInCandidateOrder } from "./selection.js";

export function buildScheduleRows(
  candidates: readonly Meeting[],
  selection: Selection,
  rowCount = 30,
): ScheduleRow[] {
  const selected = selectedInCandidateOrder(candidates, selection);
  const day1 = selected.filter((meeting) => meeting.dayType === "1");
  const day2 = selected.filter((meeting) => meeting.dayType === "2");
  return Array.from({ length: Math.max(0, rowCount) }, (_, index) => ({
    meeting: index + 1,
    ...(day1[index] ? { day1: day1[index] } : {}),
    ...(day2[index] ? { day2: day2[index] } : {}),
  }));
}

export function buildExportRows(
  candidates: readonly Meeting[],
  selection: Selection,
): ScheduleRow[] {
  const selected = selectedInCandidateOrder(candidates, selection);
  const day1 = selected.filter((meeting) => meeting.dayType === "1");
  const day2 = selected.filter((meeting) => meeting.dayType === "2");
  const rowCount = Math.max(day1.length, day2.length);
  return Array.from({ length: rowCount }, (_, index) => ({
    meeting: index + 1,
    ...(day1[index] ? { day1: day1[index] } : {}),
    ...(day2[index] ? { day2: day2[index] } : {}),
  }));
}
