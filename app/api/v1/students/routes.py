from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.deps import require_permissions, require_roles
from app.core.exceptions import AppException
from app.core.pagination import PaginationParams, pagination_params
from app.core.responses import paginated_response, success_response
from app.db.session import get_db
from app.models.user import User
from app.schemas.common import StatusUpdateRequest
from app.schemas.students import (
    StudentClassAssignRequest,
    StudentCreateRequest,
    StudentResponse,
    StudentUpdateRequest,
)
from app.schemas.subjects import SubjectResponse
from app.services.student_portal import StudentPortalService
from app.services.students import StudentService

router = APIRouter()


@router.get("/me")
def get_my_student_profile(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_roles("STUDENT"))],
):
    profile = StudentPortalService(db).get_profile(current_user.id)
    return success_response("Student profile fetched successfully", profile.model_dump(), request)


@router.get("/me/fees")
def get_my_student_fee_details(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_roles("STUDENT"))],
):
    details = StudentPortalService(db).get_fee_details(current_user.id)
    return success_response(
        "Student fee schedules fetched successfully", details.model_dump(), request
    )


@router.get(
    "/me/fees/monthly/pdf",
    response_class=Response,
    responses={501: {"description": "Fee invoices and payment records are not configured."}},
)
def download_my_monthly_fee_pdf(
    month: Annotated[int, Query(ge=1, le=12)],
    year: Annotated[int, Query(ge=2000, le=9999)],
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_roles("STUDENT"))],
):
    StudentPortalService(db).get_profile(current_user.id)
    raise AppException(
        "Monthly fee PDFs are unavailable because invoice and payment collection records "
        "are not configured.",
        code="FEE_BILLING_UNAVAILABLE",
        status_code=501,
    )


@router.get("/{student_id}/subjects")
def list_student_subjects(
    student_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("students.read"))],
):
    subjects = StudentService(db).list_student_subjects(student_id, current_user)
    data = [SubjectResponse.model_validate(subject).model_dump() for subject in subjects]
    return success_response("Student class subjects fetched successfully", data, request)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_student(
    payload: StudentCreateRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("students.create"))],
    _: Annotated[User, Depends(require_roles("ADMIN", "SUPER_ADMIN", "ADMISSION_OFFICER"))],
):
    student = StudentService(db).create_student(payload, current_user.id, request)
    return success_response(
        "Student created successfully",
        StudentResponse.model_validate(student).model_dump(),
        request,
    )


@router.get("")
def list_students(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("students.read"))],
    params: Annotated[PaginationParams, Depends(pagination_params)],
    status: str | None = Query(
        default=None,
        description=(
            "Filter by student status: prospective, active, inactive, graduated, or transferred."
        ),
    ),
    current_class_id: int | None = Query(
        default=None,
        description="Filter by current class catalog ID.",
        examples=[1],
    ),
    search: str | None = Query(
        default=None,
        description="Search by student name or admission number.",
    ),
):
    result = StudentService(db).list_students(
        params,
        current_user,
        status,
        current_class_id,
        search,
    )
    data = [StudentResponse.model_validate(item).model_dump() for item in result.items]
    return paginated_response(
        "Students fetched successfully",
        data,
        result.page,
        result.limit,
        result.total,
        request,
    )


@router.get("/{student_id}")
def get_student(
    student_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("students.read"))],
):
    student = StudentService(db).get_student_for_user(student_id, current_user)
    return success_response(
        "Student fetched successfully",
        StudentResponse.model_validate(student).model_dump(),
        request,
    )


@router.put("/{student_id}")
def update_student(
    student_id: int,
    payload: StudentUpdateRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("students.update"))],
    _: Annotated[User, Depends(require_roles("ADMIN", "SUPER_ADMIN", "ADMISSION_OFFICER"))],
):
    student = StudentService(db).update_student(student_id, payload, current_user.id, request)
    return success_response(
        "Student updated successfully",
        StudentResponse.model_validate(student).model_dump(),
        request,
    )


@router.delete("/{student_id}")
def delete_student(
    student_id: int,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("students.delete"))],
    _: Annotated[User, Depends(require_roles("ADMIN", "SUPER_ADMIN"))],
):
    StudentService(db).soft_delete(student_id, current_user.id, request)
    return success_response("Student deleted successfully", None, request)


@router.put("/{student_id}/status")
def update_student_status(
    student_id: int,
    payload: StatusUpdateRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("students.update"))],
    _: Annotated[User, Depends(require_roles("ADMIN", "SUPER_ADMIN", "ADMISSION_OFFICER"))],
):
    student = StudentService(db).update_status(
        student_id,
        payload.status,
        current_user.id,
        request,
        payload.reason,
    )
    return success_response(
        "Student status updated successfully",
        StudentResponse.model_validate(student).model_dump(),
        request,
    )


@router.put("/{student_id}/class")
def assign_student_class(
    student_id: int,
    payload: StudentClassAssignRequest,
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_permissions("students.update"))],
    _: Annotated[User, Depends(require_roles("ADMIN", "SUPER_ADMIN", "ADMISSION_OFFICER"))],
):
    student = StudentService(db).assign_class(student_id, payload, current_user.id, request)
    return success_response(
        "Student class assigned successfully",
        StudentResponse.model_validate(student).model_dump(),
        request,
    )
