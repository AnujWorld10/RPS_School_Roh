"""Tests for centralized logging."""

from __future__ import annotations

import json
import logging
import queue
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from logging.handlers import QueueListener
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError, OperationalError

from app.core.database_errors import classify_database_exception
from app.core.exceptions import BusinessRuleException, ConflictException
from app.core.handlers import register_exception_handlers
from app.core.logging.context import (
    RequestContextFilter,
    RequestLogContext,
    bind_request_context,
    reset_request_context,
    resolve_path_template,
    set_current_user_id,
)
from app.core.logging.formatters import JSONFormatter
from app.core.logging.handlers import DailyNamedFileHandler, cleanup_old_daily_logs
from app.core.logging.service_events import (
    log_authentication_failure,
    queue_service_operation,
)
from app.core.logging.setup import (
    _NonBlockingQueueHandler,
    setup_logging,
    shutdown_logging,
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


def test_json_formatter_redacts_credentials_and_keeps_exception_details() -> None:
    formatter = JSONFormatter(environment="production")
    try:
        raise ValueError(
            "email=private@example.test access_token=private-token "
            "password=private-password student_name=Jordan"
        )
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
    assert payload["environment"] == "production"
    assert payload["module"] == "test_logging"
    assert payload["exception"] == (
        "ValueError: email=[REDACTED_EMAIL] access_token=[REDACTED] "
        "password=[REDACTED] student_name=[REDACTED]"
    )
    assert "private@example.test" not in formatted
    assert "private-token" not in formatted
    assert "private-password" not in formatted
    assert "Jordan" not in formatted
    assert "test_json_formatter_redacts_credentials" in payload["traceback"]


def test_json_formatter_redacts_sqlalchemy_driver_message_and_parameters() -> None:
    driver_error = Exception(1062, "Duplicate entry 'PRIVATE-ADMISSION-42' for key 'uq_admission'")
    database_error = IntegrityError(
        "INSERT INTO admissions (admission_number) VALUES (%s)",
        {"admission_number": "PRIVATE-ADMISSION-42"},
        driver_error,
    )
    try:
        raise database_error from driver_error
    except IntegrityError:
        import sys

        exc_info = sys.exc_info()

    record = logging.LogRecord(
        name="app.database",
        level=logging.ERROR,
        pathname=__file__,
        lineno=1,
        msg="database write failed",
        args=(),
        exc_info=exc_info,
    )

    payload = json.loads(JSONFormatter().format(record))
    assert payload["exception"] == (
        "IntegrityError database_error_code=1062 constraint=uq_admission"
    )
    assert "Exception: [database driver details redacted]" in payload["traceback"]
    assert "PRIVATE-ADMISSION-42" not in json.dumps(payload)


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


def test_database_duplicate_is_warning_and_returns_generic_conflict(caplog) -> None:
    app = FastAPI()
    app.add_middleware(RequestIDMiddleware)
    register_exception_handlers(app)

    @app.get("/duplicate")
    def duplicate() -> None:
        raise IntegrityError(
            "INSERT INTO students (email) VALUES (%s)",
            {"email": "private@example.test"},
            Exception(1062, "Duplicate entry 'private@example.test' for key 'uq_students_email'"),
        )

    with caplog.at_level(logging.WARNING, logger="app.errors"):
        response = TestClient(app, raise_server_exceptions=False).get("/duplicate")

    assert response.status_code == 409
    assert response.json()["errors"][0]["code"] == "RESOURCE_CONFLICT"
    record = next(record for record in caplog.records if record.event == "database.conflict")
    assert record.levelno == logging.WARNING
    assert record.database_error_code == "1062"
    assert record.constraint == "uq_students_email"
    assert record.exc_info is None
    assert "private@example.test" not in JSONFormatter().format(record)


def test_translated_database_conflict_keeps_safe_error_metadata(caplog) -> None:
    app = FastAPI()
    app.add_middleware(RequestIDMiddleware)
    register_exception_handlers(app)

    @app.get("/translated-conflict")
    def conflict() -> None:
        try:
            raise IntegrityError(
                "INSERT INTO students (email) VALUES (%s)",
                {"email": "private@example.test"},
                Exception(1062, "Duplicate entry 'private@example.test' for key 'uq_email'"),
            )
        except IntegrityError as exc:
            raise ConflictException("A duplicate record exists") from exc

    with caplog.at_level(logging.WARNING, logger="app.errors"):
        response = TestClient(app, raise_server_exceptions=False).get("/translated-conflict")

    assert response.status_code == 409
    record = next(record for record in caplog.records if record.event == "exception.conflict")
    assert record.database_category == "duplicate"
    assert record.database_error_code == "1062"
    assert record.constraint == "uq_email"
    assert "private@example.test" not in JSONFormatter().format(record)


def test_unexpected_integrity_error_is_error_and_not_reported_as_conflict(caplog) -> None:
    app = FastAPI()
    app.add_middleware(RequestIDMiddleware)
    register_exception_handlers(app)

    @app.get("/foreign-key-failure")
    def fail() -> None:
        raise IntegrityError(
            "INSERT INTO students (class_id) VALUES (%s)",
            {"class_id": 42},
            Exception(1452, "Cannot add or update row for key 'fk_students_class'"),
        )

    with caplog.at_level(logging.ERROR, logger="app.errors"):
        response = TestClient(app, raise_server_exceptions=False).get("/foreign-key-failure")

    assert response.status_code == 500
    assert response.json()["message"] == "Internal server error"
    record = next(
        record for record in caplog.records if record.event == "database.integrity_failed"
    )
    assert record.levelno == logging.ERROR
    assert record.database_category == "foreign_key"
    assert record.constraint == "fk_students_class"
    assert record.exc_info is not None
    assert "fk_students_class" not in response.text


def test_database_connection_failure_is_error_and_returns_503(caplog) -> None:
    app = FastAPI()
    app.add_middleware(RequestIDMiddleware)
    register_exception_handlers(app)

    @app.get("/database-down")
    def fail() -> None:
        raise OperationalError("SELECT 1", {}, Exception(2003, "connection unavailable"))

    with caplog.at_level(logging.ERROR, logger="app.errors"):
        response = TestClient(app, raise_server_exceptions=False).get("/database-down")

    assert response.status_code == 503
    assert response.json()["errors"][0]["code"] == "DATABASE_UNAVAILABLE"
    record = next(
        record for record in caplog.records if record.event == "database.connection_failed"
    )
    assert record.database_category == "connection"
    assert record.database_error_code == "2003"
    assert record.exc_info is not None


def test_sqlite_duplicate_error_classification() -> None:
    class SQLiteUniqueError(Exception):
        sqlite_errorcode = 2067
        sqlite_errorname = "SQLITE_CONSTRAINT_UNIQUE"

    sqlite_error = SQLiteUniqueError("UNIQUE constraint failed: students.admission_number")
    exc = IntegrityError("INSERT", {}, sqlite_error)

    result = classify_database_exception(exc)

    assert result.kind == "duplicate"
    assert result.code == "2067"
    assert result.constraint is None


def test_sqlite_foreign_key_error_classification() -> None:
    class SQLiteForeignKeyError(Exception):
        sqlite_errorcode = 787
        sqlite_errorname = "SQLITE_CONSTRAINT_FOREIGNKEY"

    exc = IntegrityError(
        "INSERT",
        {},
        SQLiteForeignKeyError("FOREIGN KEY constraint failed"),
    )

    result = classify_database_exception(exc)

    assert result.kind == "foreign_key"
    assert result.code == "787"


def test_request_context_filter_propagates_request_and_user_ids() -> None:
    context = RequestLogContext(request_id="request-123")
    token = bind_request_context(context)
    try:
        set_current_user_id(42)
        record = logging.LogRecord(
            name="app.test",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg="inside request",
            args=(),
            exc_info=None,
        )

        assert RequestContextFilter().filter(record)
        assert getattr(record, "request_id", None) == "request-123"
        assert getattr(record, "user_id", None) == 42
    finally:
        reset_request_context(token)


def test_request_logs_carry_request_and_user_context(caplog) -> None:
    app = FastAPI()
    app.add_middleware(RequestIDMiddleware)
    register_exception_handlers(app)
    context_filter = RequestContextFilter()
    caplog.handler.addFilter(context_filter)

    @app.get("/context")
    def context() -> dict[str, bool]:
        set_current_user_id(42)
        logging.getLogger("app.context-test").info("request-scoped operation")
        return {"ok": True}

    try:
        with caplog.at_level(logging.INFO):
            response = TestClient(app).get(
                "/context",
                headers={"X-Request-ID": "12345678-1234-5678-1234-567812345678"},
            )
    finally:
        caplog.handler.removeFilter(context_filter)

    assert response.status_code == 200
    record = next(
        record for record in caplog.records if record.getMessage() == "request-scoped operation"
    )
    assert getattr(record, "request_id", None) == "12345678-1234-5678-1234-567812345678"
    assert getattr(record, "user_id", None) == 42
    completed = next(
        record for record in caplog.records if getattr(record, "event", None) == "request.completed"
    )
    assert getattr(completed, "user_id", None) == 42


def test_daily_file_handler_rotates_at_day_boundary(tmp_path: Path, monkeypatch) -> None:
    class FrozenDateTime:
        current = datetime(2026, 1, 1, 23, 59)

        @classmethod
        def now(cls):
            return cls.current

    monkeypatch.setattr("app.core.logging.handlers.datetime", FrozenDateTime)
    handler = DailyNamedFileHandler(log_dir=tmp_path, prefix="RPS")
    handler.setFormatter(logging.Formatter("%(message)s"))
    record = logging.LogRecord("test", logging.INFO, __file__, 1, "entry", (), None)

    handler.emit(record)
    FrozenDateTime.current += timedelta(minutes=2)
    handler.emit(record)
    handler.close()

    assert (tmp_path / "RPS_2026-01-01.log").read_text(encoding="utf-8").splitlines() == [
        "entry"
    ]
    assert (tmp_path / "RPS_2026-01-02.log").read_text(encoding="utf-8").splitlines() == [
        "entry"
    ]


def test_daily_file_handler_serializes_concurrent_records(tmp_path: Path) -> None:
    handler = DailyNamedFileHandler(log_dir=tmp_path, prefix="RPS")
    handler.setFormatter(JSONFormatter())
    logger = logging.getLogger(f"test.concurrent.{id(handler)}")
    logger.handlers.clear()
    logger.propagate = False
    logger.setLevel(logging.INFO)
    logger.addHandler(handler)

    def emit_records(worker: int) -> None:
        for item in range(25):
            logger.info("record", extra={"worker": worker, "item": item})

    with ThreadPoolExecutor(max_workers=8) as executor:
        list(executor.map(emit_records, range(8)))
    handler.close()

    today = datetime.now().strftime("%Y-%m-%d")
    lines = (tmp_path / f"RPS_{today}.log").read_text(encoding="utf-8").splitlines()
    assert len(lines) == 200
    assert all(json.loads(line)["message"] == "record" for line in lines)


def test_file_handler_failure_does_not_raise_or_echo_record(
    tmp_path: Path,
    monkeypatch,
    capsys,
) -> None:
    handler = DailyNamedFileHandler(log_dir=tmp_path, prefix="RPS")

    def fail_to_open() -> None:
        raise OSError("permission denied")

    monkeypatch.setattr(handler, "_ensure_stream", fail_to_open)
    record = logging.LogRecord(
        "test",
        logging.ERROR,
        __file__,
        1,
        "private@example.test",
        (),
        None,
    )

    handler.emit(record)

    captured = capsys.readouterr()
    assert "Daily log file write failed (OSError)" in captured.err
    assert "private@example.test" not in captured.err
    handler.close()


def test_queue_handler_does_not_wait_for_slow_sink() -> None:
    sink_started = threading.Event()
    release_sink = threading.Event()

    class SlowSink(logging.Handler):
        def emit(self, record: logging.LogRecord) -> None:
            _ = record
            sink_started.set()
            release_sink.wait(timeout=2)

    output = SlowSink()
    log_queue: queue.SimpleQueue[logging.LogRecord] = queue.SimpleQueue()
    listener = QueueListener(log_queue, output)
    listener.start()
    queue_handler = _NonBlockingQueueHandler(log_queue)
    logger = logging.getLogger(f"test.queue.{id(queue_handler)}")
    logger.handlers.clear()
    logger.propagate = False
    logger.setLevel(logging.INFO)
    logger.addHandler(queue_handler)

    try:
        start = time.perf_counter()
        logger.info("queued")
        elapsed = time.perf_counter() - start
        assert sink_started.wait(timeout=1)
        assert elapsed < 0.1
    finally:
        release_sink.set()
        listener.stop()


def test_setup_writes_queued_json_to_daily_files(tmp_path: Path, monkeypatch) -> None:
    settings = SimpleNamespace(
        app_env="test",
        log_level="INFO",
        log_to_console=False,
        log_to_file=True,
        log_path=tmp_path,
        log_file_prefix="RPS",
        log_error_file_prefix="RPS_ERROR",
        log_retention_days=30,
    )
    monkeypatch.setattr("app.core.logging.setup.get_settings", lambda: settings)

    root = logging.getLogger()
    original_handlers = root.handlers[:]
    original_level = root.level
    framework_names = ("uvicorn", "uvicorn.error", "uvicorn.access", "fastapi")
    framework_state = {
        name: (
            logging.getLogger(name).handlers[:],
            logging.getLogger(name).propagate,
        )
        for name in framework_names
    }

    try:
        setup_logging()
        logger = logging.getLogger("app.logging-setup-test")
        logger.info("queued info")
        logger.error("queued failure")
        shutdown_logging()

        today = datetime.now().strftime("%Y-%m-%d")
        main_lines = (tmp_path / f"RPS_{today}.log").read_text(encoding="utf-8").splitlines()
        error_lines = (tmp_path / f"RPS_ERROR_{today}.log").read_text(
            encoding="utf-8"
        ).splitlines()
        main_payloads = [json.loads(line) for line in main_lines]
        error_payloads = [json.loads(line) for line in error_lines]
        assert any(payload["message"] == "queued info" for payload in main_payloads)
        assert any(payload["message"] == "queued failure" for payload in error_payloads)
        assert all(payload["level"] in {"ERROR", "CRITICAL"} for payload in error_payloads)
        assert all(payload["environment"] == "test" for payload in main_payloads)
    finally:
        shutdown_logging()
        root.handlers.clear()
        for handler in original_handlers:
            root.addHandler(handler)
        root.setLevel(original_level)
        for name, (handlers, propagate) in framework_state.items():
            framework_logger = logging.getLogger(name)
            framework_logger.handlers.clear()
            for handler in handlers:
                framework_logger.addHandler(handler)
            framework_logger.propagate = propagate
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
