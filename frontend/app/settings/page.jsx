"use client";

import { useTranslations } from "next-intl";
import { LOCALE_OPTIONS } from "@/i18n/config";
import { useAppLocale } from "@/i18n/I18nProvider";
import { usePreferences } from "@/context/PreferencesContext";
import { useToast } from "@/context/ToastContext";
import { SegmentedControl } from "@/components/FormControls";

// Settings page: centralized 3-language selector (FA/EN/TR), light/dark theme, and calendar system.
export default function SettingsPage() {
  const t = useTranslations();
  const { locale, setLocale } = useAppLocale();
  const { theme, calendar, updatePreference } = usePreferences();
  const { showToast } = useToast();

  // Switches active UI language immediately and persists it to user preferences.
  const handleLanguageChange = (nextLocale) => {
    if (nextLocale === locale) return;
    setLocale(nextLocale);
    Promise.resolve(updatePreference?.("locale", nextLocale)).catch(() => {});
    showToast(t("settings.saved"));
  };

  // Switches light/dark theme preference.
  const handleThemeChange = (nextTheme) => {
    if (nextTheme === theme) return;
    Promise.resolve(updatePreference?.("theme", nextTheme)).catch(() => {});
    showToast(t("settings.saved"));
  };

  // Switches Jalali/Gregorian calendar preference.
  const handleCalendarChange = (nextCalendar) => {
    if (nextCalendar === calendar) return;
    Promise.resolve(updatePreference?.("calendar", nextCalendar)).catch(() => {});
    showToast(t("settings.saved"));
  };

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">{t("settings.title")}</h1>
          <p className="page__subtitle">{t("settings.subtitle")}</p>
        </div>
      </div>

      <section className="card">
        <div className="card__body vertical-stack" style={{ gap: 20 }}>
          <div className="member-row">
            <div>
              <strong>{t("settings.language")}</strong>
              <p className="text-secondary" style={{ fontSize: 13 }}>
                {t("settings.languageDesc")}
              </p>
            </div>
            <SegmentedControl
              ariaLabel={t("settings.language")}
              value={locale}
              onChange={handleLanguageChange}
              options={LOCALE_OPTIONS.map((opt) => ({ value: opt.code, label: opt.label }))}
            />
          </div>

          <div className="member-row">
            <div>
              <strong>{t("settings.theme")}</strong>
              <p className="text-secondary" style={{ fontSize: 13 }}>
                {t("settings.themeDesc")}
              </p>
            </div>
            <SegmentedControl
              ariaLabel={t("settings.theme")}
              value={theme}
              onChange={handleThemeChange}
              options={[
                { value: "light", label: t("navigation.lightMode") },
                { value: "dark", label: t("navigation.darkMode") },
              ]}
            />
          </div>

          <div className="member-row">
            <div>
              <strong>{t("settings.calendar")}</strong>
              <p className="text-secondary" style={{ fontSize: 13 }}>
                {t("settings.calendarDesc")}
              </p>
            </div>
            <SegmentedControl
              ariaLabel={t("settings.calendar")}
              value={calendar}
              onChange={handleCalendarChange}
              options={[
                { value: "persian", label: t("settings.calendarPersian") },
                { value: "gregorian", label: t("settings.calendarGregorian") },
              ]}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
