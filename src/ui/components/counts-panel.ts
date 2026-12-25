import type { AppState } from "../store.js";
import { formatDate } from "../../core/export/format-dates.js";

const LABELS = [
  ["dean-prime", "Drop DEAN Prime sessions"],
  ["friday-drop", "Drop Friday classes in full weeks"],
  ["final-meeting", "Drop final meeting"],
] as const;

export function countsPanel(state: AppState): string {
  const counts = state.counts();
  const meetings = state.parsedFile?.meetings;
  const finalMeeting = state
    .ruleStates()
    .find(({ id }) => id === "final-meeting")?.removed[0];
  const countWarnings = meetings
    ? (["1", "2"] as const)
        .map((dayType) => {
          const count = meetings.filter(
            (meeting) => meeting.dayType === dayType,
          ).length;
          return count === 40
            ? ""
            : `<p class="warning" role="alert">Day ${dayType}: ${count} (expected 40). Processing continues.</p>`;
        })
        .join("")
    : "";
  return `<section class="panel cleanup-panel" aria-labelledby="filters-title"><div class="section-heading"><div><p class="eyebrow" id="filters-title">FILTERS</p></div></div>
    <div class="rule-list">${LABELS.map(([id, label]) => {
      const rule = state.ruleStates().find(({ id: ruleId }) => ruleId === id);
      const tally = rule
        ? rule.enabled
          ? `${rule.removed.length} removed`
          : `${rule.wouldRemove.length} would remove`
        : "0 removed";
      return `<label class="rule-option"><input type="checkbox" data-action="rule" data-rule="${id}" ${(rule?.enabled ?? true) ? "checked" : ""}><span>${label}</span><small>${tally}</small></label>`;
    }).join("")}</div>
    ${finalMeeting ? `<p class="rule-removed">Final meeting: ${finalMeeting.dayType}-${finalMeeting.meetingNumber} — ${formatDate(finalMeeting.date)}</p>` : ""}
    <div class="count-cards"><p><strong>${counts.selectedDay1} / ${counts.day1}</strong><span>Day 1 meetings</span></p><p><strong>${counts.selectedDay2} / ${counts.day2}</strong><span>Day 2 meetings</span></p><p><strong>${counts.filteredDay1 + counts.filteredDay2}</strong><span>Filtered by rules</span></p></div>
    ${countWarnings}
  </section>`;
}
