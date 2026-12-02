"""Central logging configuration."""

from __future__ import annotations

import atexit
import copy
import logging
import queue
import sys
import threading
import warnings
from logging.handlers import QueueHandler, QueueListener

from app.core.config import get_settings
from app.core.logging.context import RequestContextFilter
from app.core.logging.formatters import JSONFormatter
from app.core.logging.handlers import (
    DailyNamedFileHandler,
    SafeStreamHandler,
    _report_handler_failure,
    cleanup_old_daily_logs,
)

_setup_lock = threading.RLock()
_queue_handler: QueueHandler | None = None
_listener: QueueListener | None = None
_output_handlers: list[logging.Handler] = []


class _NonBlockingQueueHandler(QueueHandler):
    def prepare(self, record: logging.LogRecord) -> logging.LogRecord:
        prepared = copy.copy(record)
        prepared.message = record.getMessage()
        prepared.msg = prepared.message
        prepared.args = None
        return prepared

    def handleError(self, record: logging.LogRecord) -> None:
        _ = record
        exception = sys.exc_info()[1]
        _report_handler_failure("Logging queue enqueue failed", exception)


def setup_logging() -> None:
    """
    Configure application-wide logging.

    - Console (stdout): optional, enabled by default in development
    - File: daily ``logs/RPS_YYYY-MM-DD.log`` with append mode
    """
    global _listener, _output_handlers, _queue_handler
    with _setup_lock:
        shutdown_logging()
        settings = get_settings()
        formatter = JSONFormatter(environment=settings.app_env)
        level = settings.log_level.upper()
        output_handlers: list[logging.Handler] = []
        deleted_count = 0

        if settings.log_to_console:
            console = SafeStreamHandler(sys.stdout)
            console.setLevel(logging.DEBUG)
            console.setFormatter(formatter)
            output_handlers.append(console)

        if settings.log_to_file:
            file_handlers: list[logging.Handler] = []
            try:
                file_handler = DailyNamedFileHandler(
                    log_dir=settings.log_path,
                    prefix=settings.log_file_prefix,
                )
                file_handler.setLevel(logging.DEBUG)
                file_handler.setFormatter(formatter)
                file_handlers.append(file_handler)

                error_file_handler = DailyNamedFileHandler(
                    log_dir=settings.log_path,
                    prefix=settings.log_error_file_prefix,
                )
                error_file_handler.setLevel(logging.ERROR)
                error_file_handler.setFormatter(formatter)
                file_handlers.append(error_file_handler)
            except OSError as exc:
                for handler in file_handlers:
                    handler.close()
                _report_handler_failure("Daily log files could not be initialized", exc)
            else:
                output_handlers.extend(file_handlers)
                try:
                    deleted_count = cleanup_old_daily_logs(
                        log_dir=settings.log_path,
                        retention_days=settings.log_retention_days,
                        prefixes=(settings.log_file_prefix, settings.log_error_file_prefix),
                    )
                except OSError as exc:
                    _report_handler_failure("Daily log retention cleanup failed", exc)

        root = logging.getLogger()
        root.handlers.clear()
        root.setLevel(level)

        if output_handlers:
            log_queue: queue.SimpleQueue[logging.LogRecord] = queue.SimpleQueue()
            queue_handler = _NonBlockingQueueHandler(log_queue)
            queue_handler.addFilter(RequestContextFilter())
            listener = QueueListener(
                log_queue,
                *output_handlers,
                respect_handler_level=True,
            )
            try:
                listener.start()
            except (OSError, RuntimeError) as exc:
                _report_handler_failure("Logging queue could not be started", exc)
                _output_handlers = output_handlers
                for handler in output_handlers:
                    root.addHandler(handler)
            else:
                _listener = listener
                _queue_handler = queue_handler
                _output_handlers = output_handlers
                root.addHandler(queue_handler)

    # Route Python warnings through the logging system.
    logging.captureWarnings(True)
    warnings.filterwarnings("default")

    # Align framework loggers with the root configuration.
    for logger_name in ("uvicorn", "uvicorn.error", "uvicorn.access", "fastapi"):
        framework_logger = logging.getLogger(logger_name)
        framework_logger.handlers.clear()
        framework_logger.propagate = True

    logging.getLogger("app").info(
        "logging initialized",
        extra={
            "event": "logging.startup",
            "log_dir": str(settings.log_path),
            "log_file_prefix": settings.log_file_prefix,
            "log_error_file_prefix": settings.log_error_file_prefix,
            "log_retention_days": settings.log_retention_days,
            "log_to_console": settings.log_to_console,
            "log_to_file": settings.log_to_file,
            "deleted_log_files": deleted_count,
        },
    )


def shutdown_logging() -> None:
    """Drain the logging queue and close configured sinks."""
    global _listener, _output_handlers, _queue_handler
    with _setup_lock:
        root = logging.getLogger()
        if _queue_handler is not None:
            root.removeHandler(_queue_handler)

        listener = _listener
        handlers = _output_handlers
        for handler in handlers:
            root.removeHandler(handler)
        _listener = None
        _queue_handler = None
        _output_handlers = []

        if listener is not None:
            listener.stop()
        for handler in handlers:
            try:
                handler.close()
            except OSError as exc:
                _report_handler_failure("Log sink could not be closed", exc)


atexit.register(shutdown_logging)
