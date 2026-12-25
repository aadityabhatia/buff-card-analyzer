import type { AppState } from "../store.js";

export function exportPanel(
  state: AppState,
  clipboardAvailable: boolean,
): string {
  const disabled = !state.meetings().length || !state.exportRows().length;
  const copyDisabled = disabled || !clipboardAvailable;
  return `<section class="panel export-panel" aria-labelledby="export-title"><div><p class="eyebrow">EXPORT</p><h2 id="export-title">Export schedule</h2><p>Downloads are created locally. No schedule data is sent anywhere.</p></div>
    <fieldset><legend>Date format (applies to both exports)</legend><label><input type="radio" name="date-format" data-action="date-format" value="iso" ${state.exportOptions.dateFormat === "iso" ? "checked" : ""}> ISO (YYYY-MM-DD)</label><label><input type="radio" name="date-format" data-action="date-format" value="long" ${state.exportOptions.dateFormat === "long" ? "checked" : ""}> Long English date</label><label><input type="radio" name="date-format" data-action="date-format" value="short" ${state.exportOptions.dateFormat === "short" ? "checked" : ""}> Short (Mon 04JAN)</label></fieldset>
    <div class="button-row"><button type="button" data-action="export" data-format="markdown" ${disabled ? "disabled" : ""}>Download Markdown</button><button type="button" class="secondary-button" data-action="export" data-format="csv" ${disabled ? "disabled" : ""}>Download CSV</button><button type="button" class="copy-button secondary-button" data-action="copy" data-format="markdown" ${copyDisabled ? "disabled" : ""}>Copy Markdown</button><button type="button" class="copy-button secondary-button" data-action="copy" data-format="csv" ${copyDisabled ? "disabled" : ""}>Copy CSV</button></div><p class="share-hint">Share: your schedule lives in the URL — copy the link from the address bar and send it to anyone. Anyone with the link sees the same schedule.</p>${!clipboardAvailable ? '<p class="warning clipboard-hint">Clipboard write is unavailable on this origin (e.g. plain HTTP). Use Download instead.</p>' : ""}${disabled ? "<p>Enable a cleanup rule or upload a file with class meetings to export.</p>" : `<p>Each export contains ${state.exportRows().length} selected rows.</p>`}</section>`;
}
