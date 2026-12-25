export interface CivilDate {
  year: number;
  month: number;
  day: number;
  isoWeekYear: number;
  isoWeek: number;
  weekday: string;
}

export interface Meeting {
  id: string;
  date: CivilDate;
  weekday: string;
  isoWeekYear: number;
  isoWeek: number;
  dayType: "1" | "2";
  meetingNumber: number;
  summary: string;
  rawSummary: string;
  source: { file: string; eventIndex: number };
}

export type SkipReason =
  | "missing_summary"
  | "empty_summary"
  | "missing_dtstart"
  | "invalid_date"
  | "not_class_event"
  | "invalid_meeting_number";

export interface SkippedEvent {
  eventIndex: number;
  reason: SkipReason;
}

export interface ParsedFile {
  filename: string;
  ok: boolean;
  meetings: Meeting[];
  skipped: SkippedEvent[];
  error?: string;
}

export interface RuleState {
  id: "dean-prime" | "friday-drop" | "final-meeting";
  enabled: boolean;
  removed: Meeting[];
  wouldRemove: Meeting[];
}

export interface Selection {
  meetingIds: ReadonlySet<string>;
}

export interface ScheduleRow {
  meeting: number;
  day1?: Meeting;
  day2?: Meeting;
}

export interface Validation {
  day1: number;
  day2: number;
  target: number;
  warnings: string[];
  exportRowCount: number;
}

export type DateFormat = "iso" | "long" | "short";

export interface ExportOptions {
  format: "markdown" | "csv";
  dateFormat: DateFormat;
  fileNameBase: string;
}

export interface RuleApplication {
  meetings: Meeting[];
  rules: RuleState[];
  filtered: string[];
  defaultSelection: string[];
}
