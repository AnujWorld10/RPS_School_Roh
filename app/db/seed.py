import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.permissions import DEFAULT_PERMISSIONS, DEFAULT_ROLES, ROLE_PERMISSION_MAP
from app.core.security import hash_password, validate_password_strength
from app.db.session import SessionLocal
from app.models.academics import GradingRule
from app.models.business_id_sequence import BusinessIDSequence
from app.models.class_model import Class
from app.models.enums import ClassStatus, UserStatus
from app.models.permission import Permission, RolePermission
from app.models.role import Role, UserRole
from app.models.student import Student
from app.models.subject import ClassSubject, Subject
from app.models.teacher import Teacher
from app.models.user import User
from app.repositories.tokens import RefreshTokenRepository

DEFAULT_CLASSES: list[tuple[str, str | None, str, int]] = [
    ("Nursery", "A", "2026-2027", 40),
    ("LKG", "A", "2026-2027", 40),
    ("UKG", "A", "2026-2027", 40),
    ("1st Grade", "A", "2026-2027", 40),
    ("2nd Grade", "A", "2026-2027", 40),
    ("3rd Grade", "A", "2026-2027", 40),
    ("4th Grade", "A", "2026-2027", 40),
    ("5th Grade", "A", "2026-2027", 40),
    ("6th Grade", "A", "2026-2027", 40),
    ("7th Grade", "A", "2026-2027", 40),
    ("8th Grade", "A", "2026-2027", 40),
    ("9th Grade", "A", "2026-2027", 40),
    ("10th Grade", "A", "2026-2027", 40),
    ("11th Grade", "A", "2026-2027", 40),
    ("12th Grade", "A", "2026-2027", 40),
]

CURRICULUM_SUBJECTS = (
    ("ENG", "English", "Language"),
    ("HIN", "Hindi", "Language"),
    ("MATH", "Mathematics", "Core"),
    ("EVS", "Environmental Studies", "Core"),
    ("SCI", "Science", "Core"),
    ("SOC", "Social Studies", "Core"),
    ("COMP", "Computer Science", "Technology"),
    ("ART", "Art and Craft", "Creative"),
    ("PE", "Physical Education", "Wellbeing"),
    ("PHY", "Physics", "Science"),
    ("CHEM", "Chemistry", "Science"),
    ("BIO", "Biology", "Science"),
    ("MATH_SCI", "Mathematics", "Science"),
    ("ACC", "Accountancy", "Commerce"),
    ("BUS", "Business Studies", "Commerce"),
    ("MATH_COM", "Mathematics", "Commerce"),
    ("ECON_COM", "Economics", "Commerce"),
    ("HIST", "History", "Humanities"),
    ("GEO", "Geography", "Humanities"),
    ("POL", "Political Science", "Humanities"),
    ("ECON_HUM", "Economics", "Humanities"),
)

_GRADE_SUBJECTS = {
    "Nursery": ("ENG", "MATH", "EVS", "ART", "PE"),
    "LKG": ("ENG", "MATH", "EVS", "ART", "PE"),
    "UKG": ("ENG", "HIN", "MATH", "EVS", "ART", "PE"),
    "primary": ("ENG", "HIN", "MATH", "EVS", "COMP", "ART", "PE"),
    "middle": ("ENG", "HIN", "MATH", "SCI", "SOC", "COMP", "PE"),
    "secondary": ("ENG", "HIN", "MATH", "SCI", "SOC", "COMP", "PE"),
    "senior_common": ("ENG", "PE"),
}

_SENIOR_STREAM_SUBJECTS = {
    "science": ("PHY", "CHEM", "MATH_SCI", "BIO", "COMP"),
    "commerce": ("ACC", "BUS", "ECON_COM", "MATH_COM"),
    "humanities": ("HIST", "GEO", "POL", "ECON_HUM"),
}
_GRADE_ORDINALS = {
    "1st Grade": 1,
    "2nd Grade": 2,
    "3rd Grade": 3,
    "4th Grade": 4,
    "5th Grade": 5,
    "6th Grade": 6,
    "7th Grade": 7,
    "8th Grade": 8,
    "9th Grade": 9,
    "10th Grade": 10,
}

logger = logging.getLogger("app.seed")


def seed_database(session: Session | None = None) -> None:
    """
    Seed default roles, permissions, and super admin user.

    Args:
        session: Optional session (for tests). Uses ``SessionLocal`` when omitted.
    """
    owns_session = session is None
    if owns_session:
        session = SessionLocal()
    try:
        _seed_roles_and_permissions(session)
        _seed_super_admin(session)
        _seed_business_id_sequences(session)
        _seed_classes(session)
        _seed_grading_rules(session)
        if owns_session:
            _seed_curriculum(session)
        session.commit()
    except Exception:
        session.rollback()
        logger.exception("database seed failed")
        raise
    finally:
        if owns_session:
            session.close()


def _seed_roles_and_permissions(session: Session) -> None:
    role_map: dict[str, Role] = {}
    for code, name, description in DEFAULT_ROLES:
        role = session.scalar(select(Role).where(Role.code == code))
        if not role:
            role = Role(code=code, name=name, description=description, is_active=True)
            session.add(role)
            session.flush()
        role_map[code] = role

    permission_map: dict[str, Permission] = {}
    for code, module, action in DEFAULT_PERMISSIONS:
        permission = session.scalar(select(Permission).where(Permission.code == code))
        if not permission:
            permission = Permission(code=code, module=module, action=action)
            session.add(permission)
            session.flush()
        permission_map[code] = permission

    for role_code, permission_codes in ROLE_PERMISSION_MAP.items():
        role = role_map[role_code]
        for permission_code in permission_codes:
            permission = permission_map[permission_code]
            exists = session.scalar(
                select(RolePermission).where(
                    RolePermission.role_id == role.id,
                    RolePermission.permission_id == permission.id,
                )
            )
            if not exists:
                session.add(RolePermission(role_id=role.id, permission_id=permission.id))


def _seed_super_admin(session: Session) -> None:
    settings = get_settings()
    if settings.initial_admin_email is None or settings.initial_admin_password is None:
        logger.info("initial admin credentials are not configured; skipping admin bootstrap")
        return

    email = str(settings.initial_admin_email)
    password = settings.initial_admin_password.get_secret_value()
    validate_password_strength(password)
    role = session.scalar(select(Role).where(Role.code == "SUPER_ADMIN"))
    if not role:
        return

    user = session.scalar(select(User).where(User.email == email))
    if user:
        if any(existing_role.id == role.id for existing_role in user.roles):
            user.password_hash = hash_password(password)
            user.status = UserStatus.ACTIVE.value
            session.add(user)
            RefreshTokenRepository(session).revoke_all_for_user(user.id)
            logger.info("updated configured initial super admin credentials: %s", email)
        return

    user = User(
        first_name="Super",
        last_name="Admin",
        email=email,
        phone=None,
        password_hash=hash_password(password),
        status=UserStatus.ACTIVE.value,
    )
    session.add(user)
    session.flush()
    session.add(UserRole(user_id=user.id, role_id=role.id))
    logger.info("seeded initial super admin user: %s", email)


def _seed_business_id_sequences(session: Session) -> None:
    sequence = session.get(BusinessIDSequence, "student")
    if sequence is None:
        existing_codes = session.scalars(
            select(Student.student_code).where(Student.student_code.like("RPS%"))
        )
        last_value = max(
            (int(code[3:]) for code in existing_codes if len(code) == 8 and code[3:].isdigit()),
            default=0,
        )
        session.add(
            BusinessIDSequence(
                sequence_name="student",
                last_value=last_value,
            )
        )
    sequence = session.get(BusinessIDSequence, "teacher")
    if sequence is None:
        teacher_ids = session.execute(select(Teacher.id, Teacher.employee_no)).all()
        generated_values = [
            int(employee_no[len("RPS-TCH-") :])
            for _, employee_no in teacher_ids
            if employee_no.startswith("RPS-TCH-")
            and employee_no[len("RPS-TCH-") :].isdigit()
        ]
        last_value = max(
            [teacher_id for teacher_id, _ in teacher_ids] + generated_values,
            default=0,
        )
        session.add(
            BusinessIDSequence(
                sequence_name="teacher",
                last_value=last_value,
            )
        )


def _seed_classes(session: Session) -> None:
    """Seed catalog classes for public inquiry ``admission_for_class_id`` FK."""
    for name, section, academic_year, capacity in DEFAULT_CLASSES:
        exists = session.scalar(
            select(Class.id).where(
                Class.name == name,
                Class.section == section,
                Class.academic_year == academic_year,
                Class.deleted_at.is_(None),
            )
        )
        if exists:
            continue
        session.add(
            Class(
                name=name,
                section=section,
                academic_year=academic_year,
                capacity=capacity,
                status=ClassStatus.ACTIVE.value,
                is_active=True,
            )
        )
    logger.info("seeded default school classes (Nursery–grade 12)")


def _seed_curriculum(session: Session) -> None:
    subjects_by_code = {
        subject.code: subject
        for subject in session.scalars(select(Subject)).all()
    }
    for code, name, category in CURRICULUM_SUBJECTS:
        if code not in subjects_by_code:
            subject = Subject(code=code, name=name, category=category, subject_type="mandatory")
            session.add(subject)
            session.flush()
            subjects_by_code[code] = subject

    classes = session.scalars(
        select(Class).where(Class.deleted_at.is_(None), Class.is_active.is_(True))
    ).all()
    existing_offerings = {
        (class_id, subject_id)
        for class_id, subject_id in session.execute(
            select(ClassSubject.class_id, ClassSubject.subject_id)
        )
    }
    for school_class in classes:
        name = school_class.name.strip()
        if name in ("Nursery", "LKG", "UKG"):
            subject_codes = _GRADE_SUBJECTS[name]
            stream_by_subject: dict[str, str | None] = {}
        elif name == "11th Grade" or name == "12th Grade":
            subject_codes = _GRADE_SUBJECTS["senior_common"] + tuple(
                code
                for stream_codes in _SENIOR_STREAM_SUBJECTS.values()
                for code in stream_codes
            )
            stream_by_subject = {
                code: stream
                for stream, stream_codes in _SENIOR_STREAM_SUBJECTS.items()
                for code in stream_codes
            }
        else:
            ordinal = _GRADE_ORDINALS.get(name)
            if ordinal is None:
                continue
            subject_codes = (
                _GRADE_SUBJECTS["primary"]
                if ordinal <= 5
                else _GRADE_SUBJECTS["middle"]
                if ordinal <= 8
                else _GRADE_SUBJECTS["secondary"]
            )
            stream_by_subject = {}

        for code in dict.fromkeys(subject_codes):
            subject = subjects_by_code[code]
            offering_key = (school_class.id, subject.id)
            if offering_key not in existing_offerings:
                session.add(
                    ClassSubject(
                        class_id=school_class.id,
                        subject_id=subject.id,
                        subject_type="mandatory",
                        stream=stream_by_subject.get(code),
                        is_active=True,
                    )
                )
                existing_offerings.add(offering_key)
    session.flush()
    logger.info("seeded the default subject catalog and class curricula")


def _seed_grading_rules(session: Session) -> None:
    if session.scalar(select(GradingRule.id).where(GradingRule.scale_code == "DEFAULT")):
        return
    for grade, minimum, maximum, description in (
        ("F", 0, 32.99, "Needs improvement"),
        ("D", 33, 39.99, "Basic"),
        ("C", 40, 49.99, "Satisfactory"),
        ("B", 50, 59.99, "Good"),
        ("A", 60, 74.99, "Very good"),
        ("A+", 75, 89.99, "Excellent"),
        ("O", 90, 100, "Outstanding"),
    ):
        session.add(
            GradingRule(
                scale_code="DEFAULT",
                grade=grade,
                minimum_percentage=minimum,
                maximum_percentage=maximum,
                description=description,
            )
        )
