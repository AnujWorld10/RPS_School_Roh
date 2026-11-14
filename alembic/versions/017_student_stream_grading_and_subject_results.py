"""Add student streams, class grading scales, and subject results.

Revision ID: 017_student_stream_grading
Revises: 016_subject_results_management
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

_BIGINT_PK = sa.BigInteger().with_variant(sa.Integer(), "sqlite")

revision: str = "017_student_stream_grading"
down_revision: str | None = "016_subject_results_management"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("students", sa.Column("stream", sa.String(30), nullable=True))
    op.add_column(
        "classes",
        sa.Column(
            "grading_scale_code",
            sa.String(50),
            nullable=False,
            server_default="DEFAULT",
        ),
    )
    op.create_table(
        "student_subject_results",
        sa.Column("id", _BIGINT_PK, autoincrement=True, nullable=False),
        sa.Column("examination_subject_id", sa.BigInteger(), nullable=False),
        sa.Column("student_id", sa.BigInteger(), nullable=False),
        sa.Column("max_marks", sa.Numeric(8, 2), nullable=False),
        sa.Column("obtained_marks", sa.Numeric(8, 2), nullable=False),
        sa.Column("percentage", sa.Numeric(5, 2), nullable=False),
        sa.Column("grade", sa.String(10), nullable=False),
        sa.Column("result_status", sa.String(10), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("max_marks > 0", name="ck_student_subject_result_max_positive"),
        sa.CheckConstraint(
            "obtained_marks >= 0 AND obtained_marks <= max_marks",
            name="ck_student_subject_result_obtained_range",
        ),
        sa.CheckConstraint(
            "percentage >= 0 AND percentage <= 100",
            name="ck_student_subject_result_percentage_range",
        ),
        sa.CheckConstraint(
            "result_status IN ('PASS', 'FAIL')",
            name="ck_student_subject_result_status",
        ),
        sa.ForeignKeyConstraint(
            ["examination_subject_id"],
            ["examination_subjects.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(["student_id"], ["students.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "examination_subject_id",
            "student_id",
            name="uq_student_subject_result",
        ),
    )
    op.create_index(
        "ix_student_subject_results_examination_subject_id",
        "student_subject_results",
        ["examination_subject_id"],
    )
    op.create_index(
        "ix_student_subject_results_student_id",
        "student_subject_results",
        ["student_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_student_subject_results_student_id",
        table_name="student_subject_results",
    )
    op.drop_index(
        "ix_student_subject_results_examination_subject_id",
        table_name="student_subject_results",
    )
    op.drop_table("student_subject_results")
    op.drop_column("classes", "grading_scale_code")
    op.drop_column("students", "stream")
