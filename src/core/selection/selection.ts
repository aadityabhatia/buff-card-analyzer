import type { Meeting, Selection } from "../types.js";

export function createSelection(meetingIds: Iterable<string> = []): Selection {
  return { meetingIds: new Set(meetingIds) };
}

export function isSelected(selection: Selection, meetingId: string): boolean {
  return selection.meetingIds.has(meetingId);
}

export function toggleSelection(
  selection: Selection,
  meetingId: string,
  selected: boolean,
): Selection {
  const meetingIds = new Set(selection.meetingIds);
  if (selected) meetingIds.add(meetingId);
  else meetingIds.delete(meetingId);
  return { meetingIds };
}

export function selectedInCandidateOrder(
  candidates: readonly Meeting[],
  selection: Selection,
): Meeting[] {
  return candidates.filter((meeting) => selection.meetingIds.has(meeting.id));
}
