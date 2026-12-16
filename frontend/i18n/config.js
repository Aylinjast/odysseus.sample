// Centralized locale, calendar, and timezone configuration for Persian (RTL), English (LTR), and Turkish (LTR).

export const LOCALES = ["fa", "en", "tr"];
export const SUPPORTED_LOCALES = LOCALES;
export const DEFAULT_LOCALE = "fa";
export const RTL_LOCALES = ["fa"];

export const CALENDAR_SYSTEMS = ["persian", "gregorian"];
export const CALENDARS = CALENDAR_SYSTEMS;
export const DEFAULT_CALENDAR = "persian";

export const DEFAULT_TIME_ZONE = "Asia/Tehran";
export const TIME_ZONES = [
  "Asia/Tehran",
  "Europe/Istanbul",
  "UTC",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
];

export const LOCALE_STORAGE_KEY = "odysseus.locale";
export const LOCALE_COOKIE_KEY = "odysseus_locale";

export const LOCALE_OPTIONS = [
  { code: "fa", label: "فارسی", shortLabel: "FA", bcp47: "fa-IR", dir: "rtl" },
  { code: "en", label: "English", shortLabel: "EN", bcp47: "en-US", dir: "ltr" },
  { code: "tr", label: "Türkçe", shortLabel: "TR", bcp47: "tr-TR", dir: "ltr" },
];

export const LOCALE_META = Object.fromEntries(LOCALE_OPTIONS.map((opt) => [opt.code, opt]));

export const LOCALE_BCP47 = {
  fa: "fa-IR",
  en: "en-US",
  tr: "tr-TR",
};

// Returns true only if value is one of the supported locale codes ("fa", "en", "tr").
export function isSupportedLocale(value) {
  return typeof value === "string" && LOCALES.includes(value);
}

// Safely normalizes any locale input to a supported locale code.
export function resolveLocale(value) {
  const normalized = String(value ?? "").trim().toLowerCase().split("-")[0];
  return LOCALES.includes(normalized) ? normalized : DEFAULT_LOCALE;
}

// Returns "rtl" for Persian and "ltr" for English and Turkish.
export function getDirection(locale) {
  return RTL_LOCALES.includes(resolveLocale(locale)) ? "rtl" : "ltr";
}

// Returns true when the resolved locale is right-to-left.
export function isRtl(locale) {
  return getDirection(locale) === "rtl";
}

export const isRTL = isRtl;

// Maps app locale code to a standard BCP 47 tag for Intl formatters.
export function getLocaleTag(locale) {
  return LOCALE_BCP47[resolveLocale(locale)] || "fa-IR";
}

// Returns true when value is a supported calendar system ("persian" or "gregorian").
export function isSupportedCalendar(value) {
  return typeof value === "string" && CALENDAR_SYSTEMS.includes(value);
}

// Validates an IANA time zone identifier defensively across browsers.
export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== "string" || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}
