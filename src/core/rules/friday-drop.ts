import type { Meeting } from "../types.js";

export function fridayDropMatches(meetings: readonly Meeting[]): Meeting[] {
  const counts = new Map<string, number>();
  for (const meeting of meetings) {
    const key = `${meeting.isoWeekYear}-${meeting.isoWeek}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return meetings.filter(
    (meeting) =>
      meeting.weekday === "Friday" &&
      (counts.get(`${meeting.isoWeekYear}-${meeting.isoWeek}`) ?? 0) > 4,
  );
}

export function applyFridayDrop(
  meetings: readonly Meeting[],
  enabled = true,
): {
  candidates: Meeting[];
  removed: Meeting[];
  wouldRemove: Meeting[];
} {
  const wouldRemove = fridayDropMatches(meetings);
  const removed = enabled ? wouldRemove : [];
  const removedIds = new Set(removed.map((meeting) => meeting.id));
  return {
    candidates: meetings.filter((meeting) => !removedIds.has(meeting.id)),
    removed,
    wouldRemove,
  };
}
