import re

_SENIOR_GRADE_PATTERN = re.compile(r"(?<!\d)(11|12)(?:st|nd|rd|th)?(?!\d)", re.IGNORECASE)


def senior_grade_for_class_name(name: str) -> int | None:
    match = _SENIOR_GRADE_PATTERN.search(name)
    return int(match.group(1)) if match else None


def normalize_stream(stream: str | None) -> str | None:
    return stream.strip().casefold() if stream else None
