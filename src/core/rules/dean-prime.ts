import type { Meeting } from "../types.js";

export function deanPrimeMatches(meetings: readonly Meeting[]): Meeting[] {
  return meetings.filter((meeting) => meeting.summary.includes("DEAN Prime"));
}

export function applyDeanPrime(
  meetings: readonly Meeting[],
  enabled = true,
): {
  candidates: Meeting[];
  removed: Meeting[];
  wouldRemove: Meeting[];
} {
  const wouldRemove = deanPrimeMatches(meetings);
  const removed = enabled ? wouldRemove : [];
  const removedIds = new Set(removed.map((meeting) => meeting.id));
  return {
    candidates: meetings.filter((meeting) => !removedIds.has(meeting.id)),
    removed,
    wouldRemove,
  };
}
