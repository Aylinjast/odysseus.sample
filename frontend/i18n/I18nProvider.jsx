"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import {
  LOCALE_STORAGE_KEY,
  DEFAULT_LOCALE,
  DEFAULT_TIME_ZONE,
  LOCALE_COOKIE_KEY,
  getDirection,
  resolveLocale,
} from "./config";
import { getMessages } from "./messages";
import { setCookie, writeStorage } from "@/utils/storage";

const LocaleContext = createContext(null);

function handleIntlError(error) {
  if (process.env.NODE_ENV !== "production") console.error(error);
}

function getMessageFallback({ namespace, key }) {
  return namespace ? `${namespace}.${key}` : key;
}

// Owns the UI language. Switching only swaps the message dictionary and <html lang/dir>:
// no navigation, no reload, so the current route and unsaved form state are untouched.
export function I18nProvider({ initialLocale = DEFAULT_LOCALE, children }) {
  const [locale, setLocaleState] = useState(resolveLocale(initialLocale));
  const dir = getDirection(locale);
  const messages = useMemo(() => getMessages(locale), [locale]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = dir;
  }, [locale, dir]);

  const setLocale = useCallback((next) => {
    const resolved = resolveLocale(next);
    setLocaleState(resolved);
    writeStorage(LOCALE_STORAGE_KEY, resolved);
    setCookie(LOCALE_COOKIE_KEY, resolved);
  }, []);

  const value = useMemo(() => ({ locale, dir, setLocale }), [locale, dir, setLocale]);

  return (
    <LocaleContext.Provider value={value}>
      <NextIntlClientProvider
        locale={locale}
        messages={messages}
        timeZone={DEFAULT_TIME_ZONE}
        onError={handleIntlError}
        getMessageFallback={getMessageFallback}
      >
        {children}
      </NextIntlClientProvider>
    </LocaleContext.Provider>
  );
}

export function useAppLocale() {
  const context = useContext(LocaleContext);
  if (!context) throw new Error("useAppLocale must be used inside <I18nProvider>");
  return context;
}
