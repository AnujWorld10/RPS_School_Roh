import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.core.database_errors import classify_database_exception
from app.core.exceptions import AppException
from app.core.logging.context import request_log_extra
from app.core.responses import error_response

logger = logging.getLogger("app.errors")


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppException)
    async def app_exception_handler(request: Request, exc: AppException) -> JSONResponse:
        extra = request_log_extra(request, error_code=exc.code)
        database_cause = exc.__cause__ or exc.__context__
        seen_causes: set[int] = set()
        while database_cause is not None and not isinstance(database_cause, SQLAlchemyError):
            if id(database_cause) in seen_causes:
                database_cause = None
                break
            seen_causes.add(id(database_cause))
            database_cause = database_cause.__cause__ or database_cause.__context__
        if isinstance(database_cause, SQLAlchemyError):
            failure = classify_database_exception(database_cause)
            extra.update(
                database_category=failure.kind,
                database_error_code=failure.code,
                constraint=failure.constraint,
            )
        if exc.status_code >= 500:
            logger.error(
                "application error",
                exc_info=(type(exc), exc, exc.__traceback__),
                extra={
                    **extra,
                    "event": "exception.app",
                    "exception_type": type(exc).__name__,
                },
            )
        elif exc.status_code == 409:
            logger.warning(
                "application conflict",
                extra={
                    **extra,
                    "event": "exception.conflict",
                    "exception_type": type(exc).__name__,
                },
            )
        return JSONResponse(
            status_code=exc.status_code,
            content=error_response(exc.message, exc.errors, request),
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        errors = [
            {
                "code": "VALIDATION_ERROR",
                "field": ".".join(str(loc) for loc in err.get("loc", [])),
                "message": err.get("msg", "Validation error"),
            }
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content=error_response("Validation failed", errors, request),
        )

    @app.exception_handler(IntegrityError)
    async def integrity_error_handler(request: Request, exc: IntegrityError) -> JSONResponse:
        failure = classify_database_exception(exc)
        extra = {
            **request_log_extra(request),
            "event": (
                "database.conflict" if failure.kind == "duplicate" else "database.integrity_failed"
            ),
            "exception_type": type(exc).__name__,
            "database_category": failure.kind,
            "database_error_code": failure.code,
            "constraint": failure.constraint,
        }
        if failure.kind == "duplicate":
            logger.warning("duplicate database record", extra=extra)
            return JSONResponse(
                status_code=409,
                content=error_response(
                    "Resource conflict",
                    [
                        {
                            "code": "RESOURCE_CONFLICT",
                            "message": "A resource with conflicting data already exists",
                        }
                    ],
                    request,
                ),
            )

        logger.error(
            "unexpected database integrity failure",
            exc_info=(type(exc), exc, exc.__traceback__),
            extra=extra,
        )
        return JSONResponse(
            status_code=500,
            content=error_response(
                "Internal server error",
                [{"code": "DATABASE_ERROR", "message": "The database operation failed"}],
                request,
            ),
        )

    @app.exception_handler(SQLAlchemyError)
    async def sqlalchemy_exception_handler(request: Request, exc: SQLAlchemyError) -> JSONResponse:
        failure = classify_database_exception(exc)
        extra = {
            **request_log_extra(request),
            "event": "database.connection_failed"
            if failure.kind == "connection"
            else "database.operation_failed",
            "exception_type": type(exc).__name__,
            "database_category": failure.kind,
            "database_error_code": failure.code,
            "constraint": failure.constraint,
        }
        logger.error(
            "database connection failed"
            if failure.kind == "connection"
            else "database operation failed",
            exc_info=(type(exc), exc, exc.__traceback__),
            extra=extra,
        )
        if failure.kind == "connection":
            return JSONResponse(
                status_code=503,
                content=error_response(
                    "Service unavailable",
                    [{"code": "DATABASE_UNAVAILABLE", "message": "Database is unavailable"}],
                    request,
                ),
            )
        return JSONResponse(
            status_code=500,
            content=error_response(
                "Internal server error",
                [{"code": "DATABASE_ERROR", "message": "The database operation failed"}],
                request,
            ),
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        logger.exception(
            "unhandled exception",
            exc_info=(type(exc), exc, exc.__traceback__),
            extra={**request_log_extra(request), "event": "exception.unhandled"},
        )
        return JSONResponse(
            status_code=500,
            content=error_response(
                "Internal server error",
                [{"code": "INTERNAL_SERVER_ERROR", "message": "An unexpected error occurred"}],
                request,
            ),
        )
