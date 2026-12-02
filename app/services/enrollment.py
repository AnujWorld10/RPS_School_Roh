"""
Student enrollment: create student record, roll number, and complete inquiry pipeline.
"""

from datetime import date

from fastapi import Request
from sqlalchemy.orm import Session

from app.core.exceptions import BusinessRuleException, NotFoundException
from app.core.transactions import transaction
from app.models.enums import (
    REQUIRED_ADMISSION_DOCUMENTS,
    AdmissionStatus,
    ClassStatus,
    DocumentVerificationStatus,
    InquiryStatus,
    StudentStatus,
)
from app.models.student import Student
from app.repositories.classes import ClassRepository
from app.repositories.inquiry_admissions import InquiryAdmissionRepository
from app.repositories.students import StudentRepository
from app.schemas.enrollment import EnrollmentResponse
from app.services.audit import AuditService
from app.services.inquiries import InquiryService
from app.utils.academic_levels import senior_grade_for_class_name
from app.utils.business_ids import allocate_roll_number, generate_student_code


class EnrollmentService:
    """Finalize admission by creating an enrolled student with roll number."""

    def __init__(self, session: Session) -> None:
        self.session = session
        self.admissions = InquiryAdmissionRepository(session)
        self.students = StudentRepository(session)
        self.classes = ClassRepository(session)
        self.inquiry_service = InquiryService(session)
        self.audit = AuditService(session)

    def enroll_student(
        self,
        admission_id: int,
        actor_id: int,
        request: Request,
        joining_date: date,
        class_id: int | None = None,
        stream: str | None = None,
        reporting_time: str | None = None,
    ) -> EnrollmentResponse:
        """
        Create ``students`` row from approved admission and set inquiry to ADMISSION_SUCCESS.

        Args:
            admission_id: PK of inquiry_admissions.
            actor_id: Staff user performing enrollment.
            request: FastAPI request for audit metadata.
            joining_date: First day at school assigned by management.
            reporting_time: Optional management-assigned reporting time.

        Returns:
            EnrollmentResponse with student and roll details.
        """
        with transaction(self.session):
            admission = self.admissions.get_with_documents(admission_id, for_update=True)
            if not admission:
                raise NotFoundException("Admission not found")
            if admission.status != AdmissionStatus.APPROVED.value:
                raise BusinessRuleException("Admission must be approved before enrollment")
            if admission.student_id:
                raise BusinessRuleException("Student already enrolled for this admission")
            if not joining_date:
                raise BusinessRuleException("A school joining date is required for enrollment")

            uploaded_types = {document.document_type for document in admission.documents}
            if not REQUIRED_ADMISSION_DOCUMENTS.issubset(uploaded_types):
                raise BusinessRuleException("All required documents must be uploaded")
            if any(
                document.verification_status != DocumentVerificationStatus.VERIFIED.value
                for document in admission.documents
                if document.document_type in REQUIRED_ADMISSION_DOCUMENTS
            ):
                raise BusinessRuleException("All required admission documents must be verified")

            inquiry = admission.inquiry
            if not inquiry:
                raise NotFoundException("Linked inquiry not found")

            target_class_id = class_id or admission.class_id
            school_class = self.classes.get_active_for_update(target_class_id)
            if not school_class or school_class.status != ClassStatus.ACTIVE.value:
                raise BusinessRuleException("Target class is not active")
            if school_class.name != admission.school_class.name:
                raise BusinessRuleException("Enrollment class must match the admission grade")
            senior_grade = senior_grade_for_class_name(school_class.name)
            if senior_grade is not None and stream not in {
                "science",
                "commerce",
                "humanities",
            }:
                raise BusinessRuleException(
                    f"Select science, commerce, or humanities for grade {senior_grade}"
                )
            if senior_grade is None and stream is not None:
                raise BusinessRuleException("Academic streams are only used in grades 11 and 12")
            admission.class_id = school_class.id
            admission.section = school_class.section
            admission.academic_year = school_class.academic_year
            admission.joining_date = joining_date
            admission.reporting_time = reporting_time
            self.admissions.update(admission)

            enrolled = self.classes.count_active_students(school_class.id)
            if enrolled >= school_class.capacity:
                raise BusinessRuleException("Class capacity exceeded")

            roll_number = allocate_roll_number(
                self.session,
                school_class.id,
                admission.academic_year,
            )
            student_code = generate_student_code(self.session)
            student = self.students.create(
                Student(
                    student_code=student_code,
                    admission_no=student_code,
                    inquiry_id=inquiry.id,
                    first_name=inquiry.first_name,
                    last_name=inquiry.last_name,
                    date_of_birth=inquiry.date_of_birth,
                    gender=inquiry.gender,
                    email=inquiry.email,
                    phone=inquiry.student_mobile or inquiry.parent_mobile,
                    class_id=school_class.id,
                    current_class_id=school_class.id,
                    academic_year=admission.academic_year,
                    stream=stream,
                    roll_number=roll_number,
                    status=StudentStatus.ACTIVE.value,
                )
            )
            admission.admission_code = student_code
            admission.student_id = student.id
            self.admissions.update(admission)

            self.inquiry_service.transition_status(
                inquiry.id,
                InquiryStatus.ADMISSION_SUCCESS.value,
                actor_id,
                request,
                change_reason=f"Enrolled as {student_code}, roll {roll_number}",
                manage_transaction=False,
            )

            self.audit.log(
                action="student.enroll",
                entity_type="student",
                entity_id=student.id,
                actor_user_id=actor_id,
                new_values={
                    "student_code": student_code,
                    "roll_number": roll_number,
                    "admission_id": admission_id,
                    "stream": stream,
                    "joining_date": joining_date.isoformat(),
                    "reporting_time": reporting_time,
                },
                request=request,
            )

            return EnrollmentResponse(
                student_id=student.id,
                student_code=student_code,
                admission_id=admission.id,
                admission_code=admission.admission_code,
                inquiry_code=inquiry.inquiry_code,
                class_id=school_class.id,
                section=admission.section,
                academic_year=admission.academic_year,
                stream=stream,
                roll_number=roll_number,
                joining_date=joining_date,
                reporting_time=reporting_time,
            )
