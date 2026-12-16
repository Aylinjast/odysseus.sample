"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { useAppLocale } from "@/i18n/I18nProvider";
import { formatIranPhoneDisplay } from "@/utils/phone";

// Labeled form field wrapper with optional tag, hint, and translated error slot.
export function Field({ id, label, optional = false, hint, error, className = "", children }) {
  const tCommon = useTranslations("common");

  return (
    <div className={`field ${className}`.trim()}>
      {label && (
        <label htmlFor={id} className="field__label">
          {label}
          {optional && <span className="field__optional"> ({tCommon("optional")})</span>}
        </label>
      )}
      {children}
      {hint && !error && <span className="field__hint">{hint}</span>}
      {error && (
        <span className="field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

// Standard text/email/password/date/time input.
export function TextInput({ label, optional, hint, error, className = "", inputClassName = "", id, ...props }) {
  const generatedId = useId();
  const fieldId = id || generatedId;

  return (
    <Field id={fieldId} label={label} optional={optional} hint={hint} error={error} className={className}>
      <input
        id={fieldId}
        className={`input ${inputClassName}`.trim()}
        aria-invalid={Boolean(error)}
        {...props}
      />
    </Field>
  );
}

// Iranian mobile input: live 4-3-4 spacing, automatic leading zero when typing 9, Persian digits in fa.
export function PhoneInput({ label, optional, hint, error, value, onChange, className = "", id, ...props }) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const { locale } = useAppLocale();

  const handleChange = (event) => {
    const formatted = formatIranPhoneDisplay(event.target.value, locale);
    onChange?.(formatted);
  };

  return (
    <Field id={fieldId} label={label} optional={optional} hint={hint} error={error} className={className}>
      <input
        id={fieldId}
        type="tel"
        inputMode="numeric"
        dir="ltr"
        className="input"
        value={formatIranPhoneDisplay(value ?? "", locale)}
        onChange={handleChange}
        aria-invalid={Boolean(error)}
        {...props}
      />
    </Field>
  );
}

// Standard multiline textarea.
export function TextArea({ label, optional, hint, error, className = "", id, ...props }) {
  const generatedId = useId();
  const fieldId = id || generatedId;

  return (
    <Field id={fieldId} label={label} optional={optional} hint={hint} error={error} className={className}>
      <textarea id={fieldId} className="textarea" aria-invalid={Boolean(error)} {...props} />
    </Field>
  );
}

// Native accessible select dropdown.
export function SelectInput({ label, optional, hint, error, options = [], className = "", id, ...props }) {
  const generatedId = useId();
  const fieldId = id || generatedId;

  return (
    <Field id={fieldId} label={label} optional={optional} hint={hint} error={error} className={className}>
      <select id={fieldId} className="select" aria-invalid={Boolean(error)} {...props}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

// Segmented toggle group for language, calendar, and view choices.
export function SegmentedControl({ options = [], value, onChange, ariaLabel }) {
  return (
    <div className="segmented" role="group" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className="segmented__option"
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
