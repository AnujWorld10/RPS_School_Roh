"""Structured logging for committed service operations and safe auth failures."""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING

from fastapi import Request

from app.core.logging.context import request_log_extra

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

_PENDING_SERVICE_EVENTS = "pending_service_log_events"
service_logger = logging.getLogger("app.service")
security_logger = logging.getLogger("app.security")


def queue_service_operation(
    session: Session,
    *,
    action: str,
    entity_type: str,
    entity_id: int | None,
    actor_user_id: int | None,
    request: Request | None,
) -> None:
    """Queue a minimal operation event for emission only after its transaction commits."""
    extra: dict[str, object] = {
        "event": "service.operation.committed",
        "action": action,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "actor_user_id": actor_user_id,
    }
    if request is not None:
        extra.update(request_log_extra(request, actor_user_id=actor_user_id))
    else:
        extra["request_id"] = "system"
    session.info.setdefault(_PENDING_SERVICE_EVENTS, []).append(extra)


def emit_pending_service_operations(session: Session) -> None:
    """Emit operation events queued by the transaction that just committed."""
    events = session.info.pop(_PENDING_SERVICE_EVENTS, ())
    for extra in events:
        service_logger.info("service operation committed", extra=extra)


def clear_pending_service_operations(session: Session) -> None:
    """Discard queued success events when the owning transaction rolls back."""
    session.info.pop(_PENDING_SERVICE_EVENTS, None)


def log_authentication_failure(request: Request, action: str) -> None:
    """Log an authentication failure without recording submitted credentials."""
    security_logger.warning(
        "authentication failed",
        extra=request_log_extra(
            request,
            event="auth.authentication.failed",
            auth_action=action,
        ),
    )
