import { compareCivilDates } from "../../core/parse/parse-date.js";
import { formatDate } from "../../core/export/format-dates.js";
import { escapeHtml } from "../render.js";
import type { AppState } from "../store.js";

export function statusBarContents(state: AppState): string {
  const meetings = state.parsedFile?.meetings;
  let contents: string;
  if (!state.parsedFile) {
    contents = "<p>Select a Buff Card to begin.</p>";
  } else if (!meetings?.length) {
    contents =
      '<p class="warning" role="alert">no class days found. Check the upload.</p>';
  } else {
    const first = meetings.reduce((earliest, meeting) =>
      compareCivilDates(meeting.date, earliest.date) < 0 ? meeting : earliest,
    );
    const last = meetings.reduce((latest, meeting) =>
      compareCivilDates(meeting.date, latest.date) > 0 ? meeting : latest,
    );
    contents = `<p><strong>${meetings.length}</strong> class days · First day: <b>${formatDate(first.date)}</b> · Last day: <b>${formatDate(last.date)}</b></p>`;
  }
  if (state.statusMessage) {
    contents = `<p class="warning" role="alert">${escapeHtml(state.statusMessage)}</p>${contents}`;
  }
  return contents;
}
