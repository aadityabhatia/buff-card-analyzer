import type { AppState } from "../store.js";
import { escapeHtml } from "../render.js";
import { formatDate, MONTHS } from "../../core/export/format-dates.js";
import { isoWeekMonday } from "../../core/parse/parse-date.js";
import type { CivilDate } from "../../core/types.js";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

function formatWeekFirstDay(date: CivilDate): string {
  return `${String(date.day).padStart(2, "0")}${MONTHS[date.month - 1]!.slice(0, 3).toUpperCase()}`;
}

export function weekCalendar(state: AppState): string {
  const meetings = state.meetings();
  if (!meetings.length)
    return `<section class="panel at-a-glance" aria-labelledby="calendar-title"><div class="section-heading"><div><p class="eyebrow" id="calendar-title">AT A GLANCE</p><h2>Week calendar</h2></div></div><p>0 meetings · 0 selected</p><p>No meetings to display.</p></section>`;
  const weeks = new Map<string, { year: number; week: number }>();
  for (const meeting of meetings)
    weeks.set(`${meeting.isoWeekYear}-${meeting.isoWeek}`, {
      year: meeting.isoWeekYear,
      week: meeting.isoWeek,
    });
  const allWeeks: { year: number; week: number }[] = [];
  const sorted = [...weeks.values()].sort(
    (a, b) => a.year - b.year || a.week - b.week,
  );
  const weeksInIsoYear = (year: number) => {
    const jan1Weekday =
      (year +
        Math.floor((year - 1) / 4) -
        Math.floor((year - 1) / 100) +
        Math.floor((year - 1) / 400)) %
      7;
    const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return jan1Weekday === 4 || (jan1Weekday === 3 && leapYear) ? 53 : 52;
  };
  let year = sorted[0]!.year;
  let week = sorted[0]!.week;
  const last = sorted[sorted.length - 1]!;
  while (year < last.year || (year === last.year && week <= last.week)) {
    allWeeks.push({ year, week });
    week++;
    if (week > weeksInIsoYear(year)) {
      year++;
      week = 1;
    }
  }
  const calendarRows = WEEKDAYS.map((weekday) => {
    const cells = allWeeks
      .map((week) => {
        const cellMeetings = meetings.filter(
          (meeting) =>
            meeting.weekday === weekday &&
            meeting.isoWeekYear === week.year &&
            meeting.isoWeek === week.week,
        );
        return `<div class="calendar-cell" aria-label="${weekday}, ISO week ${week.week}, ${week.year}">${cellMeetings
          .map((meeting) => {
            const selected = state.selection.meetingIds.has(meeting.id);
            const filtered = state.isFiltered(meeting.id);
            const iso = formatDate(meeting.date);
            const label = `${weekday}, ${iso}, ISO week ${week.week}, Day ${meeting.dayType}, meeting ${meeting.meetingNumber}: ${meeting.summary}`;
            const title = `ISO week-year ${meeting.isoWeekYear}, ISO week ${meeting.isoWeek}, ${meeting.weekday}, ${iso} · Day ${meeting.dayType} · Meeting ${meeting.meetingNumber}: ${meeting.summary}`;
            return `<button type="button" class="calendar-point day-${meeting.dayType}${selected ? " is-selected" : " is-unselected"}${filtered && !selected ? " is-filtered" : ""}" id="meeting-${meeting.source.eventIndex}" data-action="selection" data-id="${escapeHtml(meeting.id)}" aria-pressed="${selected ? "true" : "false"}" aria-label="${escapeHtml(label)}" title="${escapeHtml(title)}"><span class="calendar-mark" aria-hidden="true">${meeting.dayType === "1" ? "●" : "◆"}</span> D${meeting.dayType}${selected ? '<span class="selection-check" aria-hidden="true">✓</span>' : ""}</button>`;
          })
          .join("")}</div>`;
      })
      .join("");
    return `<div class="calendar-day">${weekday}</div>${cells}`;
  }).join("");
  const tableRows = meetings
    .map((meeting) => {
      const selected = state.selection.meetingIds.has(meeting.id);
      return `<tr><td><input type="checkbox" data-action="selection" data-id="${escapeHtml(meeting.id)}" aria-label="Select Day ${meeting.dayType} meeting ${meeting.meetingNumber} on ${formatDate(meeting.date)}" ${selected ? "checked" : ""}></td><td>${meeting.isoWeekYear}</td><td>${meeting.isoWeek}</td><td>${escapeHtml(meeting.weekday)}</td><td>${formatDate(meeting.date)}</td><td><span class="day-chip day-${meeting.dayType}">${meeting.dayType === "1" ? "● Day 1" : "◆ Day 2"}</span></td><td>${meeting.meetingNumber}</td><td>${escapeHtml(meeting.summary)}</td></tr>`;
    })
    .join("");
  const descriptions = meetings
    .map((meeting) => {
      const selected = state.selection.meetingIds.has(meeting.id);
      return `<li>${formatDate(meeting.date)}, ${escapeHtml(meeting.weekday)}, ISO week ${meeting.isoWeek} of ${meeting.isoWeekYear}: Day ${meeting.dayType}, meeting ${meeting.meetingNumber}, ${escapeHtml(meeting.summary)} — ${selected ? "selected" : "not selected"}</li>`;
    })
    .join("");
  const selectedCount1 = state.counts().selectedDay1;
  const selectedCount2 = state.counts().selectedDay2;
  return `<section class="panel at-a-glance" aria-labelledby="calendar-title"><div class="section-heading"><div><p class="eyebrow" id="calendar-title">WEEKLY CALENDAR</p></div></div>
    <p class="meeting-count">${meetings.length} meetings · ${selectedCount1} Day 1 · ${selectedCount2} Day 2</p>
    <p class="legend"><span>● Day 1</span><span>◆ Day 2</span><span>✓ Selected</span><span class="unselected-cue">○ Not selected</span></p><div class="calendar-scroll"><div class="calendar-grid" aria-label="Calendar of class meetings" style="--week-count:${allWeeks.length}"><div class="calendar-header"></div>${allWeeks.map(({ year, week }) => `<div class="calendar-header">W${week} <small>${formatWeekFirstDay(isoWeekMonday(year, week))}</small></div>`).join("")}${calendarRows}</div></div>
    </section>
    <section class="panel meeting-list-panel" aria-labelledby="meeting-list-title"><div class="section-heading"><div><p class="eyebrow" id="meeting-list-title">MEETING LIST</p></div></div><div class="table-scroll"><table class="data-table"><thead><tr><th scope="col">Select</th><th scope="col">ISO week-year</th><th scope="col">ISO week</th><th scope="col">Weekday</th><th scope="col">Date</th><th scope="col">Day type</th><th scope="col">Meeting</th><th scope="col">Summary</th></tr></thead><tbody>${tableRows}</tbody></table></div><ul class="sr-only">${descriptions}</ul></section>
    `;
}
