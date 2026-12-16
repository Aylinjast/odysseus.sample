// Iranian mobile number helpers: automatic leading-zero normalization, 4-3-4 spacing,
// Persian/English digit display, and clean 11-digit Latin normalization for FastAPI.

import { normalizeDigits } from "./validation";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

// Converts ASCII digits to Persian digits for fa display.
export function toPersianDigits(value) {
  return String(value ?? "").replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

// Normalizes user input to raw Latin digits (max 11) with automatic leading 0 when starting with 9.
export function extractIranPhoneDigits(rawValue = "") {
  let digits = normalizeDigits(rawValue).replace(/\D/g, "");
  if (digits.startsWith("0098")) {
    digits = "0" + digits.slice(4);
  } else if (digits.startsWith("98") && digits.length > 10) {
    digits = "0" + digits.slice(2);
  }
  if (digits.startsWith("9")) {
    digits = "0" + digits;
  }
  return digits.slice(0, 11);
}

// Formats as 4-3-4 (e.g. 0990 941 4696) using Persian digits in fa and Latin digits in en.
export function formatIranPhoneDisplay(rawValue = "", locale = "fa") {
  const digits = extractIranPhoneDigits(rawValue);
  const p1 = digits.slice(0, 4);
  const p2 = digits.slice(4, 7);
  const p3 = digits.slice(7, 11);
  const spaced = [p1, p2, p3].filter(Boolean).join(" ");
  return locale === "fa" ? toPersianDigits(spaced) : spaced;
}

// Checks whether normalized digits form a valid Iranian mobile number (09xxxxxxxxx).
export function isValidIranMobile(rawValue = "") {
  const digits = extractIranPhoneDigits(rawValue);
  return /^09\d{9}$/.test(digits);
}
