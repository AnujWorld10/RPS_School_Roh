from datetime import date
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.schemas.common import ORMModel
from app.schemas.validators import normalize_person_name, validate_ten_digit_phone

AcademicStream = Literal["science", "commerce", "humanities"]


class StudentCreateRequest(BaseModel):
    admission_no: str | None = Field(
        default=None,
        max_length=50,
        description="Optional school-issued admission number.",
        examples=["ADM2026001"],
    )
    first_name: str = Field(..., min_length=1, max_length=100, description="Student's given name.")
    last_name: str = Field(..., min_length=1, max_length=100, description="Student's family name.")
    date_of_birth: date = Field(
        ..., description="Student date of birth in YYYY-MM-DD format.", examples=["2018-04-12"]
    )
    gender: str = Field(
        ...,
        min_length=1,
        max_length=20,
        description="Gender value recorded for the student (male, female, or other).",
    )
    email: EmailStr | None = Field(
        default=None,
        description="Optional student or guardian email address.",
    )
    phone: str | None = Field(
        default=None,
        min_length=10,
        max_length=10,
        description="Optional student or guardian phone number; exactly 10 digits.",
    )
    current_class_id: int | None = Field(
        default=None, gt=0, description="Optional ID of the student's current class.", examples=[1]
    )
    stream: AcademicStream | None = Field(
        default=None,
        description="Academic stream for grade 11 or 12: science, commerce, or humanities.",
    )

    @field_validator("admission_no", mode="before")
    @classmethod
    def strip_strings(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            return value.strip()
        return value

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def validate_person_names(cls, value: object) -> str | None:
        return normalize_person_name(value)

    @field_validator("phone", mode="before")
    @classmethod
    def validate_phone(cls, value: object) -> str | None:
        return validate_ten_digit_phone(value)


class StudentUpdateRequest(BaseModel):
    first_name: str | None = Field(
        default=None, min_length=1, max_length=100, description="Updated given name."
    )
    last_name: str | None = Field(
        default=None, min_length=1, max_length=100, description="Updated family name."
    )
    date_of_birth: date | None = Field(
        default=None, description="Updated date of birth (YYYY-MM-DD).", examples=["2018-04-12"]
    )
    gender: str | None = Field(
        default=None,
        description="Updated gender value (male, female, or other).",
    )
    email: EmailStr | None = Field(
        default=None,
        description="Updated student or guardian email.",
    )
    phone: str | None = Field(
        default=None,
        min_length=10,
        max_length=10,
        description="Updated contact phone number; exactly 10 digits.",
    )
    current_class_id: int | None = Field(
        default=None, gt=0, description="Updated current class ID.", examples=[1]
    )
    stream: AcademicStream | None = Field(
        default=None,
        description="Academic stream for grade 11 or 12: science, commerce, or humanities.",
    )

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def validate_person_names(cls, value: object) -> str | None:
        return normalize_person_name(value)

    @field_validator("phone", mode="before")
    @classmethod
    def validate_phone(cls, value: object) -> str | None:
        return validate_ten_digit_phone(value)


class TeacherAssignedStudentUpdateRequest(BaseModel):
    first_name: str | None = Field(default=None, min_length=1, max_length=100)
    last_name: str | None = Field(default=None, min_length=1, max_length=100)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, min_length=10, max_length=10)

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def validate_person_names(cls, value: object) -> str | None:
        return normalize_person_name(value)

    @field_validator("phone", mode="before")
    @classmethod
    def validate_phone(cls, value: object) -> str | None:
        return validate_ten_digit_phone(value)


class StudentClassAssignRequest(BaseModel):
    class_id: int = Field(..., gt=0, description="ID of the class to assign.", examples=[1])
    academic_year: str = Field(
        ...,
        min_length=4,
        max_length=20,
        description="Academic year for the assignment.",
        examples=["2026-2027"],
    )
    stream: AcademicStream | None = Field(
        default=None,
        description="Required when assigning a student to grade 11 or 12.",
    )


class StudentResponse(ORMModel):
    id: int = Field(..., description="Internal student ID.")
    student_code: str = Field(..., description="School-issued student identifier.")
    admission_no: str | None = Field(
        ..., description="School-issued admission number, if assigned.", examples=["ADM2026001"]
    )
    first_name: str = Field(..., description="Student's given name.")
    last_name: str = Field(..., description="Student's family name.")
    date_of_birth: date = Field(..., description="Student date of birth.", examples=["2018-04-12"])
    gender: str = Field(..., description="Recorded gender: male, female, or other.")
    email: str | None = Field(..., description="Student or guardian email, if available.")
    phone: str | None = Field(..., description="Contact phone, if available.")
    current_class_id: int | None = Field(
        ..., description="Current class ID, if assigned.", examples=[1]
    )
    stream: AcademicStream | None = Field(
        ..., description="Student's academic stream, if assigned."
    )
    status: str = Field(
        ...,
        description=(
            "Student lifecycle status: prospective, active, inactive, graduated, or transferred."
        ),
    )


class StudentFilterParams(BaseModel):
    status: str | None = Field(
        default=None,
        description=(
            "Filter by student status: prospective, active, inactive, graduated, or transferred."
        ),
    )
    current_class_id: int | None = Field(
        default=None, description="Filter by current class ID.", examples=[1]
    )
    search: str | None = Field(
        default=None, description="Search student names or admission number."
    )
