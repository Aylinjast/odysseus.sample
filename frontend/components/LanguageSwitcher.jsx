"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { LOCALE_OPTIONS } from "@/i18n/config";
import { useAppLocale } from "@/i18n/I18nProvider";
import { usePreferences } from "@/context/PreferencesContext";
import { useClickOutside } from "@/hooks/useClickOutside";
import Button from "./Button";
import Icon from "./Icon";

// Compact 3-language dropdown button (Persian / English / Turkish) with RTL/LTR logical popover.
export default function LanguageSwitcher({ onOpenChange }) {
  const tHeader = useTranslations("header");
  const tCommon = useTranslations("common");
  const { locale, dir, setLocale } = useAppLocale();
  const { updatePreference } = usePreferences();

  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const closeMenu = () => {
    setOpen(false);
    onOpenChange?.(false);
  };

  useClickOutside(containerRef, closeMenu, open);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeMenu();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const activeOption = LOCALE_OPTIONS.find((item) => item.code === locale) ?? LOCALE_OPTIONS[0];

  // Switches active language immediately and persists it to user preferences.
  const handleSelect = (code) => {
    if (code !== locale) {
      setLocale(code);
      updatePreference?.("locale", code);
    }
    closeMenu();
  };

  return (
    <div className="app-header__anchor lang-switcher" ref={containerRef}>
      <Button
        variant="ghost"
        size="sm"
        className="lang-switcher__trigger"
        aria-label={tHeader("language")}
        aria-expanded={open}
        aria-haspopup="menu"
        title={tHeader("language")}
        onClick={() => {
          const next = !open;
          setOpen(next);
          onOpenChange?.(next);
        }}
      >
        <Icon name="globe" />
        <span className="lang-switcher__code ltr-isolate">{activeOption.shortLabel}</span>
      </Button>

      {open && (
        <div className="popover popover--below-end lang-switcher__menu" dir={dir} role="menu">
          <div className="popover__header">
            <span>{tHeader("language")}</span>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label={tCommon("close")}
              onClick={closeMenu}
            >
              <Icon name="close" />
            </Button>
          </div>
          <div className="menu-separator" />
          {LOCALE_OPTIONS.map((opt) => {
            const active = opt.code === locale;
            return (
              <button
                key={opt.code}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`menu-item ${active ? "menu-item--active" : ""}`}
                onClick={() => handleSelect(opt.code)}
              >
                <span className="lang-switcher__badge ltr-isolate">{opt.shortLabel}</span>
                <span className="truncate" style={{ flex: 1, textAlign: "start" }}>
                  {opt.label}
                </span>
                {active && <Icon name="checkMark" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
