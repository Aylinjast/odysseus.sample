"""Iranian mobile number normalization and validation (mirrors frontend utils/phone.js)."""

import re

_PERSIAN_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_IRAN_MOBILE_RE = re.compile(r"^09\d{9}$")


def normalize_digits(value: str | None) -> str:
    return (value or "").translate(_PERSIAN_DIGITS)


def normalize_iran_mobile(raw_value: str | None) -> str:
    """Extracts ASCII digits and normalizes +98 / 0098 / 9xxxxxxxxx into 09xxxxxxxxx."""
    digits = re.sub(r"\D", "", normalize_digits(raw_value))
    if digits.startswith("0098"):
        digits = "0" + digits[4:]
    elif digits.startswith("98") and len(digits) > 10:
        digits = "0" + digits[2:]
    if digits.startswith("9"):
        digits = "0" + digits
    return digits[:11]


def is_valid_iran_mobile(raw_value: str | None) -> bool:
    return bool(_IRAN_MOBILE_RE.match(normalize_iran_mobile(raw_value)))
