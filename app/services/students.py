from datetime import UTC, datetime

from fastapi import Request
from fastapi.encoders import jsonable_encoder
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.exceptions import BusinessRuleException, ConflictException, NotFoundException
from app.core.pagination import PaginatedResult, PaginationParams
from app.core.transactions import transaction
from app.models.academics import StudentSubjectSelection
from app.models.enums import ClassStatus, StudentStatus
from app.models.student import Student
from app.models.subject import ClassSubject, Subject
from app.models.user import User
from app.repositories.classes import ClassRepository
from app.repositories.students import StudentRepository
from app.schemas.students import (
    StudentClassAssignRequest,
    StudentCreateRequest,
    StudentUpdateRequest,
    TeacherAssignedStudentUpdateRequest,
)
from app.services.audit import AuditService
from app.utils.academic_levels import normalize_stream, senior_grade_for_class_name
from app.utils.business_ids import generate_student_code

VALID_STATUS_TRANSITIONS = {
    StudentStatus.PROSPECTIVE.value: {
        StudentStatus.ACTIVE.value,
        StudentStatus.INACTIVE.value,
    },
    StudentStatus.ACTIVE.value: {
        StudentStatus.INACTIVE.value,
        StudentStatus.GRADUATED.value,
        StudentStatus.TRANSFERRED.value,
    },
    StudentStatus.INACTIVE.value: {StudentStatus.ACTIVE.value},
}


class StudentService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.repo = StudentRepository(session)
        self.classes = ClassRepository(session)
        self.audit = AuditService(session)

    def create_student(
        self,
        payload: StudentCreateRequest,
        actor_id: int,
        request: Request,
    ) -> Student:
        if payload.admission_no and self.repo.admission_no_exists(payload.admission_no):
            raise ConflictException("Admission number already exists", field="admission_no")
        with transaction(self.session):
            school_class = None
            if payload.current_class_id:
                school_class = self.classes.get_active_for_update(payload.current_class_id)
                if not school_class or school_class.status != ClassStatus.ACTIVE.value:
                    raise NotFoundException("Class not found")
                self._validate_student_stream(school_class, payload.stream)
                self._ensure_academic_readiness(school_class)
                self._ensure_available_capacity(school_class.id, school_class.capacity)
            elif payload.stream is not None:
                raise BusinessRuleException("A student stream requires a current class")
            student = self.repo.create(
                Student(
                    student_code=generate_student_code(self.session),
                    admission_no=payload.admission_no,
                    first_name=payload.first_name,
                    last_name=payload.last_name,
                    date_of_birth=payload.date_of_birth,
                    gender=payload.gender,
                    email=payload.email,
                    phone=payload.phone,
                    class_id=payload.current_class_id,
                    current_class_id=payload.current_class_id,
                    academic_year=school_class.academic_year if school_class else None,
                    stream=payload.stream,
                    status=StudentStatus.PROSPECTIVE.value
                    if not payload.current_class_id
                    else StudentStatus.ACTIVE.value,
                )
            )
            self.audit.log(
                action="student.create",
                entity_type="student",
                entity_id=student.id,
                actor_user_id=actor_id,
                request=request,
            )
            return student

    def list_students(
        self,
        params: PaginationParams,
        current_user: User,
        status: str | None = None,
        current_class_id: int | None = None,
        search: str | None = None,
    ) -> PaginatedResult:
        return self.repo.list_filtered(
            params,
            status,
            current_class_id,
            search,
            user=current_user,
            role_codes={role.code for role in current_user.roles if role.is_active},
        )

    def get_student(self, student_id: int) -> Student:
        student = self.repo.get_active(student_id)
        if not student:
            raise NotFoundException("Student not found")
        return student

    def get_student_for_user(self, student_id: int, current_user: User) -> Student:
        role_codes = {role.code for role in current_user.roles if role.is_active}
        student = self.repo.get_active_for_user(student_id, current_user, role_codes)
        if not student:
            raise NotFoundException("Student not found")
        return student

    def update_student(
        self,
        student_id: int,
        payload: StudentUpdateRequest,
        actor_id: int,
        request: Request,
    ) -> Student:
        student = self.get_student(student_id)
        with transaction(self.session):
            school_class = None
            if payload.current_class_id is not None:
                school_class = self.classes.get_active_for_update(payload.current_class_id)
                if not school_class or school_class.status != ClassStatus.ACTIVE.value:
                    raise NotFoundException("Class not found")
                stream = (
                    payload.stream
                    if "stream" in payload.model_fields_set
                    else student.stream
                    if student.class_id == school_class.id
                    else None
                )
                self._validate_student_stream(school_class, stream)
                self._ensure_academic_readiness(school_class)
                if (
                    student.status == StudentStatus.ACTIVE.value
                    and student.class_id != payload.current_class_id
                ):
                    self._ensure_available_capacity(
                        school_class.id,
                        school_class.capacity,
                        exclude_student_id=student.id,
                    )
                student.class_id = school_class.id
                student.current_class_id = school_class.id
                student.academic_year = school_class.academic_year
                student.stream = stream
            elif "stream" in payload.model_fields_set:
                if student.class_id is None:
                    if payload.stream is not None:
                        raise BusinessRuleException("A student stream requires a current class")
                    student.stream = None
                else:
                    school_class = self.classes.get_active_for_update(student.class_id)
                    if not school_class:
                        raise NotFoundException("Class not found")
                    self._validate_student_stream(school_class, payload.stream)
                    student.stream = payload.stream
            for field in ("first_name", "last_name", "date_of_birth", "gender", "email", "phone"):
                value = getattr(payload, field)
                if value is not None:
                    setattr(student, field, value)
            student = self.repo.update(student)
            self.audit.log(
                action="student.update",
                entity_type="student",
                entity_id=student.id,
                actor_user_id=actor_id,
                request=request,
            )
            return student

    def update_assigned_student(
        self,
        student_id: int,
        payload: TeacherAssignedStudentUpdateRequest,
        current_user: User,
        request: Request,
    ) -> Student:
        student = self.get_student_for_user(student_id, current_user)
        values = payload.model_dump(exclude_unset=True)
        if not values:
            raise BusinessRuleException("At least one student profile field must be provided")
        if any(
            field in {"first_name", "last_name"} and value is None
            for field, value in values.items()
        ):
            raise BusinessRuleException("Student names cannot be cleared")
        old_values = {field: getattr(student, field) for field in values}
        with transaction(self.session):
            for field, value in values.items():
                if field == "email" and value is not None:
                    value = str(value)
                setattr(student, field, value)
            student = self.repo.update(student)
            self.audit.log(
                action="student.assigned_profile.update",
                entity_type="student",
                entity_id=student.id,
                actor_user_id=current_user.id,
                old_values=jsonable_encoder(old_values),
                new_values=jsonable_encoder(values),
                request=request,
            )
            return student

    def update_status(
        self,
        student_id: int,
        status: str,
        actor_id: int,
        request: Request,
        reason: str | None = None,
    ) -> Student:
        student = self.get_student(student_id)
        allowed = VALID_STATUS_TRANSITIONS.get(student.status, set())
        if status not in allowed:
            raise BusinessRuleException("Invalid status transition")
        with transaction(self.session):
            old_status = student.status
            student.status = status
            student = self.repo.update(student)
            self.audit.log(
                action="student.status_change",
                entity_type="student",
                entity_id=student.id,
                actor_user_id=actor_id,
                old_values={"status": old_status, "reason": reason},
                new_values={"status": status},
                request=request,
            )
            return student

    def assign_class(
        self,
        student_id: int,
        payload: StudentClassAssignRequest,
        actor_id: int,
        request: Request,
    ) -> Student:
        student = self.get_student(student_id)
        with transaction(self.session):
            school_class = self.classes.get_active_for_update(payload.class_id)
            if not school_class or school_class.status != ClassStatus.ACTIVE.value:
                raise NotFoundException("Class not found")
            self._ensure_academic_readiness(school_class)
            if school_class.academic_year != payload.academic_year:
                raise BusinessRuleException(
                    "Academic year must match the selected class",
                )
            self._validate_student_stream(school_class, payload.stream)
            if (
                student.class_id != payload.class_id
                or student.academic_year != payload.academic_year
            ):
                self._ensure_available_capacity(
                    payload.class_id,
                    school_class.capacity,
                    exclude_student_id=student.id,
                )

            student.class_id = payload.class_id
            student.current_class_id = payload.class_id
            student.academic_year = payload.academic_year
            student.stream = payload.stream
            if student.status == StudentStatus.PROSPECTIVE.value:
                student.status = StudentStatus.ACTIVE.value
            student = self.repo.update(student)
            self.audit.log(
                action="student.assign_class",
                entity_type="student",
                entity_id=student.id,
                actor_user_id=actor_id,
                new_values={
                    "class_id": payload.class_id,
                    "academic_year": payload.academic_year,
                    "stream": payload.stream,
                },
                request=request,
            )
            return student

    def soft_delete(self, student_id: int, actor_id: int, request: Request) -> None:
        student = self.get_student(student_id)
        with transaction(self.session):
            student.deleted_at = datetime.now(UTC)
            student.deleted_by = actor_id
            student.is_active = False
            self.repo.update(student)
            self.audit.log(
                action="student.delete",
                entity_type="student",
                entity_id=student.id,
                actor_user_id=actor_id,
                request=request,
            )

    def _ensure_available_capacity(
        self,
        class_id: int,
        capacity: int,
        exclude_student_id: int | None = None,
    ) -> None:
        enrolled = self.classes.count_active_students(
            class_id,
            exclude_student_id=exclude_student_id,
        )
        if enrolled >= capacity:
            raise BusinessRuleException("Class capacity exceeded")

    def _ensure_academic_readiness(self, school_class) -> None:
        issues = self.classes.academic_readiness_issues(school_class)
        if issues:
            raise BusinessRuleException(
                "Class is not ready for academic operations: " + " ".join(issues)
            )

    def list_student_subjects(self, student_id: int, current_user: User):
        student = self.get_student_for_user(student_id, current_user)
        class_id = student.class_id or student.current_class_id
        if class_id is None:
            raise BusinessRuleException("Student is not assigned to a class")
        school_class = self.classes.get_active(class_id)
        conditions = [
            ClassSubject.class_id == class_id,
            ClassSubject.is_active.is_(True),
            Subject.is_active.is_(True),
            or_(
                ClassSubject.subject_type == "mandatory",
                StudentSubjectSelection.id.is_not(None),
            ),
        ]
        if school_class and senior_grade_for_class_name(school_class.name) is not None:
            if student.stream:
                conditions.append(
                    or_(
                        ClassSubject.stream.is_(None),
                        func.lower(ClassSubject.stream) == normalize_stream(student.stream),
                    )
                )
            else:
                conditions.append(ClassSubject.stream.is_(None))
        rows = self.session.execute(
            select(Subject)
            .join(ClassSubject, ClassSubject.subject_id == Subject.id)
            .outerjoin(
                StudentSubjectSelection,
                (StudentSubjectSelection.student_id == student.id)
                & (StudentSubjectSelection.class_id == class_id)
                & (StudentSubjectSelection.subject_id == ClassSubject.subject_id)
                & StudentSubjectSelection.is_active.is_(True),
            )
            .where(*conditions)
            .order_by(Subject.name)
        )
        return list(rows.scalars().all())

    @staticmethod
    def _validate_student_stream(school_class, stream: str | None) -> None:
        senior_grade = senior_grade_for_class_name(school_class.name)
        if senior_grade is None:
            if stream is not None:
                raise BusinessRuleException("Academic streams are only used in grades 11 and 12")
            return
        if stream is None:
            raise BusinessRuleException(f"A stream is required for grade {senior_grade}")
        if stream not in {"science", "commerce", "humanities"}:
            raise BusinessRuleException("Select science, commerce, or humanities as the stream")
