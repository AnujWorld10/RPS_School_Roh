from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import require_permissions
from app.core.pagination import PaginationParams, pagination_params
from app.core.responses import paginated_response, success_response
from app.db.session import get_db
from app.models.enums import TeacherStatus
from app.models.user import User
from app.schemas.students import (
    StudentResponse,
    TeacherAssignedStudentUpdateRequest,
)
from app.schemas.subjects import TeacherClassSubjectAssignRequest
from app.schemas.teachers import (
    AttendanceCreateRequest,
    AttendanceResponse,
    ClassAssignRequest,
    SalaryPaymentCreateRequest,
    SalaryPaymentResponse,
    SalaryResponse,
    SubjectAssignRequest,
    TeacherCreateRequest,
    TeacherResponse,
    TeacherSelfUpdateRequest,
    TeacherUpdateRequest,
)
from app.services.students import StudentService
from app.services.teachers import TeacherService

router = APIRouter()


@router.get("/me/profile")
def get_my_teacher_profile(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("teachers.read_own_profile"))],
):
    teacher = TeacherService(db).get_teacher_for_user(current_user)
    return success_response(
        "Teacher profile fetched successfully",
        TeacherResponse.model_validate(teacher).model_dump(),
        request,
    )


@router.put("/me/profile")
def update_my_teacher_profile(
    payload: TeacherSelfUpdateRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("teachers.update_own_profile"))],
):
    teacher = TeacherService(db).update_own_profile(payload, current_user, request)
    return success_response(
        "Teacher profile updated successfully",
        TeacherResponse.model_validate(teacher).model_dump(),
        request,
    )


@router.get("/me/assignment-history")
def get_my_teacher_assignment_history(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("teachers.read_own_profile"))],
):
    teacher = TeacherService(db).get_teacher_for_user(current_user)
    history = TeacherService(db).assignment_history(teacher.id)
    return success_response("Teacher assignment history fetched successfully", history, request)


@router.get("/me/students")
def list_my_assigned_students(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("students.read_assigned"))],
    params: Annotated[PaginationParams, Depends(pagination_params)],
    status_filter: str | None = Query(default=None, alias="status"),
    current_class_id: int | None = Query(default=None, gt=0),
    search: str | None = Query(default=None),
):
    result = StudentService(db).list_students(
        params,
        current_user,
        status_filter,
        current_class_id,
        search,
    )
    data = [StudentResponse.model_validate(item).model_dump() for item in result.items]
    return paginated_response(
        "Assigned students fetched successfully",
        data,
        result.page,
        result.limit,
        result.total,
        request,
    )


@router.get("/me/students/{student_id}")
def get_my_assigned_student(
    student_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("students.read_assigned"))],
):
    student = StudentService(db).get_student_for_user(student_id, current_user)
    return success_response(
        "Assigned student fetched successfully",
        StudentResponse.model_validate(student).model_dump(),
        request,
    )


@router.put("/me/students/{student_id}")
def update_my_assigned_student(
    student_id: int,
    payload: TeacherAssignedStudentUpdateRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("students.update_assigned"))],
):
    student = StudentService(db).update_assigned_student(
        student_id,
        payload,
        current_user,
        request,
    )
    return success_response(
        "Assigned student profile updated successfully",
        StudentResponse.model_validate(student).model_dump(),
        request,
    )


@router.post("", status_code=status.HTTP_201_CREATED)
def create_teacher(
    payload: TeacherCreateRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("teachers.create"))],
):
    teacher = TeacherService(db).create_teacher(payload, current_user.id, request)
    return success_response(
        "Teacher created successfully",
        TeacherResponse.model_validate(teacher).model_dump(),
        request,
    )


@router.get("")
def list_teachers(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_permissions("teachers.read"))],
    params: Annotated[PaginationParams, Depends(pagination_params)],
    status: Annotated[
        TeacherStatus | None,
        Query(description="Filter by employment status: active, inactive, or resigned."),
    ] = None,
    search: str | None = Query(
        default=None,
        description="Search by teacher name or employee number.",
    ),
):
    result = TeacherService(db).list_teachers(params, status, search)
    data = [TeacherResponse.model_validate(item).model_dump() for item in result.items]
    return paginated_response(
        "Teachers fetched successfully",
        data,
        result.page,
        result.limit,
        result.total,
        request,
    )


@router.get("/{teacher_id}")
def get_teacher(
    teacher_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_permissions("teachers.read"))],
):
    teacher = TeacherService(db).get_teacher(teacher_id)
    return success_response(
        "Teacher fetched successfully",
        TeacherResponse.model_validate(teacher).model_dump(),
        request,
    )


@router.put("/{teacher_id}")
def update_teacher(
    teacher_id: int,
    payload: TeacherUpdateRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("teachers.update"))],
):
    teacher = TeacherService(db).update_teacher(teacher_id, payload, current_user.id, request)
    return success_response(
        "Teacher updated successfully",
        TeacherResponse.model_validate(teacher).model_dump(),
        request,
    )


@router.post("/{teacher_id}/subject", status_code=status.HTTP_201_CREATED)
def assign_subject(
    teacher_id: int,
    payload: SubjectAssignRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("teachers.update"))],
):
    """Compatibility assignment for a global teacher/subject link.

    Use the class-subjects endpoint for class-specific teaching allocations.
    """
    TeacherService(db).assign_subject(teacher_id, payload, current_user.id, request)
    return success_response(
        "Subject assigned successfully",
        {"subject_id": payload.subject_id},
        request,
    )


@router.get("/{teacher_id}/subject")
def list_teacher_subjects(
    teacher_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_permissions("teachers.read"))],
):
    subjects = TeacherService(db).list_subjects(teacher_id)
    data = [{"id": s.id, "code": s.code, "name": s.name} for s in subjects]
    return success_response("Subjects fetched successfully", data, request)


@router.get("/{teacher_id}/class-subjects")
def list_teacher_class_subjects(
    teacher_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_permissions("teachers.read"))],
):
    assignments = TeacherService(db).list_class_subjects(teacher_id)
    data = [
        {
            "class_id": class_id,
            "subject_id": subject_id,
            "class_name": class_name,
            "subject_name": subject_name,
        }
        for class_id, subject_id, class_name, subject_name in assignments
    ]
    return success_response("Teacher class-subject assignments fetched successfully", data, request)


@router.get("/{teacher_id}/assignment-history")
def get_teacher_assignment_history(
    teacher_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_permissions("teachers.read"))],
):
    history = TeacherService(db).assignment_history(teacher_id)
    return success_response("Teacher assignment history fetched successfully", history, request)


@router.get("/{teacher_id}/academic-readiness")
def get_teacher_academic_readiness(
    teacher_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_permissions("teachers.read"))],
):
    data = TeacherService(db).academic_readiness(teacher_id)
    return success_response("Teacher academic readiness fetched successfully", data, request)


@router.post("/{teacher_id}/class-subjects", status_code=status.HTTP_201_CREATED)
def assign_teacher_class_subject(
    teacher_id: int,
    payload: TeacherClassSubjectAssignRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("teachers.update"))],
):
    TeacherService(db).assign_class_subject(
        teacher_id,
        payload,
        current_user.id,
        request,
    )
    return success_response(
        "Teacher assigned to class subject successfully",
        {
            "teacher_id": teacher_id,
            "class_id": payload.class_id,
            "subject_id": payload.subject_id,
        },
        request,
    )


@router.delete("/{teacher_id}/class-subjects/{class_id}/{subject_id}")
def remove_teacher_class_subject(
    teacher_id: int,
    class_id: int,
    subject_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("teachers.update"))],
):
    TeacherService(db).remove_class_subject(
        teacher_id,
        class_id,
        subject_id,
        current_user.id,
        request,
    )
    return success_response("Teacher class-subject assignment removed successfully", None, request)


@router.post("/{teacher_id}/class", status_code=status.HTTP_201_CREATED)
def assign_class(
    teacher_id: int,
    payload: ClassAssignRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("teachers.update"))],
):
    TeacherService(db).assign_class(teacher_id, payload, current_user.id, request)
    return success_response("Class assigned successfully", {"class_id": payload.class_id}, request)


@router.get("/{teacher_id}/class")
def list_teacher_classes(
    teacher_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_permissions("teachers.read"))],
):
    classes = TeacherService(db).list_classes(teacher_id)
    data = [
        {"id": c.id, "name": c.name, "section": c.section, "academic_year": c.academic_year}
        for c in classes
    ]
    return success_response("Classes fetched successfully", data, request)


@router.post("/{teacher_id}/attendance", status_code=status.HTTP_201_CREATED)
def record_attendance(
    teacher_id: int,
    payload: AttendanceCreateRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("teachers.update"))],
):
    record = TeacherService(db).record_attendance(teacher_id, payload, current_user.id, request)
    return success_response(
        "Attendance recorded successfully",
        AttendanceResponse.model_validate(record).model_dump(),
        request,
    )


@router.get("/{teacher_id}/salary")
def get_teacher_salary(
    teacher_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[User, Depends(require_permissions("teachers.salary.read"))],
):
    salary = TeacherService(db).get_salary(teacher_id)
    return success_response(
        "Salary fetched successfully",
        SalaryResponse.model_validate(salary).model_dump(),
        request,
    )


@router.post("/{teacher_id}/salary/payments", status_code=status.HTTP_201_CREATED)
def create_salary_payment(
    teacher_id: int,
    payload: SalaryPaymentCreateRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("teachers.salary.pay"))],
):
    payment = TeacherService(db).create_salary_payment(
        teacher_id,
        payload,
        current_user.id,
        request,
    )
    return success_response(
        "Salary payment recorded successfully",
        SalaryPaymentResponse.model_validate(payment).model_dump(),
        request,
    )
