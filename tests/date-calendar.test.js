import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isGregorianLeapYear,
  isValidIsoDate,
  parseIsoDate,
  formatIsoDate,
  isValidOffsetAwareTimestamp,
  normalizeUtcTimestamp,
  isCanonicalUtcTimestamp,
  isJalaliLeapYear,
  daysInJalaliMonth,
  isValidJalaliDate,
  gregorianToJalali,
  jalaliToGregorian,
  isoToJalali,
  jalaliToIso,
  formatDateForDisplay,
  parseUserDateInput,
} from '../src/utils/date-calendar.js';

describe('Strict ISO 8601 Date-Only Validation', () => {
  it('accepts valid Gregorian dates including leap years', () => {
    assert.equal(isValidIsoDate('2000-02-29'), true);
    assert.equal(isValidIsoDate('2024-02-29'), true);
    assert.equal(isValidIsoDate('2026-12-15'), true);
    assert.deepEqual(parseIsoDate('2026-03-21'), { year: 2026, month: 3, day: 21 });
    assert.equal(formatIsoDate({ year: 2026, month: 1, day: 5 }), '2026-01-05');
  });

  it('rejects syntactically valid but impossible calendar dates', () => {
    const impossible = [
      '2026-02-29', // non-leap year
      '2026-02-30',
      '2026-02-31', // must never roll over to March
      '1900-02-29', // century non-leap year
      '2026-04-31',
      '2026-06-31',
      '2026-09-31',
      '2026-11-31',
      '2026-00-10',
      '2026-13-01',
      '2026-05-00',
      '0000-01-01',
    ];
    for (const d of impossible) {
      assert.equal(isValidIsoDate(d), false, `Expected impossible date to be rejected: ${d}`);
      assert.equal(parseIsoDate(d), null);
    }
  });

  it('rejects non-ISO formats and timestamps in date-only fields', () => {
    assert.equal(isValidIsoDate('2026-2-5'), false);
    assert.equal(isValidIsoDate('2026/02/05'), false);
    assert.equal(isValidIsoDate('2026-12-15T00:00:00Z'), false);
    assert.equal(isValidIsoDate('۱۴ آذر'), false);
    assert.equal(isGregorianLeapYear(1900), false);
    assert.equal(isGregorianLeapYear(2000), true);
  });
});

describe('Timezone-Aware UTC Timestamp Validation & Normalization (±14:00 Limit)', () => {
  it('normalizes valid positive and negative offsets up to ±14:00 to canonical UTC', () => {
    assert.equal(
      normalizeUtcTimestamp('2026-12-08T11:30:00+03:30'),
      '2026-12-08T08:00:00.000Z',
    );
    assert.equal(
      normalizeUtcTimestamp('2026-12-08T22:00:00-05:00'),
      '2026-12-09T03:00:00.000Z',
    );
    // Exact boundary ±14:00 must be accepted
    assert.equal(
      normalizeUtcTimestamp('2026-12-08T01:00:00+14:00'),
      '2026-12-07T11:00:00.000Z',
    );
    assert.equal(
      normalizeUtcTimestamp('2026-12-08T23:00:00-14:00'),
      '2026-12-09T13:00:00.000Z',
    );
    assert.equal(
      normalizeUtcTimestamp('2026-12-08T08:00:00.5Z'),
      '2026-12-08T08:00:00.500Z',
    );
    assert.equal(isCanonicalUtcTimestamp('2026-12-08T08:00:00.000Z'), true);
    assert.equal(isCanonicalUtcTimestamp('2026-12-08T11:30:00+03:30'), false);
  });

  it('rejects offsets exceeding ±14:00, naive timestamps, and impossible dates', () => {
    const invalid = [
      '2026-12-08T10:00:00+14:01',
      '2026-12-08T10:00:00-14:01',
      '2026-12-08T10:00:00+15:00',
      '2026-12-08T10:00:00-23:59',
      '2026-12-08T10:00:00+25:00',
      '2026-12-08T10:00:00+03:60',
      '2026-12-08T10:00:00', // naive (missing timezone)
      '2026-02-31T00:00:00Z', // impossible date
      '2026-12-08T24:00:00Z', // invalid hour
    ];
    for (const ts of invalid) {
      assert.equal(isValidOffsetAwareTimestamp(ts), false, `Expected invalid timestamp: ${ts}`);
      assert.throws(() => normalizeUtcTimestamp(ts), RangeError);
    }
  });
});

describe('Borkowski Jalali Leap-Year & Boundary Conversion Verification', () => {
  it('classifies official Iranian Jalali leap and common years accurately (including 5-year intervals)', () => {
    const leapYears = [1210, 1370, 1375, 1395, 1399, 1403, 1408, 1635];
    const commonYears = [1209, 1211, 1374, 1400, 1404, 1405, 1407, 1634];

    for (const y of leapYears) {
      assert.equal(isJalaliLeapYear(y), true, `Expected ${y} to be a Jalali leap year`);
      assert.equal(daysInJalaliMonth(y, 12), 30);
      assert.equal(isValidJalaliDate(y, 12, 30), true);
    }

    for (const y of commonYears) {
      assert.equal(isJalaliLeapYear(y), false, `Expected ${y} to be a Jalali common year`);
      assert.equal(daysInJalaliMonth(y, 12), 29);
      assert.equal(isValidJalaliDate(y, 12, 30), false);
    }
  });

  it('passes verified reference Gregorian <-> Jalali round-trip dates and Nowruz boundaries', () => {
    const referencePairs = [
      // Historical & break-table adjacent references
      { iso: '1979-02-11', j: { year: 1357, month: 11, day: 22 } },
      { iso: '2000-02-29', j: { year: 1378, month: 12, day: 10 } },
      { iso: '2020-03-20', j: { year: 1399, month: 1, day: 1 } },
      { iso: '2021-03-20', j: { year: 1399, month: 12, day: 30 } },
      { iso: '2021-03-21', j: { year: 1400, month: 1, day: 1 } },
      // 1403 leap year & 1404/1405 transitions
      { iso: '2024-03-20', j: { year: 1403, month: 1, day: 1 } },
      { iso: '2025-03-20', j: { year: 1403, month: 12, day: 30 } },
      { iso: '2025-03-21', j: { year: 1404, month: 1, day: 1 } },
      { iso: '2026-03-20', j: { year: 1404, month: 12, day: 29 } },
      { iso: '2026-03-21', j: { year: 1405, month: 1, day: 1 } },
      { iso: '2026-12-08', j: { year: 1405, month: 9, day: 17 } },
      { iso: '2026-12-31', j: { year: 1405, month: 10, day: 10 } },
      // 5-year leap gap to 1408
      { iso: '2029-03-20', j: { year: 1408, month: 1, day: 1 } },
      { iso: '2030-03-20', j: { year: 1408, month: 12, day: 30 } },
      { iso: '2030-03-21', j: { year: 1409, month: 1, day: 1 } },
    ];

    for (const { iso, j } of referencePairs) {
      assert.deepEqual(isoToJalali(iso), j, `Failed ISO -> Jalali for ${iso}`);
      assert.equal(jalaliToIso(j.year, j.month, j.day), iso, `Failed Jalali -> ISO for ${iso}`);
    }
  });

  it('maintains consecutive day continuity across break-table boundaries (1209..1211, 1634..1636)', () => {
    for (const jy of [1209, 1210, 1211, 1634, 1635]) {
      const lastDay = daysInJalaliMonth(jy, 12);
      const endG = jalaliToGregorian(jy, 12, lastDay);
      const nextG = jalaliToGregorian(jy + 1, 1, 1);

      const endUtc = Date.UTC(endG.year, endG.month - 1, endG.day);
      const nextUtc = Date.UTC(nextG.year, nextG.month - 1, nextG.day);
      assert.equal(nextUtc - endUtc, 86_400_000, `Discontinuity between ${jy}-12-${lastDay} and ${jy + 1}-01-01`);

      assert.deepEqual(gregorianToJalali(endG.year, endG.month, endG.day), {
        year: jy,
        month: 12,
        day: lastDay,
      });
    }
  });

  it('formats and parses Jalali and Gregorian user inputs safely', () => {
    assert.equal(formatDateForDisplay('2026-12-08', { calendar: 'jalali' }), '۱۴۰۵/۰۹/۱۷');
    assert.equal(
      formatDateForDisplay('2026-12-08', { calendar: 'jalali', format: 'long' }),
      '۱۷ آذر ۱۴۰۵',
    );
    assert.equal(
      formatDateForDisplay('2026-12-08', { calendar: 'gregorian', persianDigits: false }),
      '2026-12-08',
    );

    assert.deepEqual(parseUserDateInput('۱۴۰۵/۰۹/۱۷', 'jalali'), {
      ok: true,
      error: null,
      isoDate: '2026-12-08',
    });
    assert.equal(parseUserDateInput('1404/12/30', 'jalali').ok, false);
    assert.equal(parseUserDateInput('2026-02-31', 'gregorian').ok, false);
  });
});