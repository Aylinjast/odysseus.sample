"use client";

import { useTranslations } from "next-intl";
import { usePreferences } from "@/context/PreferencesContext";
import { useToast } from "@/context/ToastContext";
import { SegmentedControl } from "./FormControls";

// Live language switcher inside Settings. Never forces a page reload or drops form state.
export default function LanguageSelector() {
  const t = useTranslations("settings");
  const { locale, updatePreference } = usePreferences();
  const { showToast } = useToast();

  const handleChange = async (nextLocale) => {
    if (nextLocale === locale) return;
    await updatePreference("locale", nextLocale);
    showToast(t("preferencesSaved"));
  };

  return (
    <SegmentedControl
      ariaLabel={t("language")}
      value={locale}
      onChange={handleChange}
      options={[
        { value: "fa", label: t("persian") },
        { value: "en", label: t("english") },
      ]}
    />
  );
}
