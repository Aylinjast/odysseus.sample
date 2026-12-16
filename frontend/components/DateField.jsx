"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useFormatters } from "@/i18n/useFormatters";
import { usePreferences } from "@/context/PreferencesContext";
import {
  fromCalendarParts,
  getCalendarParts,
  getMonthLength,
  getTodayIso,
  isValidIso,
} from "@/utils/calendar";

const EMPTY_PARTS = { year: "", month: "", day: "" };

// Calendar-aware date picker (Jalali by default, Gregorian when switched in Settings).
// Always emits a Gregorian ISO string ("YYYY-MM-DD") or "" so stored values stay consistent.
export default function DateField({
  label,
  value = "",
  onChange,
  optional = false,
  error = "",
  className = "",
}) {
  const t = useTranslations("common");
  const fmt = useFormatters();
  const { calendar, timeZone } = usePreferences();
  const labelId = useId();
  const lastEmitted = useRef(value || "");

  const parsedParts = useMemo(
    () => (value && isValidIso(value) ? getCalendarParts(value, calendar) : null),
    [value, calendar]
  );
  const [draft, setDraft] = useState(parsedParts ?? EMPTY_PARTS);

  useEffect(() => {
    const normalized = value || "";
    if (normalized !== lastEmitted.current) {
      lastEmitted.current = normalized;
    }
    setDraft(parsedParts ?? EMPTY_PARTS);
  }, [value, calendar, parsedParts]);

  const todayYear = useMemo(
    () => getCalendarParts(getTodayIso(timeZone), calendar).year,
    [timeZone, calendar]
  );

  const years = useMemo(() => {
    const list = [];
    for (let y = todayYear - 2; y <= todayYear + 8; y += 1) list.push(y);
    if (draft.year && !list.includes(Number(draft.year))) list.push(Number(draft.year));
    return list.sort((a, b) => a - b);
  }, [todayYear, draft.year]);

  const referenceYear = Number(draft.year) || todayYear;

  const monthOptions = useMemo(
    () =>
      Array.from({ length: 12 }, (_, idx) => {
        const month = idx + 1;
        const iso = fromCalendarParts(calendar, { year: referenceYear, month, day: 1 });
        return { value: month, label: fmt.dateKey(iso, { month: "long" }) };
      }),
    [calendar, referenceYear, fmt]
  );

  const dayCount = getMonthLength(calendar, referenceYear, Number(draft.month) || 1);

  const updateDraft = (patch) => {
    const next = { ...draft, ...patch };
    if (next.year && next.month && next.day) {
      const maxDay = getMonthLength(calendar, Number(next.year), Number(next.month));
      next.day = Math.min(Number(next.day), maxDay);
    }
    setDraft(next);

    if (next.year && next.month && next.day) {
      const iso = fromCalendarParts(calendar, {
        year: Number(next.year),
        month: Number(next.month),
        day: Number(next.day),
      });
      lastEmitted.current = iso;
      onChange?.(iso);
    } else {
      lastEmitted.current = "";
      onChange?.("");
    }
  };

  const parseNum = (event) => (event.target.value === "" ? "" : Number(event.target.value));

  return (
    <div className={`field ${className}`.trim()} role="group" aria-labelledby={labelId}>
      {label && (
        <span className="field__label" id={labelId}>
          {label}
          {optional && <span className="field__optional"> ({t("optional")})</span>}
        </span>
      )}

      <div className="date-field">
        <select
          className="select"
          aria-label={t("day")}
          aria-invalid={Boolean(error)}
          value={draft.day}
          onChange={(e) => updateDraft({ day: parseNum(e) })}
        >
          <option value="">{t("day")}</option>
          {Array.from({ length: dayCount }, (_, idx) => (
            <option key={idx + 1} value={idx + 1}>
              {fmt.number(idx + 1, { useGrouping: false })}
            </option>
          ))}
        </select>

        <select
          className="select"
          aria-label={t("month")}
          aria-invalid={Boolean(error)}
          value={draft.month}
          onChange={(e) => updateDraft({ month: parseNum(e) })}
        >
          <option value="">{t("month")}</option>
          {monthOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          className="select"
          aria-label={t("year")}
          aria-invalid={Boolean(error)}
          value={draft.year}
          onChange={(e) => updateDraft({ year: parseNum(e) })}
        >
          <option value="">{t("year")}</option>
          {years.map((year) => (
            <option key={year} value={year}>
              {fmt.number(year, { useGrouping: false })}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <span className="field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
