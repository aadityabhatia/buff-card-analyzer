import { parseDate } from "../parse/parse-date.js";
import { compareMeetings } from "../rules/final-meeting.js";
import type { DateFormat, Meeting, ParsedFile } from "../types.js";

export const SHARE_VERSION = 1;

export interface ShareMeeting {
  i: number;
  d: string;
  t: "1" | "2";
  n: number;
  s: string;
}

export interface ShareRules {
  deanPrime: boolean;
  fridayDrop: boolean;
  finalMeeting: boolean;
}

export interface SharePayload {
  v: number;
  src: string;
  meetings: ShareMeeting[];
  selected: number[];
  rules?: ShareRules;
  fmt?: DateFormat;
}

export interface ShareHashParts {
  marker: "r" | "d";
  body: string;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeBase64Url(value: string): Uint8Array | undefined {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return undefined;
  if (value.length % 4 === 1) return undefined;
  try {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return undefined;
  }
}

export function encodeSharePayload(payload: SharePayload): string {
  return `#r${encodeBase64Url(new TextEncoder().encode(serializeSharePayload(payload)))}`;
}

export function parseShareHash(hash: string): ShareHashParts | undefined {
  const token = hash.startsWith("#share=")
    ? hash.slice("#share=".length)
    : hash.startsWith("#")
      ? hash.slice(1)
      : hash;
  const marker = token[0];
  const body = token.slice(1);
  if ((marker !== "r" && marker !== "d") || !decodeBase64Url(body))
    return undefined;
  return { marker, body };
}

export function decodeShareBody(body: string): Uint8Array | undefined {
  return decodeBase64Url(body);
}

function dateString(meeting: Meeting): string {
  const { year, month, day } = meeting.date;
  return `${String(year).padStart(4, "0")}${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`;
}

export function buildSharePayload(
  parsed: ParsedFile,
  meetings: Meeting[],
  selected: number[],
  rules: ShareRules,
  dateFormat?: DateFormat,
): SharePayload {
  const selectedInputIndices = new Set(selected);
  const canonical = meetings
    .map((meeting, inputIndex) => ({ meeting, inputIndex }))
    .sort((a, b) => compareMeetings(a.meeting, b.meeting));
  const payload: SharePayload = {
    v: SHARE_VERSION,
    src: parsed.filename,
    meetings: canonical.map(({ meeting }) => ({
      i: meeting.source.eventIndex,
      d: dateString(meeting),
      t: meeting.dayType,
      n: meeting.meetingNumber,
      s: meeting.summary,
    })),
    selected: canonical.flatMap(({ inputIndex }, canonicalIndex) =>
      selectedInputIndices.has(inputIndex) ? [canonicalIndex] : [],
    ),
    rules: {
      deanPrime: rules.deanPrime,
      fridayDrop: rules.fridayDrop,
      finalMeeting: rules.finalMeeting,
    },
  };
  if (dateFormat !== undefined) payload.fmt = dateFormat;
  return payload;
}

export function serializeSharePayload(payload: SharePayload): string {
  const serialized: SharePayload = {
    v: payload.v,
    src: payload.src,
    meetings: payload.meetings.map(({ i, d, t, n, s }) => ({ i, d, t, n, s })),
    selected: [...payload.selected],
  };
  if (payload.rules !== undefined) {
    serialized.rules = {
      deanPrime: payload.rules.deanPrime,
      fridayDrop: payload.rules.fridayDrop,
      finalMeeting: payload.rules.finalMeeting,
    };
  }
  if (payload.fmt !== undefined) serialized.fmt = payload.fmt;
  return JSON.stringify(serialized);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function isShareRules(value: unknown): value is ShareRules {
  return (
    isRecord(value) &&
    hasOnlyKeys(value, ["deanPrime", "fridayDrop", "finalMeeting"]) &&
    typeof value.deanPrime === "boolean" &&
    typeof value.fridayDrop === "boolean" &&
    typeof value.finalMeeting === "boolean"
  );
}

function isShareMeeting(value: unknown): value is ShareMeeting {
  if (!isRecord(value) || !hasOnlyKeys(value, ["i", "d", "t", "n", "s"]))
    return false;
  return (
    Number.isSafeInteger(value.i) &&
    (value.i as number) >= 0 &&
    typeof value.d === "string" &&
    /^\d{8}$/.test(value.d) &&
    parseDate(value.d) !== undefined &&
    (value.t === "1" || value.t === "2") &&
    Number.isSafeInteger(value.n) &&
    (value.n as number) >= 1 &&
    typeof value.s === "string"
  );
}

export function parseSharePayload(text: string): SharePayload | undefined {
  try {
    const value: unknown = JSON.parse(text);
    if (
      !isRecord(value) ||
      !hasOnlyKeys(value, [
        "v",
        "src",
        "meetings",
        "selected",
        "rules",
        "fmt",
      ]) ||
      value.v !== SHARE_VERSION ||
      typeof value.src !== "string" ||
      value.src.length === 0 ||
      !Array.isArray(value.meetings) ||
      !Array.isArray(value.selected)
    ) {
      return undefined;
    }

    const meetings = value.meetings;
    const selected = value.selected;
    const rules = value.rules;
    const format = value.fmt;
    if (
      !meetings.every(isShareMeeting) ||
      !selected.every(
        (index) =>
          Number.isSafeInteger(index) &&
          (index as number) >= 0 &&
          (index as number) < meetings.length,
      ) ||
      (rules !== undefined && !isShareRules(rules)) ||
      (format !== undefined &&
        format !== "iso" &&
        format !== "long" &&
        format !== "short")
    ) {
      return undefined;
    }

    const payload: SharePayload = {
      v: SHARE_VERSION,
      src: value.src,
      meetings: meetings.map((meeting) => ({
        i: meeting.i,
        d: meeting.d,
        t: meeting.t,
        n: meeting.n,
        s: meeting.s,
      })),
      selected: [...selected],
    };
    if (rules !== undefined) {
      payload.rules = {
        deanPrime: rules.deanPrime,
        fridayDrop: rules.fridayDrop,
        finalMeeting: rules.finalMeeting,
      };
    }
    if (format !== undefined) payload.fmt = format;
    return payload;
  } catch {
    return undefined;
  }
}

export function reconstructMeetings(payload: SharePayload): Meeting[] {
  return payload.meetings
    .map((meeting) => {
      const date = parseDate(`${meeting.d}T000000`)!;
      return {
        id: `${payload.src}#${meeting.i}`,
        date,
        weekday: date.weekday,
        isoWeekYear: date.isoWeekYear,
        isoWeek: date.isoWeek,
        dayType: meeting.t,
        meetingNumber: meeting.n,
        summary: meeting.s,
        rawSummary: meeting.s,
        source: { file: payload.src, eventIndex: meeting.i },
      };
    })
    .sort(compareMeetings);
}

export function reconstructParsedFile(payload: SharePayload): ParsedFile {
  return {
    filename: payload.src,
    ok: true,
    meetings: reconstructMeetings(payload),
    skipped: [],
  };
}
