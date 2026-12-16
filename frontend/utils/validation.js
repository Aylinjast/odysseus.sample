// Validators return a translation key (e.g. "validation.required") or null.
// Components translate the key, so no user-facing strings live here.

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function normalizeDigits(value) {
  return String(value ?? "").replace(/[۰-۹٠-٩]/g, (char) => {
    const persian = PERSIAN_DIGITS.indexOf(char);
    return persian >= 0 ? String(persian) : String(ARABIC_DIGITS.indexOf(char));
  });
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value ?? "").trim());
}

export function isValidPhone(value) {
  const digits = normalizeDigits(value).replace(/[\s\-()+]/g, "");
  return /^\d{7,15}$/.test(digits);
}

export function validateRequired(value) {
  return String(value ?? "").trim() ? null : "validation.required";
}

export function validateEmail(value) {
  if (!String(value ?? "").trim()) return "validation.required";
  return isValidEmail(value) ? null : "validation.invalidEmail";
}

export function validateMinLength(value, min) {
  if (!String(value ?? "").trim()) return "validation.required";
  return String(value).length >= min ? null : { key: "validation.minLength", values: { min } };
}

export function validateOptionalPhone(value) {
  if (!String(value ?? "").trim()) return null;
  return isValidPhone(value) ? null : "validation.invalidPhone";
}
