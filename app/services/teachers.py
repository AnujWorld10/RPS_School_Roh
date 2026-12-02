from datetime import UTC, datetime

from fastapi import Request
from fastapi.encoders import jsonable_encoder
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.database_errors import classify_database_exception
from app.core.exceptions import (
    AuthorizationException,
    BusinessRuleException,
    ConflictException,
    NotFoundException,
)
from app.core.pagination import PaginatedResult, PaginationParams
from app.core.security import hash_password, validate_password_strength
from app.core.transactions import transaction
from app.models.audit_log import AuditLog
from app.models.class_model import Class
from app.models.enums import TeacherStatus, UserStatus
from app.models.role import Role
from app.models.subject import Subject
from app.models.teacher import Teacher, TeacherAttendance, TeacherClass, TeacherSalaryPayment
from app.models.user import User
from app.repositories.classes import ClassRepository
from app.repositories.subjects import (
    ClassSubjectRepository,
    TeacherClassSubjectRepository,
    active_teacher_exists,
)
from app.repositories.teachers import (
    TeacherAssignmentRepository,
    TeacherAttendanceRepository,
    TeacherRepository,
    TeacherSalaryPaymentRepository,
    TeacherSalaryRepository,
)
from app.repositories.users import UserRepository
from app.schemas.subjects import TeacherClassSubjectAssignRequest
from app.schemas.teachers import (
    AttendanceCreateRequest,
    ClassAssignRequest,
    SalaryPaymentCreateRequest,
    SubjectAssignRequest,
    TeacherCreateRequest,
    TeacherSelfUpdateRequest,
    TeacherUpdateRequest,
)
from app.services.audit import AuditService
from app.utils.business_ids import generate_teacher_code


class TeacherService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.repo = TeacherRepository(session)
        self.users = UserRepository(session)
        self.classes = ClassRepository(session)
        self.assignments = TeacherAssignmentRepository(session)
        self.class_subjects = ClassSubjectRepository(session)
        self.teacher_class_subjects = TeacherClassSubjectRepository(session)
        self.attendance_repo = TeacherAttendanceRepository(session)
        self.salary_repo = TeacherSalaryRepository(session)
        self.payment_repo = TeacherSalaryPaymentRepository(session)
        self.audit = AuditService(session)

    def create_teacher(
        self,
        payload: TeacherCreateRequest,
        actor_id: int,
        request: Request,
    ) -> Teacher:
        with transaction(self.session):
            if self.session.scalar(
                select(Teacher.id).where(Teacher.email == str(payload.email))
            ):
                raise ConflictException("Teacher email already exists", field="email")
            if payload.phone and self.session.scalar(
                select(Teacher.id).where(Teacher.phone == payload.phone)
            ):
                raise ConflictException("Teacher phone already exists", field="phone")
            user = None
            if payload.user_id is not None:
                user = self.session.scalar(
                    select(User)
                    .options(selectinload(User.roles))
                    .where(User.id == payload.user_id, User.deleted_at.is_(None))
                )
                if user is None:
                    raise NotFoundException("Linked teacher account not found")
                if user.status != UserStatus.ACTIVE.value or not any(
                    role.code == "TEACHER" and role.is_active for role in user.roles
                ):
                    raise BusinessRuleException(
                        "The linked account must be active and have the TEACHER role"
                    )
                if user.email.lower() != str(payload.email).lower():
                    raise BusinessRuleException(
                        "Teacher work email must match the linked account email"
                    )
                if self.session.scalar(select(Teacher.id).where(Teacher.user_id == user.id)):
                    raise ConflictException("The selected user is already linked to a teacher")
            elif payload.initial_password is not None:
                validate_password_strength(payload.initial_password)
                if self.users.email_exists(str(payload.email)):
                    raise ConflictException(
                        "An account already uses this email; provide its user_id to link it",
                        field="email",
                    )
                if payload.phone and self.users.phone_exists(payload.phone):
                    raise ConflictException(
                        "An account already uses this phone number",
                        field="phone",
                    )
                teacher_role = self.session.scalar(
                    select(Role).where(Role.code == "TEACHER", Role.is_active.is_(True))
                )
                if teacher_role is None:
                    raise BusinessRuleException("The TEACHER role is not configured")
                user = User(
                    first_name=payload.first_name,
                    last_name=payload.last_name,
                    email=str(payload.email),
                    phone=payload.phone,
                    password_hash=hash_password(payload.initial_password),
                    status=UserStatus.ACTIVE.value,
                )
                user.roles.append(teacher_role)
                self.session.add(user)
                self.session.flush()

            teacher = self.repo.create(
                Teacher(
                    user_id=user.id if user else None,
                    employee_no=generate_teacher_code(self.session),
                    first_name=payload.first_name,
                    middle_name=payload.middle_name,
                    last_name=payload.last_name,
                    email=str(payload.email),
                    phone=payload.phone,
                    alternate_phone=payload.alternate_phone,
                    date_of_birth=payload.date_of_birth,
                    gender=payload.gender,
                    designation=payload.designation,
                    department=payload.department,
                    qualification=payload.qualification,
                    experience_years=payload.experience_years,
                    employment_type=payload.employment_type,
                    permanent_address=payload.permanent_address,
                    current_address=payload.current_address,
                    city=payload.city,
                    state=payload.state,
                    postal_code=payload.postal_code,
                    joining_date=payload.joining_date,
                    status=TeacherStatus.ACTIVE.value,
                )
            )
            self.audit.log(
                action="teacher.create",
                entity_type="teacher",
                entity_id=teacher.id,
                actor_user_id=actor_id,
                new_values={
                    "employee_no": teacher.employee_no,
                    "user_id": teacher.user_id,
                },
                request=request,
            )
            return teacher

    def list_teachers(
        self,
        params: PaginationParams,
        status: str | None = None,
        search: str | None = None,
    ) -> PaginatedResult:
        return self.repo.list_filtered(params, status, search)

    def get_teacher(self, teacher_id: int) -> Teacher:
        teacher = self.repo.get_by_id(teacher_id)
        if not teacher:
            raise NotFoundException("Teacher not found")
        return teacher

    def update_teacher(
        self,
        teacher_id: int,
        payload: TeacherUpdateRequest,
        actor_id: int,
        request: Request,
    ) -> Teacher:
        teacher = self.get_teacher(teacher_id)
        if teacher.status == TeacherStatus.RESIGNED.value and payload.status not in (
            None,
            TeacherStatus.ACTIVE,
        ):
            raise BusinessRuleException("Cannot update resigned teacher without override")
        with transaction(self.session):
            values = payload.model_dump(exclude_unset=True)
            required_fields = {"first_name", "last_name", "email", "status"}
            if any(field in required_fields and value is None for field, value in values.items()):
                raise BusinessRuleException("Required teacher fields cannot be cleared")
            if values.get("email") is not None and self.session.scalar(
                select(Teacher.id).where(
                    Teacher.email == str(values["email"]),
                    Teacher.id != teacher.id,
                )
            ):
                raise ConflictException("Teacher email already exists", field="email")
            if values.get("phone") and self.session.scalar(
                select(Teacher.id).where(
                    Teacher.phone == values["phone"],
                    Teacher.id != teacher.id,
                )
            ):
                raise ConflictException("Teacher phone already exists", field="phone")
            if teacher.user_id is not None:
                if values.get("email") is not None and self.users.email_exists(
                    str(values["email"]), exclude_id=teacher.user_id
                ):
                    raise ConflictException("User email already exists", field="email")
                if values.get("phone") and self.users.phone_exists(
                    values["phone"], exclude_id=teacher.user_id
                ):
                    raise ConflictException("User phone already exists", field="phone")
            old_values = {field: getattr(teacher, field) for field in values}
            nullable_fields = {
                "phone",
                "joining_date",
                "alternate_phone",
                "date_of_birth",
                "gender",
                "designation",
                "department",
                "qualification",
                "experience_years",
                "employment_type",
                "permanent_address",
                "current_address",
                "city",
                "state",
                "postal_code",
            }
            for field, value in values.items():
                if value is None and field not in nullable_fields:
                    continue
                if field == "email" and value is not None:
                    value = str(value)
                elif field == "status" and value is not None:
                    value = value.value
                setattr(teacher, field, value)
            if teacher.user_id is not None:
                user = self.session.get(User, teacher.user_id)
                if user is None:
                    raise NotFoundException("Linked teacher account not found")
                for teacher_field, user_field in (
                    ("first_name", "first_name"),
                    ("last_name", "last_name"),
                    ("email", "email"),
                    ("phone", "phone"),
                ):
                    if teacher_field in values:
                        setattr(user, user_field, getattr(teacher, teacher_field))
            teacher = self.repo.update(teacher)
            self.audit.log(
                action="teacher.update",
                entity_type="teacher",
                entity_id=teacher.id,
                actor_user_id=actor_id,
                old_values=jsonable_encoder(old_values),
                new_values=jsonable_encoder({field: getattr(teacher, field) for field in values}),
                request=request,
            )
            return teacher

    def get_teacher_for_user(self, user: User) -> Teacher:
        teacher = self.session.scalar(select(Teacher).where(Teacher.user_id == user.id))
        if not teacher or teacher.status != TeacherStatus.ACTIVE.value:
            raise AuthorizationException("No active teacher profile is linked to this account")
        return teacher

    def update_own_profile(
        self,
        payload: TeacherSelfUpdateRequest,
        user: User,
        request: Request,
    ) -> Teacher:
        teacher = self.get_teacher_for_user(user)
        values = payload.model_dump(exclude_unset=True)
        if not values:
            raise BusinessRuleException("At least one profile field must be provided")
        if "email" in values and values["email"] is None:
            raise BusinessRuleException("Work email cannot be cleared")
        if "email" in values and values["email"] is not None:
            email = str(values["email"])
            if self.session.scalar(
                select(Teacher.id).where(Teacher.email == email, Teacher.id != teacher.id)
            ):
                raise ConflictException("Teacher email already exists", field="email")
            if self.users.email_exists(email, exclude_id=user.id):
                raise ConflictException("User email already exists", field="email")
            values["email"] = email
        if "phone" in values and values["phone"] is not None:
            phone = values["phone"]
            if self.session.scalar(
                select(Teacher.id).where(Teacher.phone == phone, Teacher.id != teacher.id)
            ):
                raise ConflictException("Teacher phone already exists", field="phone")
            if self.users.phone_exists(phone, exclude_id=user.id):
                raise ConflictException("User phone already exists", field="phone")

        old_values = {field: getattr(teacher, field) for field in values}
        with transaction(self.session):
            for field, value in values.items():
                if field in {"email", "phone"}:
                    setattr(user, field, value)
                setattr(teacher, field, value)
            self.session.flush()
            self.audit.log(
                action="teacher.profile.update",
                entity_type="teacher",
                entity_id=teacher.id,
                actor_user_id=user.id,
                old_values=jsonable_encoder(old_values),
                new_values=jsonable_encoder(values),
                request=request,
            )
            self.session.refresh(teacher)
            return teacher

    def assign_subject(
        self,
        teacher_id: int,
        payload: SubjectAssignRequest,
        actor_id: int,
        request: Request,
    ):
        self.get_teacher(teacher_id)
        subject = self.assignments.get_subject(payload.subject_id)
        if not subject or not subject.is_active:
            raise NotFoundException("Active subject not found; provide an existing subject ID")
        if self.assignments.subject_exists(teacher_id, payload.subject_id):
            raise ConflictException("Subject already assigned to teacher")
        with transaction(self.session):
            assignment = self.assignments.assign_subject(teacher_id, payload.subject_id)
            self.audit.log(
                action="teacher.assign_subject",
                entity_type="teacher",
                entity_id=teacher_id,
                actor_user_id=actor_id,
                new_values={"subject_id": payload.subject_id},
                request=request,
            )
            return assignment

    def list_subjects(self, teacher_id: int):
        self.get_teacher(teacher_id)
        return self.assignments.list_subjects(teacher_id)

    def assign_class_subject(
        self,
        teacher_id: int,
        payload: TeacherClassSubjectAssignRequest,
        actor_id: int,
        request: Request,
    ) -> None:
        try:
            with transaction(self.session):
                school_class = self.classes.get_active_for_update(payload.class_id)
                if not school_class:
                    raise NotFoundException("Class not found")
                if not active_teacher_exists(self.session, teacher_id):
                    raise NotFoundException("Active teacher not found")
                if not self.class_subjects.has_active_offering(
                    payload.class_id,
                    payload.subject_id,
                ):
                    raise BusinessRuleException(
                        "An active subject offering for the selected class is required"
                    )
                if self.teacher_class_subjects.has_assignment(
                    teacher_id,
                    payload.class_id,
                    payload.subject_id,
                ):
                    raise ConflictException("Teacher is already assigned to this class subject")
                self.teacher_class_subjects.add(
                    teacher_id,
                    payload.class_id,
                    payload.subject_id,
                )
                if self.session.get(TeacherClass, (teacher_id, payload.class_id)) is None:
                    self.session.add(TeacherClass(teacher_id=teacher_id, class_id=payload.class_id))
                self.audit.log(
                    action="teacher.class_subject.assign",
                    entity_type="teacher",
                    entity_id=teacher_id,
                    actor_user_id=actor_id,
                    new_values={
                        "class_id": payload.class_id,
                        "subject_id": payload.subject_id,
                    },
                    request=request,
                )
        except IntegrityError as exc:
            if classify_database_exception(exc).kind != "duplicate":
                raise
            raise ConflictException("Teacher is already assigned to this class subject") from exc

    def remove_class_subject(
        self,
        teacher_id: int,
        class_id: int,
        subject_id: int,
        actor_id: int,
        request: Request,
    ) -> None:
        with transaction(self.session):
            self.get_teacher(teacher_id)
            if not self.teacher_class_subjects.remove(teacher_id, class_id, subject_id):
                raise NotFoundException("Teacher is not assigned to this class subject")
            self.audit.log(
                action="teacher.class_subject.remove",
                entity_type="teacher",
                entity_id=teacher_id,
                actor_user_id=actor_id,
                old_values={"class_id": class_id, "subject_id": subject_id},
                request=request,
            )

    def list_class_subjects(self, teacher_id: int):
        self.get_teacher(teacher_id)
        return self.teacher_class_subjects.list_for_teacher(teacher_id)

    def assignment_history(self, teacher_id: int) -> list[dict]:
        self.get_teacher(teacher_id)
        events = self.session.scalars(
            select(AuditLog)
            .where(
                or_(
                    (
                        (AuditLog.entity_type == "teacher")
                        & (AuditLog.entity_id == teacher_id)
                        & AuditLog.action.in_(
                            ("teacher.class_subject.assign", "teacher.class_subject.remove")
                        )
                    ),
                    (AuditLog.entity_type == "class")
                    & AuditLog.action.in_(
                        ("class.class_teacher.assign", "class.class_teacher.remove")
                    ),
                )
            )
            .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        ).all()
        history = []
        for event in events:
            if event.entity_type == "teacher":
                values = event.new_values if event.action.endswith(".assign") else event.old_values
                if not values:
                    continue
                school_class = self.session.get(Class, values["class_id"])
                subject = self.session.get(Subject, values["subject_id"])
                history.append(
                    {
                        "assignment_type": "subject",
                        "action": "assigned" if event.action.endswith(".assign") else "unassigned",
                        "class_id": values["class_id"],
                        "class_name": school_class.name if school_class else None,
                        "section": school_class.section if school_class else None,
                        "academic_year": school_class.academic_year if school_class else None,
                        "subject_id": values["subject_id"],
                        "subject_name": subject.name if subject else None,
                        "changed_at": event.created_at,
                        "changed_by": event.actor_user_id,
                    }
                )
                continue

            old_teacher_id = (event.old_values or {}).get("teacher_id")
            new_teacher_id = (event.new_values or {}).get("teacher_id")
            school_class = self.session.get(Class, event.entity_id)
            if not school_class:
                continue
            for changed_teacher_id, action in (
                (old_teacher_id, "unassigned"),
                (new_teacher_id, "assigned"),
            ):
                if changed_teacher_id != teacher_id:
                    continue
                history.append(
                    {
                        "assignment_type": "class_teacher",
                        "action": action,
                        "class_id": school_class.id,
                        "class_name": school_class.name,
                        "section": school_class.section,
                        "academic_year": school_class.academic_year,
                        "subject_id": None,
                        "subject_name": None,
                        "changed_at": event.created_at,
                        "changed_by": event.actor_user_id,
                    }
                )
        return history

    def academic_readiness(self, teacher_id: int) -> dict:
        teacher = self.get_teacher(teacher_id)
        assignments = self.teacher_class_subjects.list_for_teacher(teacher_id)
        issues = []
        if teacher.status != TeacherStatus.ACTIVE.value:
            issues.append("Teacher is not active.")
        if not assignments:
            issues.append("No class and subject teaching assignment is configured.")
        return {
            "teacher_id": teacher_id,
            "ready": not issues,
            "assignments": [
                {
                    "class_id": class_id,
                    "subject_id": subject_id,
                    "class_name": class_name,
                    "subject_name": subject_name,
                }
                for class_id, subject_id, class_name, subject_name in assignments
            ],
            "issues": issues,
        }

    def assign_class(
        self,
        teacher_id: int,
        payload: ClassAssignRequest,
        actor_id: int,
        request: Request,
    ):
        self.get_teacher(teacher_id)
        if self.assignments.class_exists(teacher_id, payload.class_id):
            raise ConflictException("Class already assigned to teacher")
        with transaction(self.session):
            assignment = self.assignments.assign_class(teacher_id, payload.class_id)
            self.audit.log(
                action="teacher.assign_class",
                entity_type="teacher",
                entity_id=teacher_id,
                actor_user_id=actor_id,
                new_values={"class_id": payload.class_id},
                request=request,
            )
            return assignment

    def list_classes(self, teacher_id: int):
        self.get_teacher(teacher_id)
        return self.assignments.list_classes(teacher_id)

    def record_attendance(
        self,
        teacher_id: int,
        payload: AttendanceCreateRequest,
        actor_id: int,
        request: Request,
    ) -> TeacherAttendance:
        self.get_teacher(teacher_id)
        if self.attendance_repo.exists_for_date(teacher_id, payload.attendance_date):
            raise ConflictException("Attendance already recorded for this date")
        with transaction(self.session):
            record = self.attendance_repo.create(
                TeacherAttendance(
                    teacher_id=teacher_id,
                    attendance_date=payload.attendance_date,
                    status=payload.status.value,
                    remarks=payload.remarks,
                )
            )
            self.audit.log(
                action="teacher.attendance",
                entity_type="teacher",
                entity_id=teacher_id,
                actor_user_id=actor_id,
                request=request,
            )
            return record

    def get_salary(self, teacher_id: int):
        self.get_teacher(teacher_id)
        salary = self.salary_repo.get_by_teacher(teacher_id)
        if not salary:
            raise NotFoundException("Salary setup not found")
        return salary

    def create_salary_payment(
        self,
        teacher_id: int,
        payload: SalaryPaymentCreateRequest,
        actor_id: int,
        request: Request,
    ) -> TeacherSalaryPayment:
        teacher = self.get_teacher(teacher_id)
        if teacher.status != TeacherStatus.ACTIVE.value:
            raise BusinessRuleException("Inactive teacher cannot receive new salary payments")
        salary = self.salary_repo.get_by_teacher(teacher_id)
        if not salary:
            raise BusinessRuleException("Teacher salary setup is required before payment")
        if self.payment_repo.exists_for_month(teacher_id, payload.payment_month):
            raise ConflictException("Salary already paid for this month")

        with transaction(self.session):
            payment = self.payment_repo.create(
                TeacherSalaryPayment(
                    teacher_id=teacher_id,
                    salary_id=salary.id,
                    payment_month=payload.payment_month,
                    gross_amount=payload.gross_amount,
                    deduction_amount=payload.deduction_amount,
                    net_amount=payload.net_amount,
                    status=payload.status.value,
                    paid_at=payload.paid_at or datetime.now(UTC),
                )
            )
            self.audit.log(
                action="teacher.salary_payment",
                entity_type="teacher",
                entity_id=teacher_id,
                actor_user_id=actor_id,
                new_values={"payment_month": payload.payment_month},
                request=request,
            )
            return payment
