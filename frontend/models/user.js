import { DEFAULT_CALENDAR, DEFAULT_LOCALE, DEFAULT_TIME_ZONE } from "@/i18n/config";
import { DEFAULT_THEME, PERSONAL_WORKSPACE_ID } from "./constants";

export const PROFILE_FIELDS = [
  "firstName",
  "lastName",
  "displayName",
  "phone",
  "jobTitle",
  "bio",
  "avatarUrl",
  "onboardingCompleted",
];

export const PREFERENCE_KEYS = ["locale", "theme", "calendar", "timeZone", "lastWorkspaceId"];

export const DEFAULT_PREFERENCES = Object.freeze({
  locale: DEFAULT_LOCALE,
  theme: DEFAULT_THEME,
  calendar: DEFAULT_CALENDAR,
  timeZone: DEFAULT_TIME_ZONE,
  lastWorkspaceId: PERSONAL_WORKSPACE_ID,
});

export function normalizeUser(raw) {
  if (!raw) return null;
  return {
    id: raw.id,
    email: raw.email ?? "",
    firstName: raw.firstName ?? "",
    lastName: raw.lastName ?? "",
    displayName: raw.displayName ?? "",
    phone: raw.phone ?? "",
    jobTitle: raw.jobTitle ?? "",
    bio: raw.bio ?? "",
    avatarUrl: raw.avatarUrl ?? null,
    onboardingCompleted: Boolean(raw.onboardingCompleted),
    preferences: { ...DEFAULT_PREFERENCES, ...(raw.preferences ?? {}) },
  };
}
