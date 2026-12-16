import { DEFAULT_TIME_ZONE } from "@/i18n/config";

export const SUPPORTED_TIME_ZONES = [
  "Asia/Tehran",
  "UTC",
  "Europe/Istanbul",
  "Asia/Dubai",
  "Europe/Berlin",
  "Europe/London",
  "America/New_York",
];

export function isValidTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function getBrowserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TIME_ZONE;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

export function getTimeZoneOffsetLabel(timeZone, locale = "en") {
  try {
    const parts = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    }).formatToParts(new Date());
    return parts.find((part) => part.type === "timeZoneName")?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}
