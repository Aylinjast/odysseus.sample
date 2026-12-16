// Calendar-system-agnostic date helpers.
// Convention: every stored date is a Gregorian ISO string "YYYY-MM-DD" (the "civil date key").
// Jalali vs Gregorian only affects navigation/grid building and DISPLAY, never stored values.

import { DEFAULT_TIME_ZONE } from "@/i18n/config";
import { gregorianToJalali, jalaliMonthLength, jalaliToGregorian } from "./jalali";

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (value, length = 2) => String(value).padStart(length, "0");

export function parseIso(iso) {
  const match = typeof iso === "string" ? ISO_RE.exec(iso) : null;
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

export function toIso(year, month, day) {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

export function isValidIso(iso) {
  const parts = parseIso(iso);
  if (!parts) return false;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return (
    date.getUTCFullYear() === parts.year &&
    date.getUTCMonth() === parts.month - 1 &&
    date.getUTCDate() === parts.day
  );
}

export function isoToDate(iso) {
  const parts = parseIso(iso);
  if (!parts) return null;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

export function dateToIso(date) {
  return toIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export function getTodayIso(timeZone = DEFAULT_TIME_ZONE) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDays(iso, amount) {
  const date = isoToDate(iso);
  date.setUTCDate(date.getUTCDate() + amount);
  return dateToIso(date);
}

export function getWeekday(iso) {
  return isoToDate(iso).getUTCDay();
}

export function compareIso(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function getCalendarParts(iso, calendar) {
  const { year, month, day } = parseIso(iso);
  if (calendar === "persian") return gregorianToJalali(year, month, day);
  return { year, month, day };
}

export function fromCalendarParts(calendar, { year, month, day }) {
  if (calendar === "persian") {
    const g = jalaliToGregorian(year, month, day);
    return toIso(g.year, g.month, g.day);
  }
  return toIso(year, month, day);
}

export function getMonthLength(calendar, year, month) {
  if (calendar === "persian") return jalaliMonthLength(year, month);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function startOfMonth(iso, calendar) {
  const { year, month } = getCalendarParts(iso, calendar);
  return fromCalendarParts(calendar, { year, month, day: 1 });
}

export function addMonths(iso, amount, calendar) {
  const { year, month, day } = getCalendarParts(iso, calendar);
  const total = year * 12 + (month - 1) + amount;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12 + 1;
  const nextDay = Math.min(day, getMonthLength(calendar, nextYear, nextMonth));
  return fromCalendarParts(calendar, { year: nextYear, month: nextMonth, day: nextDay });
}

export function getWeekStart(calendar) {
  return calendar === "persian" ? 6 : 1;
}

export function isWeekend(iso, calendar) {
  const weekday = getWeekday(iso);
  return calendar === "persian" ? weekday === 5 : weekday === 0 || weekday === 6;
}

export function getMonthGrid(iso, calendar, weekStart = getWeekStart(calendar)) {
  const { year, month } = getCalendarParts(iso, calendar);
  const first = fromCalendarParts(calendar, { year, month, day: 1 });
  const length = getMonthLength(calendar, year, month);
  const offset = (getWeekday(first) - weekStart + 7) % 7;
  const totalCells = Math.ceil((offset + length) / 7) * 7;
  const gridStart = addDays(first, -offset);

  return Array.from({ length: totalCells }, (_, index) => {
    const cellIso = addDays(gridStart, index);
    const cellParts = getCalendarParts(cellIso, calendar);
    return {
      iso: cellIso,
      day: cellParts.day,
      inMonth: cellParts.year === year && cellParts.month === month,
    };
  });
}

export function getWeekDays(iso, calendar, weekStart = getWeekStart(calendar)) {
  const offset = (getWeekday(iso) - weekStart + 7) % 7;
  const start = addDays(iso, -offset);
  return Array.from({ length: 7 }, (_, index) => {
    const cellIso = addDays(start, index);
    return { iso: cellIso, day: getCalendarParts(cellIso, calendar).day, inMonth: true };
  });
}

export function getWeekdayNames(locale, weekStart, style = "short") {
  const tag = locale === "fa" ? "fa-IR" : "en-US";
  const formatter = new Intl.DateTimeFormat(tag, { weekday: style, timeZone: "UTC" });
  return Array.from({ length: 7 }, (_, index) => {
    const weekday = (weekStart + index) % 7;
    return formatter.format(new Date(Date.UTC(2024, 0, 7 + weekday)));
  });
}
