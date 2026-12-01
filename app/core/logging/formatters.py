"""Structured log formatters."""

from __future__ import annotations

import json
import logging
import traceback
from datetime import UTC, datetime
from typing import Any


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
        "response_size",
        "auth_action",
        "action",
        "entity_type",
        "entity_id",
        "actor_user_id",
        "status",
    )

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.fromtimestamp(record.created, tz=UTC)
            .isoformat()
            .replace("+00:00", "Z"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "file": record.filename,
            "line": record.lineno,
            "function": record.funcName,
        }

        for key in self._EXTRA_FIELDS:
            if hasattr(record, key):
                value = getattr(record, key)
                if value is not None:
                    payload[key] = value

        if record.exc_info:
            exception_type, _, tb = record.exc_info
            type_name = exception_type.__name__ if exception_type else None
            payload["exception_type"] = type_name
            payload["exception"] = type_name
            payload["traceback"] = "".join(traceback.format_tb(tb)).strip() if tb else ""

        return json.dumps(payload, default=str)
