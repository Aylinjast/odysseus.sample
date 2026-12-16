import { LOCALE_COOKIE_KEY, LOCALE_STORAGE_KEY } from "@/i18n/config";

export const STORAGE_KEYS = Object.freeze({
  locale: LOCALE_STORAGE_KEY,
  theme: "odysseus.theme",
  calendar: "odysseus.calendar",
  timeZone: "odysseus.timeZone",
  session: "odysseus.session",
  token: "odysseus.token",
  sidebarCollapsed: "odysseus.sidebarCollapsed",
  taskyPosition: "odysseus.taskyPosition",
  mockDb: "odysseus.mock.db.v1",
});

export const THEME_COOKIE_KEY = "odysseus_theme";
export { LOCALE_COOKIE_KEY };
