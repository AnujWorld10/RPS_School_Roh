from collections.abc import Generator
from contextlib import contextmanager

from sqlalchemy.orm import Session

from app.core.logging.service_events import (
    clear_pending_service_operations,
    emit_pending_service_operations,
)


@contextmanager
def transaction(session: Session) -> Generator[Session, None, None]:
    try:
        yield session
        session.commit()
    except Exception:
        clear_pending_service_operations(session)
        session.rollback()
        raise
    emit_pending_service_operations(session)
