"""Tests for centralized logging."""

from __future__ import annotations

import json
import logging
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from app.core.exceptions import BusinessRuleException
from app.core.handlers import register_exception_handlers
from app.core.logging.context import resolve_path_template
from app.core.logging.formatters import JSONFormatter
from app.core.logging.handlers import DailyNamedFileHandler, cleanup_old_daily_logs
from app.core.logging.service_events import (
    log_authentication_failure,
    queue_service_operation,
)
from app.core.middleware import RequestIDMiddleware
from app.core.transactions import transaction


def test_daily_file_handler_creates_and_appends(tmp_path: Path) -> None:
    handler = DailyNamedFileHandler(log_dir=tmp_path, prefix="RPS")
    handler.setFormatter(logging.Formatter("%(message)s"))

    record = logging.LogRecord(
        name="test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="first line",
        args=(),
        exc_info=None,
    )
    handler.emit(record)
    handler.emit(record)
    handler.close()

    today = datetime.now().strftime("%Y-%m-%d")
    log_file = tmp_path / f"RPS_{today}.log"
    assert log_file.exists()
    lines = log_file.read_text(encoding="utf-8").splitlines()
    assert len(lines) == 2
    assert lines[0] == "first line"


def test_json_formatter_includes_source_and_exception() -> None:
    formatter = JSONFormatter()
    try:
        raise ValueError("boom")
    except ValueError:
        import sys

        exc_info = sys.exc_info()

    record = logging.LogRecord(
        name="app.test",
        level=logging.ERROR,
        pathname=__file__,
        lineno=42,
        msg="failure",
        args=(),
        exc_info=exc_info,
        func="test_fn",
    )

    payload = json.loads(formatter.format(record))
    assert payload["level"] == "ERROR"
    assert payload["file"] == Path(__file__).name
    assert payload["line"] == 42
    assert payload["function"] == "test_fn"
    assert payload["exception_type"] == "ValueError"
    assert "traceback" in payload


def test_json_formatter_omits_exception_message_but_keeps_stack() -> None:
    formatter = JSONFormatter()
    sensitive_value = "email=private@example.test"
    try:
        raise ValueError(sensitive_value)
    except ValueError:
        import sys

        exc_info = sys.exc_info()

    record = logging.LogRecord(
        name="app.test",
        level=logging.ERROR,
        pathname=__file__,
        lineno=1,
        msg="request failed",
        args=(),
        exc_info=exc_info,
    )

    formatted = formatter.format(record)
    payload = json.loads(formatted)
    assert payload["exception_type"] == "ValueError"
    assert "test_json_formatter_omits_exception_message_but_keeps_stack" in payload["traceback"]
    assert "private@example.test" not in formatted


def test_unmatched_request_path_is_not_written_to_log_context() -> None:
    request = Request(
        {
            "type": "http",
            "http_version": "1.1",
            "method": "GET",
            "scheme": "http",
            "path": "/api/v1/public/student/inquiry/status/PRIVATE-CODE",
            "raw_path": b"/api/v1/public/student/inquiry/status/PRIVATE-CODE",
            "query_string": b"",
            "headers": [],
            "server": ("testserver", 80),
            "client": ("127.0.0.1", 1234),
            "root_path": "",
        }
    )

    assert resolve_path_template(request) == "/<unmatched>"

    request.scope["route"] = SimpleNamespace(path="/api/v1/inquiries/{inquiry_id}")
    assert resolve_path_template(request) == "/api/v1/inquiries/{inquiry_id}"


def test_unhandled_exception_is_logged_once_and_response_is_sanitized(caplog) -> None:
    app = FastAPI()
    app.add_middleware(RequestIDMiddleware)
    register_exception_handlers(app)

    @app.get("/failure")
    def fail(request: Request) -> None:
        raise RuntimeError(request.query_params["secret"])

    with caplog.at_level(logging.ERROR, logger="app.errors"):
        response = TestClient(app, raise_server_exceptions=False).get(
            "/failure",
            params={"secret": "private@example.test"},
        )

    assert response.status_code == 500
    assert response.json()["message"] == "Internal server error"
    exception_records = [
        record
        for record in caplog.records
        if getattr(record, "event", None) == "exception.unhandled"
    ]
    assert len(exception_records) == 1
    formatted = JSONFormatter().format(exception_records[0])
    assert exception_records[0].exc_info is not None
    assert "private@example.test" not in formatted
    assert "traceback" in json.loads(formatted)
    assert not any(getattr(record, "event", None) == "request.failed" for record in caplog.records)


def test_expected_4xx_response_is_not_warning_logged(caplog) -> None:
    app = FastAPI()
    app.add_middleware(RequestIDMiddleware)
    register_exception_handlers(app)

    @app.get("/invalid")
    def invalid() -> None:
        raise BusinessRuleException("Expected validation failure")

    with caplog.at_level(logging.INFO):
        response = TestClient(app, raise_server_exceptions=False).get("/invalid")

    assert response.status_code == 422
    assert not any(record.levelno >= logging.WARNING for record in caplog.records)
    completed = next(
        record for record in caplog.records if getattr(record, "event", None) == "request.completed"
    )
    assert completed.levelno == logging.INFO


def test_service_operation_is_logged_only_after_commit_without_payload_data(caplog) -> None:
    request = Request(
        {
            "type": "http",
            "http_version": "1.1",
            "method": "POST",
            "scheme": "http",
            "path": "/api/v1/students",
            "raw_path": b"/api/v1/students",
            "query_string": b"",
            "headers": [],
            "server": ("testserver", 80),
            "client": ("127.0.0.1", 1234),
            "root_path": "",
        }
    )
    request.state.request_id = "request-123"
    session = Mock()
    session.info = {}

    with caplog.at_level(logging.INFO, logger="app.service"):
        with transaction(session):
            queue_service_operation(
                session,
                action="student.create",
                entity_type="student",
                entity_id=42,
                actor_user_id=7,
                request=request,
            )
            assert not any(
                getattr(record, "event", None) == "service.operation.committed"
                for record in caplog.records
            )

    event = next(
        record
        for record in caplog.records
        if getattr(record, "event", None) == "service.operation.committed"
    )
    assert session.commit.called
    assert event.action == "student.create"
    assert event.entity_id == 42
    assert event.actor_user_id == 7
    assert event.request_id == "request-123"
    assert "email" not in event.__dict__
    assert "phone" not in event.__dict__
    payload = json.loads(JSONFormatter().format(event))
    assert payload["action"] == "student.create"
    assert payload["entity_type"] == "student"
    assert payload["actor_user_id"] == 7
    assert payload["request_id"] == "request-123"


def test_rolled_back_service_operation_is_not_logged(caplog) -> None:
    session = Mock()
    session.info = {}

    with caplog.at_level(logging.INFO, logger="app.service"):
        with pytest.raises(RuntimeError, match="transaction failed"):
            with transaction(session):
                queue_service_operation(
                    session,
                    action="student.create",
                    entity_type="student",
                    entity_id=42,
                    actor_user_id=7,
                    request=None,
                )
                raise RuntimeError("transaction failed")

    assert session.rollback.called
    assert not any(
        getattr(record, "event", None) == "service.operation.committed"
        for record in caplog.records
    )


def test_authentication_failure_log_omits_submitted_credentials(caplog) -> None:
    request = Request(
        {
            "type": "http",
            "http_version": "1.1",
            "method": "POST",
            "scheme": "http",
            "path": "/api/v1/auth/login",
            "raw_path": b"/api/v1/auth/login",
            "query_string": b"",
            "headers": [],
            "server": ("testserver", 80),
            "client": ("127.0.0.1", 1234),
            "root_path": "",
        }
    )
    request.state.request_id = "auth-request-123"

    with caplog.at_level(logging.WARNING, logger="app.security"):
        log_authentication_failure(request, "login")

    record = next(
        record
        for record in caplog.records
        if getattr(record, "event", None) == "auth.authentication.failed"
    )
    formatted = JSONFormatter().format(record)
    assert record.auth_action == "login"
    assert record.request_id == "auth-request-123"
    assert "password" not in formatted
    assert "token" not in formatted


def test_cleanup_old_daily_logs_deletes_old_files(tmp_path: Path) -> None:
    old_log = tmp_path / "RPS_2026-01-01.log"
    current_log = tmp_path / f"RPS_{datetime.now().strftime('%Y-%m-%d')}.log"
    error_log = tmp_path / "RPS_ERROR_2026-01-01.log"
    old_log.write_text("old", encoding="utf-8")
    current_log.write_text("today", encoding="utf-8")
    error_log.write_text("error-old", encoding="utf-8")

    deleted = cleanup_old_daily_logs(
        log_dir=tmp_path,
        retention_days=30,
        prefixes=("RPS", "RPS_ERROR"),
    )

    assert deleted >= 2
    assert not old_log.exists()
    assert not error_log.exists()
    assert current_log.exists()
