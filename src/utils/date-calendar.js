/**
 * Odysseus Date & Calendar Utility Module (Pure, DOM-free, FastAPI-compatible)
 *
 * Storage contracts:
 * - Date-only values: ISO 8601 "YYYY-MM-DD" (never converted to timestamps, never stored as Jalali)
 * - Timestamps: Canonical timezone-aware UTC "YYYY-MM-DDTHH:mm:ss.sssZ"
 * - Max valid ISO 8601 timezone offset: ±14:00 (840 minutes)
 * - Jalali leap-year & conversion engine: Kazimierz M. Borkowski astronomical break-table algorithm (years 1..3177)
 */

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_TIMESTAMP_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|([+-])(\d{2}):(\d{2}))$/;
const CANONICAL_UTC_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{3})Z$/;

const MAX_OFFSET_MINUTES = 14 * 60; // ±14:00 (840 minutes)

// Kazimierz M. Borkowski Solar Hijri astronomical break table (valid for Jalali years 1..3177)
export const JALALI_BREAKS = Object.freeze([
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181,
  1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178,
]);

export const JALALI_MONTH_NAMES_FA = Object.freeze([
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
]);

export const GREGORIAN_MONTH_NAMES_EN = Object.freeze([
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]);

function div(a, b) {
  return Math.trunc(a / b);
}

function mod(a, b) {
  return a - Math.trunc(a / b) * b;
}

function pad(num, len = 2) {
  return String(num).padStart(len, '0');
}

export function toLatinDigits(str) {
  return String(str ?? '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function toPersianDigits(str) {
  return String(str ?? '').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

// ============================================================================
// Gregorian Calendar & Strict ISO Date-Only Validation
// ============================================================================

export function isGregorianLeapYear(year) {
  if (!Number.isInteger(year) || year < 1 || year > 9999) return false;
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInGregorianMonth(year, month) {
  if (!Number.isInteger(year) || year < 1 || year > 9999) return 0;
  if (!Number.isInteger(month) || month < 1 || month > 12) return 0;
  const lengths = [31, isGregorianLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return lengths[month - 1];
}

export function isValidGregorianDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1 || year > 9999 || month < 1 || month > 12) return false;
  const maxDay = daysInGregorianMonth(year, month);
  return day >= 1 && day <= maxDay;
}

export function parseIsoDate(isoStr) {
  if (typeof isoStr !== 'string') return null;
  const match = ISO_DATE_REGEX.exec(isoStr);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (!isValidGregorianDate(year, month, day)) return null;
  return { year, month, day };
}

export function isValidIsoDate(isoStr) {
  return parseIsoDate(isoStr) !== null;
}

export function formatIsoDate({ year, month, day }) {
  if (!isValidGregorianDate(year, month, day)) {
    throw new RangeError(`Invalid Gregorian date: ${year}-${month}-${day}`);
  }
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

// ============================================================================
// Timezone-Aware UTC Timestamps (Max Offset ±14:00)
// ============================================================================

export function parseOffsetAwareTimestamp(tsStr) {
  if (typeof tsStr !== 'string') return null;
  const match = ISO_TIMESTAMP_REGEX.exec(tsStr);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const fracRaw = match[7] || '';
  const tzToken = match[8];
  const tzSign = match[9];
  const tzHour = match[10] ? Number(match[10]) : 0;
  const tzMinute = match[11] ? Number(match[11]) : 0;

  if (!isValidGregorianDate(year, month, day)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  let offsetMinutes = 0;
  if (tzToken !== 'Z') {
    if (tzMinute > 59) return null;
    const absOffsetMinutes = tzHour * 60 + tzMinute;
    if (absOffsetMinutes > MAX_OFFSET_MINUTES) return null;
    offsetMinutes = tzSign === '+' ? absOffsetMinutes : -absOffsetMinutes;
  }

  const millisecond = Number(fracRaw.slice(0, 3).padEnd(3, '0'));

  const base = new Date(0);
  base.setUTCFullYear(year, month - 1, day);
  base.setUTCHours(hour, minute, second, millisecond);

  const utcMs = base.getTime() - offsetMinutes * 60_000;
  const utcDate = new Date(utcMs);

  const utcYear = utcDate.getUTCFullYear();
  if (Number.isNaN(utcMs) || utcYear < 1 || utcYear > 9999) return null;

  const normalizedUtc =
    `${pad(utcYear, 4)}-${pad(utcDate.getUTCMonth() + 1, 2)}-${pad(utcDate.getUTCDate(), 2)}` +
    `T${pad(utcDate.getUTCHours(), 2)}:${pad(utcDate.getUTCMinutes(), 2)}:${pad(utcDate.getUTCSeconds(), 2)}` +
    `.${pad(utcDate.getUTCMilliseconds(), 3)}Z`;

  return {
    utcMs,
    normalizedUtc,
    offsetMinutes,
  };
}

export function isValidOffsetAwareTimestamp(tsStr) {
  return parseOffsetAwareTimestamp(tsStr) !== null;
}

export function normalizeUtcTimestamp(tsStr) {
  const parsed = parseOffsetAwareTimestamp(tsStr);
  if (!parsed) {
    throw new RangeError(`Invalid timezone-aware ISO 8601 timestamp: ${String(tsStr)}`);
  }
  return parsed.normalizedUtc;
}

export function isCanonicalUtcTimestamp(tsStr) {
  if (typeof tsStr !== 'string') return false;
  if (!CANONICAL_UTC_REGEX.test(tsStr)) return false;
  return parseOffsetAwareTimestamp(tsStr) !== null;
}

export function nowUtcTimestamp(dateInstance = new Date()) {
  if (!(dateInstance instanceof Date) || Number.isNaN(dateInstance.getTime())) {
    throw new RangeError('Invalid Date instance');
  }
  return normalizeUtcTimestamp(dateInstance.toISOString());
}

// ============================================================================
// Borkowski Jalali Calendar Engine (Years 1..3177)
// ============================================================================

export function jalCal(jy) {
  if (!Number.isInteger(jy) || jy < 1 || jy >= JALALI_BREAKS[JALALI_BREAKS.length - 1]) {
    throw new RangeError(`Jalali year must be an integer in range 1..3177, received: ${jy}`);
  }

  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jm = 0;
  let jump = 0;

  for (let i = 1; i < bl; i += 1) {
    jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }

  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) {
    leap = 4;
  }

  return { leap, gy, march };
}

export function isJalaliLeapYear(jy) {
  if (!Number.isInteger(jy) || jy < 1 || jy > 3177) return false;
  return jalCal(jy).leap === 0;
}

export function daysInJalaliMonth(jy, jm) {
  if (!Number.isInteger(jy) || jy < 1 || jy > 3177) return 0;
  if (!Number.isInteger(jm) || jm < 1 || jm > 12) return 0;
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function isValidJalaliDate(jy, jm, jd) {
  if (!Number.isInteger(jy) || !Number.isInteger(jm) || !Number.isInteger(jd)) {
    return false;
  }
  if (jy < 1 || jy > 3177 || jm < 1 || jm > 12) return false;
  return jd >= 1 && jd <= daysInJalaliMonth(jy, jm);
}

function g2d(gy, gm, gd) {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const day = div(mod(i, 153), 5) + 1;
  const month = mod(div(i, 153), 12) + 1;
  const year = div(j, 1461) - 100100 + div(8 - month, 6);
  return { year, month, day };
}

function j2d(jy, jm, jd) {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn) {
  const gy = d2g(jdn).year;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;

  if (k >= 0) {
    if (k <= 185) {
      const month = 1 + div(k, 31);
      const day = mod(k, 31) + 1;
      return { year: jy, month, day };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) {
      k += 1;
    }
  }

  const month = 7 + div(k, 30);
  const day = mod(k, 30) + 1;
  return { year: jy, month, day };
}

export function gregorianToJalali(gy, gm, gd) {
  if (!isValidGregorianDate(gy, gm, gd)) {
    throw new RangeError(`Invalid Gregorian date: ${gy}-${gm}-${gd}`);
  }
  return d2j(g2d(gy, gm, gd));
}

export function jalaliToGregorian(jy, jm, jd) {
  if (!isValidJalaliDate(jy, jm, jd)) {
    throw new RangeError(`Invalid Jalali date: ${jy}-${jm}-${jd}`);
  }
  return d2g(j2d(jy, jm, jd));
}

export function isoToJalali(isoStr) {
  const g = parseIsoDate(isoStr);
  if (!g) {
    throw new RangeError(`Invalid ISO date-only string: ${String(isoStr)}`);
  }
  return gregorianToJalali(g.year, g.month, g.day);
}

export function jalaliToIso(jy, jm, jd) {
  const g = jalaliToGregorian(jy, jm, jd);
  return formatIsoDate(g);
}

// ============================================================================
// Display Formatting & User Input Parsing (Jalali & Gregorian)
// ============================================================================

export function formatDateForDisplay(isoStr, { calendar = 'jalali', format = 'numeric', persianDigits = true } = {}) {
  const g = parseIsoDate(isoStr);
  if (!g) {
    throw new RangeError(`Invalid ISO date-only string: ${String(isoStr)}`);
  }

  if (calendar === 'gregorian') {
    const out =
      format === 'long'
        ? `${GREGORIAN_MONTH_NAMES_EN[g.month - 1]} ${g.day}, ${g.year}`
        : `${pad(g.year, 4)}-${pad(g.month, 2)}-${pad(g.day, 2)}`;
    return persianDigits && format === 'numeric' ? toPersianDigits(out) : out;
  }

  if (calendar === 'jalali') {
    const j = gregorianToJalali(g.year, g.month, g.day);
    const out =
      format === 'long'
        ? `${j.day} ${JALALI_MONTH_NAMES_FA[j.month - 1]} ${j.year}`
        : `${pad(j.year, 4)}/${pad(j.month, 2)}/${pad(j.day, 2)}`;
    return persianDigits ? toPersianDigits(out) : out;
  }

  throw new RangeError(`Unsupported calendar system: ${String(calendar)}`);
}

export function parseUserDateInput(inputStr, calendar = 'jalali') {
  if (typeof inputStr !== 'string') {
    return { ok: false, error: 'INPUT_NOT_STRING', isoDate: null };
  }

  const normalized = toLatinDigits(inputStr).trim();
  if (!normalized) {
    return { ok: false, error: 'EMPTY_INPUT', isoDate: null };
  }

  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(normalized);
  if (!match) {
    return { ok: false, error: 'INVALID_FORMAT', isoDate: null };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (calendar === 'gregorian') {
    if (!isValidGregorianDate(year, month, day)) {
      return { ok: false, error: 'INVALID_GREGORIAN_DATE', isoDate: null };
    }
    return { ok: true, error: null, isoDate: formatIsoDate({ year, month, day }) };
  }

  if (calendar === 'jalali') {
    if (!isValidJalaliDate(year, month, day)) {
      return { ok: false, error: 'INVALID_JALALI_DATE', isoDate: null };
    }
    return { ok: true, error: null, isoDate: jalaliToIso(year, month, day) };
  }

  return { ok: false, error: 'UNSUPPORTED_CALENDAR', isoDate: null };
}