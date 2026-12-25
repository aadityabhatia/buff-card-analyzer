import { parseIcs } from "./core/parse/parse-ics.js";
import type { SharePayload } from "./core/share/share-url.js";
import { exportCsv } from "./core/export/export-csv.js";
import { exportFilename } from "./core/export/export-filename.js";
import { exportMarkdown } from "./core/export/export-markdown.js";
import { fileUpload } from "./ui/components/file-upload.js";
import { countsPanel } from "./ui/components/counts-panel.js";
import { exportPanel } from "./ui/components/export-panel.js";
import { schedule30 } from "./ui/components/schedule-30.js";
import { statusBarContents } from "./ui/components/status-bar.js";
import { validationPanel } from "./ui/components/validation-panel.js";
import { weekCalendar } from "./ui/components/week-calendar.js";
import { escapeHtml, renderInto } from "./ui/render.js";
import { AppState, type RuleId } from "./ui/store.js";
import {
  decodeShareHashAsync,
  encodeShareHashAsync,
  readShareHash,
} from "./ui/share-sync.js";
import "./ui/styles/tokens.css";
import "./ui/styles/layout.css";
import "./ui/styles/grid.css";

async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the legacy clipboard command.
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

function downloadExport(state: AppState, format: "markdown" | "csv"): void {
  if (!state.exportRows().length) return;
  const contents =
    format === "markdown"
      ? exportMarkdown(state.exportRows(), state.exportOptions.dateFormat)
      : exportCsv(state.exportRows(), state.exportOptions.dateFormat);
  const filename = exportFilename(state.sourceName, format);
  const blob = new Blob([contents], {
    type:
      format === "markdown"
        ? "text/markdown;charset=utf-8"
        : "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

class AppShell extends HTMLElement {
  private readonly state = new AppState();
  private syncing = false;
  private syncPending = false;
  private shareGeneration = 0;
  private copyTimer: ReturnType<typeof setTimeout> | undefined;

  connectedCallback(): void {
    this.state.addEventListener("statechange", () => {
      this.render();
      void this.syncShareHash(this.state);
    });
    this.addEventListener("fileselected", (event) => {
      this.shareGeneration += 1;
      const file = (event as CustomEvent<File>).detail;
      void file.text().then(
        (contents) => this.state.loadFile(parseIcs(contents, file.name)),
        () =>
          this.state.loadFile({
            filename: file.name,
            ok: false,
            meetings: [],
            skipped: [],
            error: "The selected file could not be read.",
          }),
      );
    });
    this.addEventListener("dragover", (event) => {
      const target = event.target as Element | null;
      if (target?.closest(".drop-target")) {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      }
    });
    this.addEventListener("drop", (event) => {
      const target = event.target as Element | null;
      if (!target?.closest(".drop-target")) return;
      event.preventDefault();
      const file = event.dataTransfer?.files?.[0];
      if (file)
        this.dispatchEvent(new CustomEvent("fileselected", { detail: file }));
    });
    this.render();
    void this.initShare(this.state);
  }

  private async initShare(state: AppState): Promise<void> {
    const raw = readShareHash();
    if (!raw) return;
    const expected = this.shareGeneration;
    const payload: SharePayload | undefined = await decodeShareHashAsync();
    if (this.shareGeneration !== expected) return;
    if (payload) {
      state.loadShare(payload);
    } else {
      state.setStatusMessage(
        "The shared schedule link is invalid or unsupported.",
      );
      this.render();
    }
  }

  private async syncShareHash(state: AppState): Promise<void> {
    if (this.syncing) {
      this.syncPending = true;
      return;
    }
    this.syncing = true;
    try {
      do {
        this.syncPending = false;
        const encoded = await encodeShareHashAsync(state);
        if (encoded && state.statusMessage) state.clearStatusMessage();
      } while (this.syncPending);
    } finally {
      this.syncing = false;
    }
  }

  private render(): void {
    const state = this.state;
    const activeElement = document.activeElement;
    const focusedElement =
      activeElement instanceof HTMLElement && this.contains(activeElement)
        ? activeElement
        : undefined;
    const focusedDataId = focusedElement?.dataset.id;
    const focusedAction = focusedElement?.dataset.action;
    const focusedRule = focusedElement?.dataset.rule;
    const focusedFormat = focusedElement?.dataset.format;
    const focusedValue =
      focusedElement instanceof HTMLInputElement
        ? focusedElement.value
        : undefined;
    const focusedTagName = focusedElement?.tagName;
    const focusedId = focusedElement?.id ?? "";
    const hasFile = !!state.parsedFile;
    const clipboardAvailable =
      typeof navigator !== "undefined" && !!navigator.clipboard?.writeText;
    const template = `<main class="app-layout">
      <header class="hero"><div class="hero-inner"><h1>Buff Card Analyzer</h1><p>Choose your drops, share the link, and export to Markdown or CSV.</p></div></header>
      <div class="content-stack">
        <div class="top-row">
          ${fileUpload(state.sourceName, statusBarContents(state))}
          ${hasFile ? countsPanel(state) : ""}
        </div>
        ${hasFile ? weekCalendar(state) : ""}
        ${
          hasFile
            ? `<div class="bottom-row">
          <div class="bottom-left">
            ${validationPanel(state)}
            ${exportPanel(state, clipboardAvailable)}
          </div>
          ${schedule30(state)}
        </div>`
            : ""
        }
        ${hasFile && state.copyFeedback ? `<p class="copy-feedback${state.copyFeedbackError ? " is-error" : ""}" role="status" aria-live="polite">${escapeHtml(state.copyFeedback)}</p>` : ""}
      </div>
      <footer>Privacy Statement: All processing takes place locally within your browser. There is no data transmission or server-side processing or tracking or advertisements in any form. Enjoy! <a class="github-link" href="https://github.com/aadityabhatia/buff-card-analyzer" target="_blank" rel="noopener noreferrer">Source on GitHub</a></footer>
    </main>`;
    renderInto(this, template, {
      onChange: (event) => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement)) return;
        if (target.dataset.action === "upload") {
          const file = target.files?.[0];
          if (file)
            this.dispatchEvent(
              new CustomEvent("fileselected", { detail: file }),
            );
        } else if (target.dataset.action === "rule") {
          this.state.setRule(target.dataset.rule as RuleId, target.checked);
        } else if (target.dataset.action === "selection") {
          this.state.selectMeeting(target.dataset.id ?? "", target.checked);
        } else if (target.dataset.action === "select-all") {
          this.state.selectAll(target.checked);
        } else if (target.dataset.action === "date-format") {
          if (
            target.value === "iso" ||
            target.value === "long" ||
            target.value === "short"
          )
            this.state.setDateFormat(target.value);
        }
      },
      onClick: (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const selectionButton = target.closest<HTMLButtonElement>(
          "button[data-action='selection']",
        );
        if (selectionButton) {
          const id = selectionButton.dataset.id ?? "";
          this.state.selectMeeting(
            id,
            !this.state.selection.meetingIds.has(id),
          );
          return;
        }
        const copyButton = target.closest<HTMLButtonElement>(
          "button[data-action='copy']",
        );
        if (
          (copyButton?.dataset.format === "markdown" ||
            copyButton?.dataset.format === "csv") &&
          this.state.exportRows().length
        ) {
          if (!clipboardAvailable) {
            this.state.setCopyFeedback(
              "Clipboard is unavailable on this origin. Use the download buttons instead.",
              true,
            );
            return;
          }
          const format = copyButton.dataset.format;
          const contents =
            format === "markdown"
              ? exportMarkdown(
                  this.state.exportRows(),
                  this.state.exportOptions.dateFormat,
                )
              : exportCsv(
                  this.state.exportRows(),
                  this.state.exportOptions.dateFormat,
                );
          void copyText(contents).then((ok) => {
            if (ok) {
              this.state.setCopyFeedback(`Copied to clipboard: ${format}.`);
              clearTimeout(this.copyTimer);
              this.copyTimer = window.setTimeout(() => {
                this.state.setCopyFeedback(undefined);
              }, 1500) as unknown as ReturnType<typeof setTimeout>;
            } else {
              this.state.setCopyFeedback(
                "Copy failed. Use the download buttons instead.",
                true,
              );
            }
          });
          return;
        }
        const button = target.closest<HTMLButtonElement>(
          "button[data-action='export']",
        );
        if (
          button?.dataset.format === "markdown" ||
          button?.dataset.format === "csv"
        )
          downloadExport(this.state, button.dataset.format);
      },
    });
    if (focusedTagName) {
      let replacement: HTMLElement | undefined;
      if (focusedDataId !== undefined) {
        replacement = [...this.querySelectorAll<HTMLElement>("[data-id]")].find(
          (element) =>
            element.tagName === focusedTagName &&
            element.dataset.id === focusedDataId,
        );
      } else if (focusedAction !== undefined) {
        replacement = [
          ...this.querySelectorAll<HTMLElement>("[data-action]"),
        ].find(
          (element) =>
            element.tagName === focusedTagName &&
            element.dataset.action === focusedAction &&
            element.dataset.rule === focusedRule &&
            element.dataset.format === focusedFormat &&
            (!(element instanceof HTMLInputElement) ||
              element.value === focusedValue),
        );
      } else if (focusedId) {
        const element = document.getElementById(focusedId);
        if (element instanceof HTMLElement && this.contains(element))
          replacement = element;
      }
      replacement?.focus({ preventScroll: true });
    }
  }
}

if (!customElements.get("app-shell"))
  customElements.define("app-shell", AppShell);
