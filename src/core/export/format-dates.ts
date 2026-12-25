import type { CivilDate, DateFormat } from "../types.js";

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function formatDate(
  date: CivilDate,
  format: DateFormat = "iso",
): string {
  if (format === "long") {
    return `${date.weekday}, ${MONTHS[date.month - 1]} ${date.day}, ${date.year}`;
  }
  if (format === "short") {
    return `${date.weekday.slice(0, 3)} ${String(date.day).padStart(2, "0")}${MONTHS[date.month - 1]!.slice(0, 3).toUpperCase()}`;
  }
  return `${String(date.year).padStart(4, "0")}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

export { WEEKDAYS, MONTHS };
