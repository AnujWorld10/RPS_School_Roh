from datetime import date

import pytest
from pydantic import BaseModel, ValidationError

from app.schemas.auth import UserRegisterRequest
from app.schemas.inquiries import PublicInquiryCreateRequest, PublicInquiryUpdateRequest
from app.schemas.students import (
    StudentCreateRequest,
    StudentUpdateRequest,
    TeacherAssignedStudentUpdateRequest,
)
from app.schemas.teachers import (
    TeacherCreateRequest,
    TeacherSelfUpdateRequest,
    TeacherUpdateRequest,
)

_INQUIRY = {
    "first_name": "Aarav",
    "middle_name": "Kumar",
    "last_name": "Sharma",
    "gender": "male",
    "father_name": "Rohit Sharma",
    "date_of_birth": date(2018, 4, 12),
    "student_mobile": "9876543210",
    "parent_mobile": "9123456789",
    "email": "parent@example.com",
    "address": "123 School Road",
    "last_school": "ABC School",
    "current_class": "Grade 4",
    "admission_for_class": "Grade 5",
}
_INQUIRY_UPDATE = {
    "inquiry_code": "INQ202600001",
    "email": "parent@example.com",
    "parent_mobile": "9123456789",
}
_STUDENT = {
    "first_name": "Aarav",
    "last_name": "Sharma",
    "date_of_birth": date(2018, 4, 12),
    "gender": "male",
}
_TEACHER = {
    "first_name": "Ravi",
    "middle_name": "Kumar",
    "last_name": "Sharma",
    "email": "teacher@example.com",
    "phone": "9876543210",
    "joining_date": date(2026, 4, 1),
}
_USER = {
    "first_name": "Ravi",
    "last_name": "Sharma",
    "email": "user@example.com",
    "password": "StrongPassword@123",
    "role_codes": ["TEACHER"],
}


@pytest.mark.parametrize("date_field", ["date_of_birth", "dob"])
def test_inquiry_requests_accept_canonical_and_legacy_date_name(date_field: str) -> None:
    payload = {**_INQUIRY, date_field: date(2018, 4, 12)}
    payload.pop("date_of_birth" if date_field == "dob" else "dob", None)

    inquiry = PublicInquiryCreateRequest.model_validate(payload)
    assert inquiry.date_of_birth == date(2018, 4, 12)
    assert "date_of_birth" in inquiry.model_dump()
    assert "date_of_birth" in PublicInquiryCreateRequest.model_json_schema()["properties"]

    update = PublicInquiryUpdateRequest.model_validate(
        {**_INQUIRY_UPDATE, date_field: date(2018, 4, 12)}
    )
    assert update.date_of_birth == date(2018, 4, 12)


@pytest.mark.parametrize(
    ("schema", "base", "field"),
    [
        (PublicInquiryCreateRequest, _INQUIRY, "first_name"),
        (PublicInquiryCreateRequest, _INQUIRY, "middle_name"),
        (PublicInquiryCreateRequest, _INQUIRY, "last_name"),
        (PublicInquiryCreateRequest, _INQUIRY, "father_name"),
        (PublicInquiryUpdateRequest, _INQUIRY_UPDATE, "first_name"),
        (PublicInquiryUpdateRequest, _INQUIRY_UPDATE, "middle_name"),
        (PublicInquiryUpdateRequest, _INQUIRY_UPDATE, "last_name"),
        (PublicInquiryUpdateRequest, _INQUIRY_UPDATE, "father_name"),
        (StudentCreateRequest, _STUDENT, "first_name"),
        (StudentUpdateRequest, {}, "last_name"),
        (TeacherAssignedStudentUpdateRequest, {}, "first_name"),
        (TeacherCreateRequest, _TEACHER, "middle_name"),
        (TeacherUpdateRequest, {}, "last_name"),
        (UserRegisterRequest, _USER, "first_name"),
    ],
)
@pytest.mark.parametrize("invalid_name", ["Aarav2", "Aarav-Kumar", "Aarav@"])
def test_person_name_inputs_reject_digits_and_symbols(
    schema: type[BaseModel],
    base: dict[str, object],
    field: str,
    invalid_name: str,
) -> None:
    with pytest.raises(ValidationError):
        schema.model_validate({**base, field: invalid_name})


@pytest.mark.parametrize(
    ("schema", "base", "field"),
    [
        (PublicInquiryCreateRequest, _INQUIRY, "parent_mobile"),
        (PublicInquiryCreateRequest, _INQUIRY, "student_mobile"),
        (PublicInquiryUpdateRequest, _INQUIRY_UPDATE, "parent_mobile"),
        (PublicInquiryUpdateRequest, _INQUIRY_UPDATE, "student_mobile"),
        (StudentCreateRequest, _STUDENT, "phone"),
        (StudentUpdateRequest, {}, "phone"),
        (TeacherAssignedStudentUpdateRequest, {}, "phone"),
        (TeacherCreateRequest, _TEACHER, "phone"),
        (TeacherCreateRequest, _TEACHER, "alternate_phone"),
        (TeacherUpdateRequest, {}, "phone"),
        (TeacherUpdateRequest, {}, "alternate_phone"),
        (TeacherSelfUpdateRequest, {}, "phone"),
        (TeacherSelfUpdateRequest, {}, "alternate_phone"),
        (UserRegisterRequest, _USER, "phone"),
    ],
)
@pytest.mark.parametrize(
    "invalid_number",
    ["123456789", "12345678901", "+9112345678", "12345 6789", "12345abc90"],
)
def test_contact_number_inputs_require_exactly_ten_digits(
    schema: type[BaseModel],
    base: dict[str, object],
    field: str,
    invalid_number: str,
) -> None:
    with pytest.raises(ValidationError):
        schema.model_validate({**base, field: invalid_number})
