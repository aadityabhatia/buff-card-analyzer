import type {
  ExportOptions,
  Meeting,
  ParsedFile,
  RuleApplication,
  RuleState,
  Selection,
  Validation,
  ScheduleRow,
} from "../core/types.js";
import { applyRules, type RuleOptions } from "../core/rules/apply-rules.js";
import {
  buildExportRows,
  buildScheduleRows,
} from "../core/selection/schedule.js";
import {
  createSelection,
  toggleSelection,
} from "../core/selection/selection.js";
import { validateSelection } from "../core/selection/validation.js";
import {
  buildSharePayload,
  reconstructParsedFile,
  type SharePayload,
} from "../core/share/share-url.js";

export type RuleId = RuleState["id"];

const RULE_OPTION: Record<RuleId, keyof RuleOptions> = {
  "dean-prime": "deanPrime",
  "friday-drop": "fridayDrop",
  "final-meeting": "finalMeeting",
};

export class AppState extends EventTarget {
  sourceName = "";
  statusMessage?: string;
  copyFeedback?: string;
  copyFeedbackError = false;
  parsedFile: ParsedFile | undefined;
  rules: RuleState[] = [];
  selection: Selection = createSelection();
  exportOptions: ExportOptions = {
    format: "markdown",
    dateFormat: "iso",
    fileNameBase: "",
  };
  private ruleOptions: RuleOptions = {};
  private application: RuleApplication = {
    meetings: [],
    rules: [],
    filtered: [],
    defaultSelection: [],
  };
  private filteredIdsValue: Set<string> = new Set();

  loadFile(parsed: ParsedFile): void {
    this.sourceName = parsed.filename;
    this.parsedFile = parsed;
    this.exportOptions = {
      ...this.exportOptions,
      fileNameBase: parsed.filename,
    };
    this.ruleOptions = {};
    this.recompute(true);
  }

  loadShare(payload: SharePayload): void {
    this.loadFile(reconstructParsedFile(payload));
    if (payload.rules) this.setRules(payload.rules);
    if (payload.fmt) this.setDateFormat(payload.fmt);
    this.selection = createSelection(
      payload.selected.flatMap((index) => {
        const meeting = this.meetings()[index];
        return meeting ? [meeting.id] : [];
      }),
    );
    this.changed();
  }

  setStatusMessage(message: string): void {
    this.statusMessage = message;
    this.changed();
  }

  clearStatusMessage(): void {
    this.statusMessage = undefined;
    this.changed();
  }

  setCopyFeedback(message?: string, isError?: boolean): void {
    this.copyFeedback = message;
    this.copyFeedbackError = message === undefined ? false : isError === true;
    this.changed();
  }

  setRule(id: RuleId, enabled: boolean): void {
    this.ruleOptions = { ...this.ruleOptions, [RULE_OPTION[id]]: enabled };
    this.recompute(false);
  }

  setRules(options: RuleOptions): void {
    this.ruleOptions = { ...this.ruleOptions, ...options };
    this.recompute(false);
  }

  selectMeeting(id: string, selected: boolean): void {
    this.selection = toggleSelection(this.selection, id, selected);
    this.changed();
  }

  selectAll(selected: boolean): void {
    this.selection = createSelection(
      selected ? this.meetings().map(({ id }) => id) : [],
    );
    this.changed();
  }

  setDateFormat(dateFormat: ExportOptions["dateFormat"]): void {
    this.exportOptions = { ...this.exportOptions, dateFormat };
    this.changed();
  }

  setExportFormat(format: ExportOptions["format"]): void {
    this.exportOptions = { ...this.exportOptions, format };
    this.changed();
  }

  meetings(): Meeting[] {
    return this.application.meetings;
  }

  filteredIds(): ReadonlySet<string> {
    return this.filteredIdsValue;
  }

  isFiltered(id: string): boolean {
    return this.filteredIdsValue.has(id);
  }

  counts(): {
    found: number;
    skipped: number;
    day1: number;
    day2: number;
    selectedDay1: number;
    selectedDay2: number;
    filteredDay1: number;
    filteredDay2: number;
    exportRows: number;
  } {
    const meetings = this.meetings();
    const selected = meetings.filter(({ id }) =>
      this.selection.meetingIds.has(id),
    );
    const filtered = meetings.filter(({ id }) => this.filteredIdsValue.has(id));
    const countType = (rows: readonly Meeting[], dayType: "1" | "2") =>
      rows.filter(({ dayType: type }) => type === dayType).length;
    const validation = this.validation();
    return {
      found: this.parsedFile?.meetings.length ?? 0,
      skipped: this.parsedFile?.skipped.length ?? 0,
      day1: countType(meetings, "1"),
      day2: countType(meetings, "2"),
      selectedDay1: countType(selected, "1"),
      selectedDay2: countType(selected, "2"),
      filteredDay1: countType(filtered, "1"),
      filteredDay2: countType(filtered, "2"),
      exportRows: validation.exportRowCount,
    };
  }

  schedule(): ScheduleRow[] {
    return buildScheduleRows(this.meetings(), this.selection, 30);
  }

  exportRows(): ScheduleRow[] {
    return buildExportRows(this.meetings(), this.selection);
  }

  validation(): Validation {
    return validateSelection(this.meetings(), this.selection);
  }

  ruleStates(): readonly RuleState[] {
    return this.rules;
  }

  sharePayload(): SharePayload | undefined {
    if (!this.parsedFile) return undefined;
    const meetings = this.meetings();
    const selected = meetings.flatMap((meeting, index) =>
      this.selection.meetingIds.has(meeting.id) ? [index] : [],
    );
    const enabled = new Map(
      this.ruleStates().map(({ id, enabled: isEnabled }) => [id, isEnabled]),
    );
    return buildSharePayload(
      this.parsedFile,
      meetings,
      selected,
      {
        deanPrime: enabled.get("dean-prime") ?? true,
        fridayDrop: enabled.get("friday-drop") ?? true,
        finalMeeting: enabled.get("final-meeting") ?? true,
      },
      this.exportOptions.dateFormat,
    );
  }

  private recompute(initial: boolean): void {
    this.application = applyRules(
      this.parsedFile?.meetings ?? [],
      this.ruleOptions,
    );
    this.rules = this.application.rules;
    const newSet = new Set(this.application.filtered);
    if (initial) {
      this.selection = createSelection(this.application.defaultSelection);
    } else {
      const ids = new Set(this.selection.meetingIds);
      for (const id of this.filteredIdsValue) {
        if (!newSet.has(id)) ids.add(id);
      }
      for (const id of newSet) {
        if (!this.filteredIdsValue.has(id)) ids.delete(id);
      }
      this.selection = createSelection(ids);
    }
    this.filteredIdsValue = newSet;
    this.changed();
  }

  private changed(): void {
    this.dispatchEvent(new Event("statechange"));
  }
}
