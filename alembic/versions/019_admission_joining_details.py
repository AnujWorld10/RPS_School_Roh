"""Store management-assigned school joining details on admissions.

Revision ID: 019_admission_joining_details
Revises: 018_teacher_profiles_assignments
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "019_admission_joining_details"
down_revision: str | None = "018_teacher_profiles_assignments"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("inquiry_admissions") as batch_op:
        batch_op.add_column(sa.Column("joining_date", sa.Date(), nullable=True))
        batch_op.add_column(sa.Column("reporting_time", sa.String(length=50), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("inquiry_admissions") as batch_op:
        batch_op.drop_column("reporting_time")
        batch_op.drop_column("joining_date")
