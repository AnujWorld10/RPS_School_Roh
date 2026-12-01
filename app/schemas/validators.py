"""Reusable validation helpers for person names and contact numbers."""

import re


def normalize_person_name(value: object) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("Name must contain alphabetic characters and spaces only.")

    normalized = " ".join(value.split())
    if not normalized or any(not part.isalpha() for part in normalized.split()):
        raise ValueError("Name must contain alphabetic characters and spaces only.")
    return normalized


def validate_ten_digit_phone(value: object) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("Contact number must contain exactly 10 digits.")

    normalized = value.strip()
    if not re.fullmatch(r"[0-9]{10}", normalized):
        raise ValueError("Contact number must contain exactly 10 digits.")
    return normalized
