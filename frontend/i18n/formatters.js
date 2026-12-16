// Locale-aware Intl formatters supporting fa-IR, en-US, and tr-TR, Jalali/Gregorian calendars, and Tehran timezone.
import { DEFAULT_CALENDAR, DEFAULT_TIME_ZONE, getLocaleTag, resolveLocale } from "./config";

function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const str = String(value);
  // Civil ISO date "YYYY-MM-DD" parsed as UTC midnight to prevent off-by-one shifts
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const d = new Date(`${str}T00:00:00.000Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function calendarTag(locale, calendar = DEFAULT_CALENDAR) {
  const base = getLocaleTag(locale);
  const cal = calendar === "persian" ? "persian" : "gregory";
  return `${base}-u-ca-${cal}`;
}

export function formatNumber(value, locale = "fa", options = {}) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  try {
    return new Intl.NumberFormat(getLocaleTag(locale), options).format(num);
  } catch {
    return String(num);
  }
}

export function formatPercent(value, locale = "fa", options = {}) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  try {
    return new Intl.NumberFormat(getLocaleTag(locale), {
      style: "percent",
      maximumFractionDigits: 0,
      ...options,
    }).format(num);
  } catch {
    return `${Math.round(num * 100)}%`;
  }
}

export function formatCurrency(value, locale = "fa", currency = "IRR", options = {}) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  try {
    return new Intl.NumberFormat(getLocaleTag(locale), {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
      ...options,
    }).format(num);
  } catch {
    return `${num} ${currency}`;
  }
}

// Converts stored Rial (IRR) amount to Toman (IRR / 10) for display.
export function formatToman(rialValue, locale = "fa") {
  const num = Number(rialValue);
  if (!Number.isFinite(num)) return "";
  const toman = Math.round(num / 10);
  const loc = resolveLocale(locale);
  const unit = loc === "fa" ? "تومان" : loc === "tr" ? "Tümen" : "Toman";
  return `${formatNumber(toman, loc)} ${unit}`;
}

export function formatDate(value, locale = "fa", options = {}) {
  const date = toDate(value);
  if (!date) return "";
  const { calendar = DEFAULT_CALENDAR, timeZone = DEFAULT_TIME_ZONE, ...rest } = options;
  const intlOptions =
    Object.keys(rest).length > 0
      ? { timeZone, ...rest }
      : { timeZone, year: "numeric", month: "short", day: "numeric" };
  try {
    return new Intl.DateTimeFormat(calendarTag(locale, calendar), intlOptions).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatDateTime(value, locale = "fa", options = {}) {
  const date = toDate(value);
  if (!date) return "";
  const { calendar = DEFAULT_CALENDAR, timeZone = DEFAULT_TIME_ZONE, ...rest } = options;
  try {
    return new Intl.DateTimeFormat(calendarTag(locale, calendar), {
      timeZone,
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      ...rest,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function formatTime(value, locale = "fa", options = {}) {
  const date = toDate(value);
  if (!date) return "";
  const { timeZone = DEFAULT_TIME_ZONE, ...rest } = options;
  try {
    return new Intl.DateTimeFormat(getLocaleTag(locale), {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      ...rest,
    }).format(date);
  } catch {
    return "";
  }
}

export function formatRelativeTime(value, locale = "fa") {
  const date = toDate(value);
  if (!date) return "";
  const diffSec = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat(getLocaleTag(locale), { numeric: "auto" });

  if (abs < 60) return rtf.format(diffSec, "second");
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
  const diffHour = Math.round(diffMin / 60);
  if (Math.abs(diffHour) < 24) return rtf.format(diffHour, "hour");
  const diffDay = Math.round(diffHour / 24);
  if (Math.abs(diffDay) < 30) return rtf.format(diffDay, "day");
  const diffMonth = Math.round(diffDay / 30);
  if (Math.abs(diffMonth) < 12) return rtf.format(diffMonth, "month");
  return rtf.format(Math.round(diffMonth / 12), "year");
}

export function getDateParts(value, locale = "fa", options = {}) {
  const date = toDate(value);
  if (!date) return {};
  const { calendar = DEFAULT_CALENDAR, timeZone = DEFAULT_TIME_ZONE, ...rest } = options;
  try {
    const parts = new Intl.DateTimeFormat(calendarTag(locale, calendar), {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      ...rest,
    }).formatToParts(date);
    return Object.fromEntries(parts.map((p) => [p.type, p.value]));
  } catch {
    return {};
  }
}

export { isValidTimeZone } from "./config";
