import { escapeHtml } from "../render.js";

export function fileUpload(sourceName: string, status?: string): string {
  return `<section class="panel upload-panel" aria-labelledby="upload-title">
    <div class="drop-target">
      <div><p class="eyebrow">UPLOAD BUFF CARD</p><br>
      <p>${sourceName ? `Loaded: ${escapeHtml(sourceName)}` : "Upload the buff card from AMS here. All information processed locally."}</p></div>
      ${status === undefined ? "" : `<div class="status-summary" role="status" aria-live="polite">${status}</div>`}
      <label class="file-picker">Choose .ics file<input data-action="upload" type="file" accept=".ics,text/calendar" aria-label="Choose an ICS calendar file"></label>
      ${sourceName ? "" : '<span class="file-name">No file selected</span>'}
    </div>
  </section>`;
}
