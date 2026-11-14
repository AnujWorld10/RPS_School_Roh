"""Expand teacher profiles, generate employee IDs, and allow multiple class sections.

Revision ID: 018_teacher_profiles_assignments
Revises: 017_student_stream_grading
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "018_teacher_profiles_assignments"
down_revision: str | None = "017_student_stream_grading"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TEACHER_PERMISSIONS = (
    ("teachers.read_own_profile", "teachers", "read_own_profile"),
    ("teachers.update_own_profile", "teachers", "update_own_profile"),
    ("students.read_assigned", "students", "read_assigned"),
    ("students.update_assigned", "students", "update_assigned"),
)


def upgrade() -> None:
    bind = op.get_bind()
    existing_columns = {
        column["name"] for column in sa.inspect(bind).get_columns("teachers")
    }
    profile_columns = (
        sa.Column("middle_name", sa.String(100), nullable=True),
        sa.Column("alternate_phone", sa.String(30), nullable=True),
        sa.Column("date_of_birth", sa.Date(), nullable=True),
        sa.Column("gender", sa.String(30), nullable=True),
        sa.Column("designation", sa.String(100), nullable=True),
        sa.Column("department", sa.String(100), nullable=True),
        sa.Column("qualification", sa.String(255), nullable=True),
        sa.Column("experience_years", sa.Numeric(4, 1), nullable=True),
        sa.Column("employment_type", sa.String(30), nullable=True),
        sa.Column("permanent_address", sa.Text(), nullable=True),
        sa.Column("current_address", sa.Text(), nullable=True),
        sa.Column("city", sa.String(100), nullable=True),
        sa.Column("state", sa.String(100), nullable=True),
        sa.Column("postal_code", sa.String(20), nullable=True),
    )
    for column in profile_columns:
        if column.name not in existing_columns:
            op.add_column("teachers", column)

    class_indexes = {
        index.get("name") for index in sa.inspect(bind).get_indexes("classes")
    }
    if "ix_classes_class_teacher_id" not in class_indexes:
        op.create_index(
            "ix_classes_class_teacher_id",
            "classes",
            ["class_teacher_id"],
        )

    unique_constraints = {
        constraint.get("name")
        for constraint in sa.inspect(bind).get_unique_constraints("classes")
    }
    if "uq_classes_class_teacher" in unique_constraints:
        with op.batch_alter_table("classes") as batch_op:
            batch_op.drop_constraint("uq_classes_class_teacher", type_="unique")

    teacher_rows = bind.execute(
        sa.text("SELECT id, employee_no FROM teachers")
    ).all()
    generated_values = [
        int(employee_no[len("RPS-TCH-") :])
        for _, employee_no in teacher_rows
        if employee_no.startswith("RPS-TCH-")
        and employee_no[len("RPS-TCH-") :].isdigit()
    ]
    teacher_last_value = max(
        [teacher_id for teacher_id, _ in teacher_rows] + generated_values,
        default=0,
    )
    sequences = sa.table(
        "business_id_sequences",
        sa.column("sequence_name", sa.String(50)),
        sa.column("last_value", sa.Integer()),
    )
    sequence_value = bind.execute(
        sa.select(sequences.c.sequence_name).where(
            sequences.c.sequence_name == "teacher"
        )
    ).first()
    if sequence_value is None:
        bind.execute(
            sequences.insert().values(
                sequence_name="teacher",
                last_value=teacher_last_value,
            )
        )
    else:
        current_value = bind.execute(
            sa.select(sequences.c.last_value).where(
                sequences.c.sequence_name == "teacher"
            )
        ).scalar_one()
        if current_value < teacher_last_value:
            bind.execute(
                sequences.update()
                .where(sequences.c.sequence_name == "teacher")
                .values(last_value=teacher_last_value)
            )

    permissions = sa.table(
        "permissions",
        sa.column("id", sa.BigInteger()),
        sa.column("code", sa.String(100)),
        sa.column("module", sa.String(100)),
        sa.column("action", sa.String(50)),
    )
    role_permissions = sa.table(
        "role_permissions",
        sa.column("role_id", sa.BigInteger()),
        sa.column("permission_id", sa.BigInteger()),
    )
    roles = sa.table("roles", sa.column("id", sa.BigInteger()), sa.column("code", sa.String(50)))
    for code, module, action in _TEACHER_PERMISSIONS:
        permission_id = bind.execute(
            sa.select(permissions.c.id).where(permissions.c.code == code)
        ).scalar()
        if permission_id is None:
            bind.execute(permissions.insert().values(code=code, module=module, action=action))
            permission_id = bind.execute(
                sa.select(permissions.c.id).where(permissions.c.code == code)
            ).scalar()
        teacher_role_id = bind.execute(
            sa.select(roles.c.id).where(roles.c.code == "TEACHER")
        ).scalar()
        if teacher_role_id is not None and bind.execute(
            sa.select(role_permissions.c.role_id).where(
                role_permissions.c.role_id == teacher_role_id,
                role_permissions.c.permission_id == permission_id,
            )
        ).first() is None:
            bind.execute(
                role_permissions.insert().values(
                    role_id=teacher_role_id,
                    permission_id=permission_id,
                )
            )

    teacher_role_id = bind.execute(
        sa.select(roles.c.id).where(roles.c.code == "TEACHER")
    ).scalar()
    if teacher_role_id is not None:
        legacy_codes = ("students.create", "students.read", "students.update", "teachers.read")
        legacy_permission_ids = bind.execute(
            sa.select(permissions.c.id).where(permissions.c.code.in_(legacy_codes))
        ).scalars().all()
        for permission_id in legacy_permission_ids:
            bind.execute(
                role_permissions.delete().where(
                    role_permissions.c.role_id == teacher_role_id,
                    role_permissions.c.permission_id == permission_id,
                )
            )


def downgrade() -> None:
    bind = op.get_bind()
    duplicate_class_teacher = bind.execute(
        sa.text(
            "SELECT class_teacher_id FROM classes "
            "WHERE class_teacher_id IS NOT NULL "
            "GROUP BY class_teacher_id HAVING COUNT(*) > 1"
        )
    ).first()
    if duplicate_class_teacher is not None:
        raise RuntimeError(
            "Cannot downgrade while a teacher is assigned as class teacher to multiple classes."
        )

    permissions = sa.table(
        "permissions",
        sa.column("id", sa.BigInteger()),
        sa.column("code", sa.String(100)),
    )
    role_permissions = sa.table(
        "role_permissions",
        sa.column("role_id", sa.BigInteger()),
        sa.column("permission_id", sa.BigInteger()),
    )
    roles = sa.table("roles", sa.column("id", sa.BigInteger()), sa.column("code", sa.String(50)))
    teacher_role_id = bind.execute(
        sa.select(roles.c.id).where(roles.c.code == "TEACHER")
    ).scalar()
    if teacher_role_id is not None:
        for code in ("students.create", "students.read", "students.update", "teachers.read"):
            permission_id = bind.execute(
                sa.select(permissions.c.id).where(permissions.c.code == code)
            ).scalar()
            if permission_id is not None and bind.execute(
                sa.select(role_permissions.c.role_id).where(
                    role_permissions.c.role_id == teacher_role_id,
                    role_permissions.c.permission_id == permission_id,
                )
            ).first() is None:
                bind.execute(
                    role_permissions.insert().values(
                        role_id=teacher_role_id,
                        permission_id=permission_id,
                    )
                )

    permission_ids = bind.execute(
        sa.select(permissions.c.id).where(
            permissions.c.code.in_([item[0] for item in _TEACHER_PERMISSIONS])
        )
    ).scalars().all()
    for permission_id in permission_ids:
        bind.execute(
            role_permissions.delete().where(
                role_permissions.c.permission_id == permission_id
            )
        )
        bind.execute(permissions.delete().where(permissions.c.id == permission_id))

    sequences = sa.table(
        "business_id_sequences",
        sa.column("sequence_name", sa.String(50)),
    )
    bind.execute(sequences.delete().where(sequences.c.sequence_name == "teacher"))
    unique_constraints = {
        constraint.get("name")
        for constraint in sa.inspect(bind).get_unique_constraints("classes")
    }
    if "uq_classes_class_teacher" not in unique_constraints:
        with op.batch_alter_table("classes") as batch_op:
            batch_op.create_unique_constraint("uq_classes_class_teacher", ["class_teacher_id"])
    indexes = {index.get("name") for index in sa.inspect(bind).get_indexes("classes")}
    if "ix_classes_class_teacher_id" in indexes:
        op.drop_index("ix_classes_class_teacher_id", table_name="classes")
    for name in (
        "postal_code",
        "state",
        "city",
        "current_address",
        "permanent_address",
        "employment_type",
        "experience_years",
        "designation",
        "gender",
        "date_of_birth",
        "alternate_phone",
        "middle_name",
    ):
        op.drop_column("teachers", name)
