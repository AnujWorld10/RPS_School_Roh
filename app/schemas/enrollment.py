"""Schemas for student enrollment API responses."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class EnrollmentRequest(BaseModel):
    """Staff-assigned class and joining details for an approved admission."""

    class_id: int = Field(..., gt=0, description="Active class/section selected for enrollment.")
    joining_date: date = Field(
        ..., description="Management-assigned date for the student's first day at school."
    )
    reporting_time: str | None = Field(
        default=None,
        max_length=50,
        description="Management-assigned reporting time, if available.",
    )
    stream: Literal["science", "commerce", "humanities"] | None = Field(
        default=None,
        description="Required when enrolling into grade 11 or 12.",
    )

    @field_validator("reporting_time", mode="before")
    @classmethod
    def normalize_reporting_time(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            return value.strip() or None
        return value


class EnrollmentResponse(BaseModel):
    """Result of successful enrollment from an approved admission."""

    student_id: int = Field(..., description="Internal ID of the newly enrolled student.")
    student_code: str = Field(description="School-wide student ID, for example RPS00001.")
    admission_id: int = Field(..., description="Internal ID of the approved admission.")
    admission_code: str = Field(
        ...,
        description="Admission ID shared with the enrolled student's RPS ID.",
        examples=["RPS00001"],
    )
    inquiry_code: str = Field(
        ...,
        description="Public tracking code of the originating inquiry.",
        examples=["INQ202600007"],
    )
    class_id: int = Field(..., description="ID of the enrolled class.", examples=[1])
    section: str | None = Field(..., description="Assigned class section, if applicable.")
    academic_year: str = Field(
        ..., description="Academic year of enrollment.", examples=["2026-2027"]
    )
    stream: Literal["science", "commerce", "humanities"] | None = Field(
        ..., description="Student's academic stream, if assigned."
    )
    roll_number: int = Field(
        ..., description="Roll number assigned within the class and academic year."
    )
    joining_date: date = Field(..., description="Management-assigned school joining date.")
    reporting_time: str | None = Field(
        default=None,
        description="Management-assigned reporting time, if available.",
    )
