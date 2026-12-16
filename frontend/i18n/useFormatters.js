"use client";

import { useMemo } from "react";
import { useAppLocale } from "./I18nProvider";
import { usePreferences } from "@/context/PreferencesContext";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatTime,
  formatToman,
  getDateParts,
} from "./formatters";

// Formatters pre-bound to the active locale, calendar system and time zone.
export function useFormatters() {
  const { locale } = useAppLocale();
  const { calendar, timeZone } = usePreferences();

  return useMemo(
    () => ({
      locale,
      calendar,
      timeZone,
      number: (value, options) => formatNumber(value, locale, options),
      percent: (value, options) => formatPercent(value, locale, options),
      currency: (value, currency, options) => formatCurrency(value, locale, currency, options),
      toman: (rialValue) => formatToman(rialValue, locale),
      date: (value, options) => formatDate(value, locale, { calendar, timeZone, ...options }),
      dateTime: (value, options) => formatDateTime(value, locale, { calendar, timeZone, ...options }),
      time: (value, options) => formatTime(value, locale, { timeZone, ...options }),
      relative: (value) => formatRelativeTime(value, locale),
      dateKey: (iso, options) => formatDate(iso, locale, { calendar, timeZone: "UTC", ...options }),
      dateKeyParts: (iso, options) => getDateParts(iso, locale, { calendar, timeZone: "UTC", ...options }),
    }),
    [locale, calendar, timeZone]
  );
}
