from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.models.enums import (
    AttendanceStatus,
    PaymentStatus,
    SalaryStatus,
    TeacherStatus,
)
from app.schemas.common import ORMModel
from app.schemas.validators import normalize_person_name, validate_ten_digit_phone


class TeacherCreateRequest(BaseModel):
    first_name: str = Field(..., min_length=1, max_length=100, description="Teacher's given name.")
    middle_name: str | None = Field(default=None, max_length=100)
    last_name: str = Field(..., min_length=1, max_length=100, description="Teacher's family name.")
    email: EmailStr = Field(..., description="Teacher's work email address.")
    phone: str = Field(
        ...,
        min_length=10,
        max_length=10,
        description="Teacher's contact phone number; exactly 10 digits.",
    )
    joining_date: date = Field(
        ..., description="Employment start date (YYYY-MM-DD).", examples=["2026-04-01"]
    )
    user_id: int | None = Field(
        default=None, gt=0, description="Optional existing platform user ID to link."
    )
    initial_password: str | None = Field(
        default=None,
        min_length=8,
        max_length=128,
        description="Optional initial password; creates and links a TEACHER login account.",
    )
    date_of_birth: date | None = None
    gender: str | None = Field(default=None, max_length=30)
    alternate_phone: str | None = Field(default=None, min_length=10, max_length=10)
    designation: str | None = Field(default=None, max_length=100)
    department: str | None = Field(default=None, max_length=100)
    qualification: str | None = Field(default=None, max_length=255)
    experience_years: Decimal | None = Field(default=None, ge=0, max_digits=4, decimal_places=1)
    employment_type: str | None = Field(default=None, max_length=30)
    permanent_address: str | None = None
    current_address: str | None = None
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)

    @field_validator(
        "designation",
        "department",
        "qualification",
        "employment_type",
        "permanent_address",
        "current_address",
        "city",
        "state",
        "postal_code",
        mode="before",
    )
    @classmethod
    def strip_strings(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            return value.strip()
        return value

    @field_validator("first_name", "middle_name", "last_name", mode="before")
    @classmethod
    def validate_person_names(cls, value: object) -> str | None:
        return normalize_person_name(value)

    @field_validator("phone", "alternate_phone", mode="before")
    @classmethod
    def validate_phone_numbers(cls, value: object) -> str | None:
        return validate_ten_digit_phone(value)

    @model_validator(mode="after")
    def validate_login_options(self) -> "TeacherCreateRequest":
        if self.user_id is not None and self.initial_password is not None:
            raise ValueError("Provide either an existing user_id or an initial_password, not both")
        return self


class TeacherUpdateRequest(BaseModel):
    first_name: str | None = Field(
        default=None, min_length=1, max_length=100, description="Updated given name."
    )
    middle_name: str | None = Field(default=None, max_length=100)
    last_name: str | None = Field(
        default=None, min_length=1, max_length=100, description="Updated family name."
    )
    email: EmailStr | None = Field(
        default=None,
        description="Updated work email address.",
    )
    phone: str | None = Field(
        default=None,
        min_length=10,
        max_length=10,
        description="Updated contact phone number; exactly 10 digits.",
    )
    joining_date: date | None = Field(default=None, description="Updated employment start date.")
    status: TeacherStatus | None = Field(
        default=None, description="Employment status: active, inactive, or resigned."
    )
    alternate_phone: str | None = Field(default=None, min_length=10, max_length=10)
    date_of_birth: date | None = None
    gender: str | None = Field(default=None, max_length=30)
    designation: str | None = Field(default=None, max_length=100)
    department: str | None = Field(default=None, max_length=100)
    qualification: str | None = Field(default=None, max_length=255)
    experience_years: Decimal | None = Field(default=None, ge=0, max_digits=4, decimal_places=1)
    employment_type: str | None = Field(default=None, max_length=30)
    permanent_address: str | None = None
    current_address: str | None = None
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)

    @field_validator("first_name", "middle_name", "last_name", mode="before")
    @classmethod
    def validate_person_names(cls, value: object) -> str | None:
        return normalize_person_name(value)

    @field_validator("phone", "alternate_phone", mode="before")
    @classmethod
    def validate_phone_numbers(cls, value: object) -> str | None:
        return validate_ten_digit_phone(value)


class TeacherSelfUpdateRequest(BaseModel):
    email: EmailStr | None = Field(default=None, description="Updated sign-in and work email.")
    phone: str | None = Field(default=None, min_length=10, max_length=10)
    alternate_phone: str | None = Field(default=None, min_length=10, max_length=10)
    current_address: str | None = None
    permanent_address: str | None = None
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)

    @field_validator(
        "current_address",
        "permanent_address",
        "city",
        "state",
        "postal_code",
        mode="before",
    )
    @classmethod
    def strip_profile_strings(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            return value.strip()
        return value

    @field_validator("phone", "alternate_phone", mode="before")
    @classmethod
    def validate_phone_numbers(cls, value: object) -> str | None:
        return validate_ten_digit_phone(value)


class SubjectAssignRequest(BaseModel):
    subject_id: int = Field(..., gt=0, description="ID of the subject to assign.")


class ClassAssignRequest(BaseModel):
    class_id: int = Field(..., gt=0, description="ID of the class to assign.", examples=[1])


class AttendanceCreateRequest(BaseModel):
    attendance_date: date = Field(
        ..., description="Date for this attendance record.", examples=["2026-10-19"]
    )
    status: AttendanceStatus = Field(
        ..., description="Attendance state: present, absent, leave, or half_day."
    )
    remarks: str | None = Field(default=None, description="Optional attendance note.")


class SalaryPaymentCreateRequest(BaseModel):
    payment_month: str = Field(
        ...,
        pattern=r"^\d{4}-\d{2}$",
        description="Salary month in YYYY-MM format.",
        examples=["2026-10"],
    )
    gross_amount: Decimal = Field(
        ...,
        ge=0,
        max_digits=12,
        decimal_places=2,
        description="Gross salary amount before deductions.",
    )
    deduction_amount: Decimal = Field(
        default=Decimal("0"),
        ge=0,
        max_digits=12,
        decimal_places=2,
        description="Total deductions; cannot exceed gross_amount.",
    )
    net_amount: Decimal = Field(
        ...,
        ge=0,
        max_digits=12,
        decimal_places=2,
        description="Take-home amount; must equal gross_amount minus deduction_amount.",
        examples=["47500.00"],
    )
    status: PaymentStatus = Field(
        default=PaymentStatus.PAID,
        description="Payment state: pending, paid, or failed.",
    )
    paid_at: datetime | None = Field(
        default=None,
        description="Payment completion timestamp, if paid.",
    )

    @model_validator(mode="after")
    def validate_net_amount(self) -> "SalaryPaymentCreateRequest":
        if self.net_amount != self.gross_amount - self.deduction_amount:
            raise ValueError("net_amount must equal gross_amount minus deduction_amount")
        if self.deduction_amount > self.gross_amount:
            raise ValueError("deduction_amount cannot exceed gross_amount")
        return self


class TeacherResponse(ORMModel):
    id: int = Field(..., description="Internal teacher ID.")
    employee_no: str = Field(
        ..., description="System-generated employee number.", examples=["RPS-TCH-00001"]
    )
    first_name: str = Field(..., description="Teacher's given name.")
    middle_name: str | None
    last_name: str = Field(..., description="Teacher's family name.")
    email: str = Field(..., description="Teacher's work email address.")
    phone: str | None = Field(..., description="Contact phone, if available.")
    alternate_phone: str | None
    date_of_birth: date | None
    gender: str | None
    designation: str | None
    department: str | None
    qualification: str | None
    experience_years: Decimal | None
    employment_type: str | None
    permanent_address: str | None
    current_address: str | None
    city: str | None
    state: str | None
    postal_code: str | None
    joining_date: date | None = Field(
        ..., description="Employment start date, if recorded.", examples=["2026-04-01"]
    )
    status: TeacherStatus = Field(
        ..., description="Employment status: active, inactive, or resigned."
    )


class AttendanceResponse(ORMModel):
    id: int = Field(..., description="Internal attendance record ID.")
    teacher_id: int = Field(..., description="ID of the teacher.")
    attendance_date: date = Field(..., description="Attendance date.", examples=["2026-10-19"])
    status: AttendanceStatus = Field(
        ..., description="Attendance state: present, absent, leave, or half_day."
    )
    remarks: str | None = Field(..., description="Attendance note, if any.")


class SalaryResponse(ORMModel):
    id: int = Field(..., description="Internal salary record ID.")
    teacher_id: int = Field(..., description="ID of the teacher.")
    base_salary: Decimal = Field(..., description="Base salary amount.")
    allowance: Decimal = Field(..., description="Additional salary allowance.")
    deduction: Decimal = Field(..., description="Recurring salary deduction.")
    effective_from: date = Field(
        ..., description="Date the salary terms take effect.", examples=["2026-04-01"]
    )
    status: SalaryStatus = Field(..., description="Salary record state: active or inactive.")


class SalaryPaymentResponse(ORMModel):
    id: int = Field(..., description="Internal salary payment ID.")
    teacher_id: int = Field(..., description="ID of the teacher receiving payment.")
    salary_id: int = Field(..., description="ID of the salary record used.")
    payment_month: str = Field(
        ..., description="Salary month in YYYY-MM format.", examples=["2026-10"]
    )
    gross_amount: Decimal = Field(..., description="Gross salary before deductions.")
    deduction_amount: Decimal = Field(..., description="Total deductions.")
    net_amount: Decimal = Field(..., description="Net amount paid.", examples=["47500.00"])
    status: PaymentStatus = Field(..., description="Payment state: pending, paid, or failed.")
    paid_at: datetime | None = Field(..., description="Payment timestamp, if paid.")


class TeacherFilterParams(BaseModel):
    status: TeacherStatus | None = Field(
        default=None, description="Filter by employment status: active, inactive, or resigned."
    )
    search: str | None = Field(
        default=None,
        description="Search by teacher name, employee number, or contact details.",
    )
