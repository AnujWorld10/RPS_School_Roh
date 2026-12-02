"""Helpers for attaching HTTP request context to log records."""

from __future__ import annotations

import logging
from contextvars import ContextVar, Token
from dataclasses import dataclass

from fastapi import Request


@dataclass(slots=True)
class RequestLogContext:
    request_id: str
    user_id: int | str | None = None


_request_context: ContextVar[RequestLogContext | None] = ContextVar(
    "request_log_context",
    default=None,
)


def bind_request_context(context: RequestLogContext) -> Token[RequestLogContext | None]:
    return _request_context.set(context)


def reset_request_context(token: Token[RequestLogContext | None]) -> None:
    _request_context.reset(token)


def set_current_user_id(user_id: int | str) -> None:
    context = _request_context.get()
    if context is not None:
        context.user_id = user_id


class RequestContextFilter(logging.Filter):
    """Attach the active request context to records before they leave the request thread."""

    def filter(self, record: logging.LogRecord) -> bool:
        context = _request_context.get()
        if context is None:
            return True
        if getattr(record, "request_id", None) is None:
            record.request_id = context.request_id
        if (
            getattr(record, "user_id", None) is None
            and getattr(record, "actor_user_id", None) is None
            and context.user_id is not None
        ):
            record.user_id = context.user_id
        return True


def resolve_endpoint(request: Request) -> str | None:
    """Return the FastAPI route name, if available."""
    route = request.scope.get("route")
    if route is None:
        return None
    return getattr(route, "name", None)


def resolve_path_template(request: Request) -> str:
    """Return a route template, never a raw unmatched path containing user input."""
    route = request.scope.get("route")
    if route is not None and getattr(route, "path", None):
        return route.path
    return "/<unmatched>"


def request_log_extra(request: Request, **fields: object) -> dict[str, object]:
    """Build a standard ``extra`` dict for request-scoped log records."""
    context = _request_context.get()
    extra = {
        "request_id": getattr(request.state, "request_id", None)
        or (context.request_id if context else None),
        "method": request.method,
        "path": resolve_path_template(request),
        "endpoint": resolve_endpoint(request),
        "client_ip": request.client.host if request.client else None,
    }
    user_id = getattr(request.state, "user_id", None)
    if user_id is None and context is not None:
        user_id = context.user_id
    if user_id is not None and fields.get("actor_user_id") is None:
        extra["user_id"] = user_id
    extra.update(fields)
    return extra
