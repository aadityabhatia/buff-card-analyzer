import type { Meeting, Selection, Validation } from "../types.js";
import { selectedInCandidateOrder } from "./selection.js";

export interface ValidationCheck {
  label: string;
  pass: boolean;
}

export function validationChecks(
  meetings: readonly Meeting[],
  selection: Selection,
): ValidationCheck[] {
  const selected = selectedInCandidateOrder(meetings, selection);
  const day1 = selected.filter((meeting) => meeting.dayType === "1").length;
  const day2 = selected.filter((meeting) => meeting.dayType === "2").length;
  const weekCounts = new Map<string, number>();
  for (const meeting of selected) {
    const key = `${meeting.isoWeekYear}-${meeting.isoWeek}`;
    weekCounts.set(key, (weekCounts.get(key) ?? 0) + 1);
  }
  return [
    { label: "Day 1 count is 30", pass: day1 === 30 },
    { label: "Day 2 count is 30", pass: day2 === 30 },
    {
      label: "No ISO week has more than 4 selected classes",
      pass: [...weekCounts.values()].every((count) => count <= 4),
    },
    {
      label: "No selected meeting contains DEAN Prime",
      pass: selected.every(
        (meeting) => !meeting.summary.includes("DEAN Prime"),
      ),
    },
  ];
}

export function validateSelection(
  candidates: readonly Meeting[],
  selection: Selection,
  target = 30,
): Validation {
  const selected = selectedInCandidateOrder(candidates, selection);
  const day1 = selected.filter((meeting) => meeting.dayType === "1").length;
  const day2 = selected.filter((meeting) => meeting.dayType === "2").length;
  const exportRowCount = Math.max(day1, day2);
  const warnings =
    day1 === target && day2 === target
      ? []
      : [
          `Selection: Day 1 ${day1} and Day 2 ${day2} (target ${target} each). Export will contain ${exportRowCount} rows.`,
        ];
  return { day1, day2, target, warnings, exportRowCount };
}
