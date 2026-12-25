import { compareCivilDates } from "../parse/parse-date.js";
import type { Meeting } from "../types.js";

export function compareMeetings(a: Meeting, b: Meeting): number {
  return (
    compareCivilDates(a.date, b.date) ||
    Number(a.dayType) - Number(b.dayType) ||
    a.meetingNumber - b.meetingNumber
  );
}

export function finalMeetingMatches(meetings: readonly Meeting[]): Meeting[] {
  if (meetings.length === 0) return [];
  const sorted = [...meetings].sort(compareMeetings);
  return [sorted[sorted.length - 1]!];
}

export function applyFinalMeeting(
  meetings: readonly Meeting[],
  enabled = true,
): {
  candidates: Meeting[];
  removed: Meeting[];
  wouldRemove: Meeting[];
} {
  const wouldRemove = finalMeetingMatches(meetings);
  const removed = enabled ? wouldRemove : [];
  const removedIds = new Set(removed.map((meeting) => meeting.id));
  return {
    candidates: meetings.filter((meeting) => !removedIds.has(meeting.id)),
    removed,
    wouldRemove,
  };
}
