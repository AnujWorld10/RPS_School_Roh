"""Safe classification of SQLAlchemy and DB-API failures."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

from sqlalchemy.exc import DBAPIError, IntegrityError, SQLAlchemyError

DatabaseFailureKind = Literal[
    "duplicate",
    "foreign_key",
    "connection",
    "integrity",
    "database",
]

_SAFE_CODE = re.compile(r"^(?:\d{1,8}|[0-9A-Z]{5})$")
_SAFE_CONSTRAINT = re.compile(r"^[A-Za-z0-9_.-]{1,128}$")
_CONSTRAINT_IN_MESSAGE = re.compile(
    r"(?:constraint|for key)\s+[`\"']?([A-Za-z0-9_.-]{1,128})",
    re.IGNORECASE,
)
_DUPLICATE_CODES = {"1062", "1555", "2067", "23505", "SQLITE_CONSTRAINT_UNIQUE"}
_FOREIGN_KEY_CODES = {"1451", "1452", "787", "23503", "SQLITE_CONSTRAINT_FOREIGNKEY"}
_CONNECTION_CODES = {"14", "1044", "1045", "2002", "2003", "2006", "2013", "2055"}


@dataclass(frozen=True, slots=True)
class DatabaseFailure:
    kind: DatabaseFailureKind
    code: str | None
    constraint: str | None


def classify_database_exception(exc: SQLAlchemyError) -> DatabaseFailure:
    """Classify a database exception without retaining SQL or bound parameter values."""
    original = exc.orig if isinstance(exc, DBAPIError) else None
    code = _database_code(original)
    constraint = _constraint_name(original)

    if isinstance(exc, IntegrityError):
        sqlite_error_name = getattr(original, "sqlite_errorname", None)
        if code in _DUPLICATE_CODES or sqlite_error_name in _DUPLICATE_CODES:
            return DatabaseFailure("duplicate", code or sqlite_error_name, constraint)
        if code in _FOREIGN_KEY_CODES or sqlite_error_name in _FOREIGN_KEY_CODES:
            return DatabaseFailure("foreign_key", code or sqlite_error_name, constraint)
        return DatabaseFailure("integrity", code, constraint)

    sqlstate = _sqlstate(original)
    if isinstance(exc, DBAPIError) and (
        exc.connection_invalidated
        or sqlstate is not None and sqlstate.startswith(("08", "28"))
        or code in _CONNECTION_CODES
    ):
        return DatabaseFailure("connection", code or sqlstate, constraint)

    return DatabaseFailure("database", code or sqlstate, constraint)


def safe_database_exception_summary(exc: SQLAlchemyError) -> str:
    """Return useful database exception metadata without exposing the driver message."""
    failure = classify_database_exception(exc)
    details = [type(exc).__name__]
    if failure.code is not None:
        details.append(f"database_error_code={failure.code}")
    if failure.constraint is not None:
        details.append(f"constraint={failure.constraint}")
    return " ".join(details)


def _database_code(original: object) -> str | None:
    if original is None:
        return None

    for attribute in ("errno", "sqlite_errorcode"):
        value = getattr(original, attribute, None)
        if isinstance(value, int) and not isinstance(value, bool):
            return str(value)

    args = getattr(original, "args", ())
    if args:
        value = args[0]
        if isinstance(value, int) and not isinstance(value, bool):
            return str(value)
        if isinstance(value, str) and _SAFE_CODE.fullmatch(value.upper()):
            return value.upper()

    return _sqlstate(original)


def _sqlstate(original: object) -> str | None:
    if original is None:
        return None
    values = (
        getattr(original, "sqlstate", None),
        getattr(original, "pgcode", None),
        getattr(getattr(original, "diag", None), "sqlstate", None),
    )
    return next(
        (
            value.upper()
            for value in values
            if isinstance(value, str) and _SAFE_CODE.fullmatch(value.upper())
        ),
        None,
    )


def _constraint_name(original: object) -> str | None:
    if original is None:
        return None

    diagnostic_name = getattr(getattr(original, "diag", None), "constraint_name", None)
    if isinstance(diagnostic_name, str) and _SAFE_CONSTRAINT.fullmatch(diagnostic_name):
        return diagnostic_name

    message = str(original)
    match = _CONSTRAINT_IN_MESSAGE.search(message)
    if (
        match is not None
        and match.group(1).lower() not in {"failed", "violation", "error"}
        and _SAFE_CONSTRAINT.fullmatch(match.group(1))
    ):
        return match.group(1)
    return None
