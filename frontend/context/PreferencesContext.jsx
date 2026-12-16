"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CALENDAR_SYSTEMS, DEFAULT_CALENDAR, DEFAULT_TIME_ZONE, isSupportedLocale } from "@/i18n/config";
import { useAppLocale } from "@/i18n/I18nProvider";
import { DEFAULT_THEME, THEMES } from "@/models/constants";
import { useAuth } from "@/context/AuthContext";
import { readStorage, setCookie, writeStorage } from "@/utils/storage";
import { STORAGE_KEYS, THEME_COOKIE_KEY } from "@/utils/storageKeys";
import { isValidTimeZone } from "@/utils/timezone";

const PreferencesContext = createContext(null);
const SYNCED_KEYS = ["locale", "theme", "calendar", "timeZone"];

function isValidPreference(key, value) {
  switch (key) {
    case "locale":
      return isSupportedLocale(value);
    case "theme":
      return THEMES.includes(value);
    case "calendar":
      return CALENDAR_SYSTEMS.includes(value);
    case "timeZone":
      return typeof value === "string" && isValidTimeZone(value);
    default:
      return false;
  }
}

export function PreferencesProvider({ initialTheme = DEFAULT_THEME, children }) {
  const { user, savePreferences } = useAuth();
  const { locale, setLocale } = useAppLocale();
  const [theme, setThemeState] = useState(THEMES.includes(initialTheme) ? initialTheme : DEFAULT_THEME);
  const [calendar, setCalendarState] = useState(DEFAULT_CALENDAR);
  const [timeZone, setTimeZoneState] = useState(DEFAULT_TIME_ZONE);
  const syncedUserId = useRef(null);

  useEffect(() => {
    const storedCalendar = readStorage(STORAGE_KEYS.calendar);
    if (isValidPreference("calendar", storedCalendar)) setCalendarState(storedCalendar);
    const storedTimeZone = readStorage(STORAGE_KEYS.timeZone);
    if (isValidPreference("timeZone", storedTimeZone)) setTimeZoneState(storedTimeZone);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const applyLocal = useCallback(
    (key, value) => {
      switch (key) {
        case "locale":
          setLocale(value);
          break;
        case "theme":
          setThemeState(value);
          writeStorage(STORAGE_KEYS.theme, value);
          setCookie(THEME_COOKIE_KEY, value);
          break;
        case "calendar":
          setCalendarState(value);
          writeStorage(STORAGE_KEYS.calendar, value);
          break;
        case "timeZone":
          setTimeZoneState(value);
          writeStorage(STORAGE_KEYS.timeZone, value);
          break;
        default:
          break;
      }
    },
    [setLocale]
  );

  useEffect(() => {
    if (!user) {
      syncedUserId.current = null;
      return;
    }
    if (syncedUserId.current === user.id) return;
    syncedUserId.current = user.id;
    SYNCED_KEYS.forEach((key) => {
      const value = user.preferences?.[key];
      if (isValidPreference(key, value)) applyLocal(key, value);
    });
  }, [user, applyLocal]);

  const updatePreference = useCallback(
    async (key, value) => {
      if (!isValidPreference(key, value)) return;
      applyLocal(key, value);
      if (user) await savePreferences({ [key]: value });
    },
    [applyLocal, user, savePreferences]
  );

  const value = useMemo(
    () => ({
      theme,
      calendar,
      timeZone,
      locale,
      updatePreference,
      snapshot: { locale, theme, calendar, timeZone },
    }),
    [theme, calendar, timeZone, locale, updatePreference]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error("usePreferences must be used inside <PreferencesProvider>");
  return context;
}
