import type { AppState } from "../store.js";
import { escapeHtml } from "../render.js";
import { formatDate } from "../../core/export/format-dates.js";
import type { Meeting } from "../../core/types.js";

export function schedule30(state: AppState): string {
  const format = state.exportOptions.dateFormat;
  const meetingTitle = (meeting: Meeting) =>
    `ISO week-year ${meeting.isoWeekYear}, ISO week ${meeting.isoWeek}, ${meeting.weekday}, ${formatDate(meeting.date, format)} · Day ${meeting.dayType} · Meeting ${meeting.meetingNumber}: ${meeting.summary}`;
  const rows = state
    .schedule()
    .map(
      ({ meeting, day1, day2 }) =>
        `<tr><th scope="row">${meeting}</th><td>${day1 ? `<span class="date-link" title="${escapeHtml(meetingTitle(day1))}">${formatDate(day1.date, format)}</span>` : '<span aria-label="Empty padded cell">—</span>'}</td><td>${day2 ? `<span class="date-link" title="${escapeHtml(meetingTitle(day2))}">${formatDate(day2.date, format)}</span>` : '<span aria-label="Empty padded cell">—</span>'}</td></tr>`,
    )
    .join("");
  const counts = state.counts();
  return `<section class="panel" id="schedule" aria-labelledby="schedule-title"><div class="section-heading"><div><h2 id="schedule-title" class="eyebrow">PROJECTED PAIRS</h2></div><p>Selected: Day 1 ${counts.selectedDay1} · Day 2 ${counts.selectedDay2}</p></div>
    <div class="table-scroll"><table class="data-table schedule-table"><thead><tr><th scope="col">Meeting</th><th scope="col">Day 1</th><th scope="col">Day 2</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
