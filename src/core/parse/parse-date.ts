import type { CivilDate } from "../types.js";

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function daysFromCivil(year: number, month: number, day: number): number {
  const adjustedYear = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(adjustedYear / 400);
  const yearOfEra = adjustedYear - era * 400;
  const adjustedMonth = month + (month > 2 ? -3 : 9);
  const dayOfYear = Math.floor((153 * adjustedMonth + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 +
    Math.floor(yearOfEra / 4) -
    Math.floor(yearOfEra / 100) +
    dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

function civilFromDays(days: number): {
  year: number;
  month: number;
  day: number;
} {
  const shifted = days + 719468;
  const era = Math.floor(shifted / 146097);
  const dayOfEra = shifted - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36524) -
      Math.floor(dayOfEra / 146096)) /
      365,
  );
  let year = yearOfEra + era * 400;
  const dayOfYear =
    dayOfEra -
    (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthPrime = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * monthPrime + 2) / 5) + 1;
  const month = monthPrime + (monthPrime < 10 ? 3 : -9);
  year += month <= 2 ? 1 : 0;
  return { year, month, day };
}

function weekdayNumber(days: number): number {
  return ((((days + 3) % 7) + 7) % 7) + 1;
}

export function isoWeekMonday(isoWeekYear: number, isoWeek: number): CivilDate {
  const jan4 = daysFromCivil(isoWeekYear, 1, 4);
  const week1Monday = jan4 - (weekdayNumber(jan4) - 1);
  const { year, month, day } = civilFromDays(week1Monday + 7 * (isoWeek - 1));
  return {
    year,
    month,
    day,
    isoWeekYear,
    isoWeek,
    weekday: WEEKDAYS[0]!,
  };
}

export function parseDate(value: string): CivilDate | undefined {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T\d{6}Z?)?$/.exec(value.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const days = daysFromCivil(year, month, day);
  const roundTrip = civilFromDays(days);
  if (
    roundTrip.year !== year ||
    roundTrip.month !== month ||
    roundTrip.day !== day
  )
    return undefined;

  const weekday = weekdayNumber(days);
  const thursday = civilFromDays(days + (4 - weekday));
  const isoWeekYear = thursday.year;
  const jan4 = daysFromCivil(isoWeekYear, 1, 4);
  const firstMonday = jan4 - (weekdayNumber(jan4) - 1);
  const isoWeek = Math.floor((days - firstMonday) / 7) + 1;

  return {
    year,
    month,
    day,
    isoWeekYear,
    isoWeek,
    weekday: WEEKDAYS[weekday - 1]!,
  };
}

export function compareCivilDates(a: CivilDate, b: CivilDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}
