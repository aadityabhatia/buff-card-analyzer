export interface ClassifiedSummary {
  dayType: "1" | "2";
  meetingNumber: number;
  summary: string;
}

export function normalizeSummary(value: string): string {
  return value.replace(/\s*\\;\s*/g, " - ");
}

export function classifySummary(value: string): ClassifiedSummary | undefined {
  const normalized = normalizeSummary(value);
  const match = /^([12])-\s*(\d+)(?:\s+|$)([\s\S]*)$/.exec(normalized);
  if (!match) return undefined;
  const summary = match[3]!.trim();
  if (!summary) return undefined;
  return {
    dayType: match[1] as "1" | "2",
    meetingNumber: Number(match[2]),
    summary,
  };
}
