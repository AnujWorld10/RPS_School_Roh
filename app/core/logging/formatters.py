"""Structured log formatters."""

from __future__ import annotations

import json
import logging
import re
import traceback
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.exc import DBAPIError, SQLAlchemyError

from app.core.database_errors import safe_database_exception_summary

_UNQUOTED_VALUE = r"[^\s,;]+(?:\s+(?![A-Za-z_][A-Za-z0-9_]*\s*[=:])[^\s,;]+)*"
_SECRET_VALUE = re.compile(
    r"(?i)\b(password|passwd|secret|token|access[_-]?token|refresh[_-]?token|"
    r"api[_-]?key|authorization)"
    rf"\s*([=:])\s*(\"[^\"]*\"|'[^']*'|{_UNQUOTED_VALUE})"
)
_PERSONAL_VALUE = re.compile(
    r"(?i)\b(student(?:[_ ](?:name|id|code))?|parent(?:[_ ](?:name|id))?|"
    r"teacher(?:[_ ](?:name|id))?|staff(?:[_ ](?:name|id))?|full[_ ]name|name|"
    r"phone|mobile|date[_ ]of[_ ]birth|dob|address|inquiry[_ ]code|"
    r"admission[_ ]?(?:id|number|code))"
    rf"\s*([=:])\s*(\"[^\"]*\"|'[^']*'|{_UNQUOTED_VALUE})"
)
_BEARER_TOKEN = re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._~+/-]+=*")
_JWT = re.compile(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b")
_EMAIL = re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.IGNORECASE)
_LONG_NUMBER = re.compile(r"(?<!\w)\+?\d[\d\s().-]{7,}\d(?!\w)")


def _sanitize(value: str) -> str:
    value = _SECRET_VALUE.sub(r"\1\2[REDACTED]", value)
    value = _PERSONAL_VALUE.sub(r"\1\2[REDACTED]", value)
    value = _BEARER_TOKEN.sub("Bearer [REDACTED]", value)
    value = _JWT.sub("[REDACTED_TOKEN]", value)
    value = _EMAIL.sub("[REDACTED_EMAIL]", value)
    return _LONG_NUMBER.sub("[REDACTED_NUMBER]", value)


def _exception_summary(exception: BaseException) -> str:
    if isinstance(exception, SQLAlchemyError):
        return safe_database_exception_summary(exception)
    detail = _sanitize(str(exception)).strip()
    return f"{type(exception).__name__}: {detail}" if detail else type(exception).__name__


def _safe_traceback(exception: BaseException) -> str:
    parts: list[str] = []
    current: BaseException | None = exception
    seen: set[int] = set()
    while current is not None and id(current) not in seen:
        seen.add(id(current))
        if current.__traceback__ is not None:
            parts.append("Traceback (most recent call last):\n")
            parts.extend(traceback.format_tb(current.__traceback__))
        parts.append(_exception_summary(current) + "\n")
        if isinstance(current, DBAPIError):
            original = current.orig
            if isinstance(original, BaseException):
                if original.__traceback__ is not None:
                    parts.append("Database driver traceback (details redacted):\n")
                    parts.extend(traceback.format_tb(original.__traceback__))
                parts.append(f"{type(original).__name__}: [database driver details redacted]\n")
            current = None
            continue
        if current.__cause__ is not None:
            parts.append("\nThe above exception was the direct cause of the following exception:\n")
            current = current.__cause__
        elif not current.__suppress_context__ and current.__context__ is not None:
            parts.append("\nDuring handling of the above exception, another exception occurred:\n")
            current = current.__context__
        else:
            current = None
    return _sanitize("".join(parts).strip())


class JSONFormatter(logging.Formatter):
    """Emit one JSON object per log line with request and source context."""

    _EXTRA_FIELDS = (
        "request_id",
        "method",
        "path",
        "endpoint",
        "status_code",
        "duration_ms",
        "client_ip",
        "user_id",
        "error_code",
        "event",
        "database_error_code",
        "database_category",
        "constraint",
        "operation",
        "exception_type",
        "response_size",
        "auth_action",
        "action",
        "entity_type",
        "entity_id",
        "actor_user_id",
        "status",
    )

    def __init__(
        self,
        *,
        environment: str | None = None,
    ) -> None:
        super().__init__()
        self.environment = environment

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.fromtimestamp(record.created, tz=UTC)
            .isoformat()
            .replace("+00:00", "Z"),
            "level": record.levelname,
            "logger": record.name,
            "module": record.module,
            "message": _sanitize(record.getMessage()),
            "file": record.filename,
            "line": record.lineno,
            "function": record.funcName,
        }
        if self.environment is not None:
            payload["environment"] = self.environment

        for key in self._EXTRA_FIELDS:
            if hasattr(record, key):
                value = getattr(record, key)
                if value is not None:
                    payload[key] = value

        if record.exc_info:
            exception_type, exception, _ = record.exc_info
            type_name = exception_type.__name__ if exception_type else None
            payload["exception_type"] = type_name
            if exception is not None:
                payload["exception"] = _exception_summary(exception)
                payload["traceback"] = _safe_traceback(exception)
        else:
            exception_type = getattr(record, "exception_type", None)
            if exception_type is not None:
                payload["exception_type"] = exception_type

        return json.dumps(payload, default=str)
