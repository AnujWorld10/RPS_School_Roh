import logging
import time
import uuid
from collections.abc import Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.logging.context import (
    RequestLogContext,
    bind_request_context,
    request_log_extra,
    reset_request_context,
)

logger = logging.getLogger("app.request")


class RequestIDMiddleware(BaseHTTPMiddleware):
    """Assign request IDs and log inbound/outbound HTTP traffic."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        supplied_request_id = request.headers.get("X-Request-ID")
        try:
            if supplied_request_id is None or len(supplied_request_id) > 36:
                raise ValueError
            request_id = str(uuid.UUID(supplied_request_id))
        except ValueError:
            request_id = str(uuid.uuid4())
        request.state.request_id = request_id
        context = RequestLogContext(request_id=request_id)
        request.state.log_context = context
        token = bind_request_context(context)
        try:
            base_extra = request_log_extra(request)
            logger.info(
                "request received",
                extra={**base_extra, "event": "request.received"},
            )

            start = time.perf_counter()
            response = await call_next(request)

            duration_ms = round((time.perf_counter() - start) * 1000, 2)
            response_size = response.headers.get("content-length")
            response.headers["X-Request-ID"] = request_id

            log_extra = {
                **request_log_extra(request),
                "event": "request.completed",
                "status_code": response.status_code,
                "duration_ms": duration_ms,
                "response_size": int(response_size) if response_size else None,
            }

            if response.status_code >= 500:
                logger.warning("request completed", extra=log_extra)
            else:
                logger.info("request completed", extra=log_extra)

            return response
        finally:
            reset_request_context(token)
