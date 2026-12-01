"""
Unit tests for duplicate student inquiry detection.

Tests the find_duplicate_inquiry() method and integration with create_public_inquiry().
"""

from datetime import date

import pytest
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictException
from app.models.enums import Gender, InquiryStatus
from app.repositories.inquiries import StudentInquiryRepository
from app.schemas.inquiries import PublicInquiryCreateRequest
from app.services.inquiries import InquiryService


class TestDuplicateInquiryDetection:
    """Test duplicate detection using student name, father name, and DOB."""

    @pytest.fixture
    def sample_inquiry_data(self) -> PublicInquiryCreateRequest:
        """Create a sample inquiry request for testing."""
        return PublicInquiryCreateRequest(
            first_name="Ahmed",
            middle_name="Ali",
            last_name="Khan",
            gender=Gender.MALE,
            father_name="Mohammed Khan",
            dob=date(2015, 6, 15),
            student_mobile="9876543210",
            parent_mobile="9123456789",
            email="parent@example.com",
            address="123 Main Street",
            last_school="ABC School",
            current_class="Class 5",
            admission_for_class="Class 6",
            last_school_percentage=None,
            admission_for_class_id=None,
        )

    def test_find_duplicate_with_exact_match(self, db_session: Session, sample_inquiry_data):
        """Test that duplicate is found with exact name and DOB match."""
        repo = StudentInquiryRepository(db_session)

        # Create first inquiry
        from app.models.student_inquiry import StudentInquiry
        from app.utils.inquiry_ids import generate_inquiry_identifiers

        inquiry_code, serial_number = generate_inquiry_identifiers(db_session)
        inquiry1 = repo.create(
            StudentInquiry(
                inquiry_code=inquiry_code,
                serial_number=serial_number,
                first_name="Ahmed",
                last_name="Khan",
                father_name="Mohammed Khan",
                date_of_birth=date(2015, 6, 15),
                gender=Gender.MALE.value,
                parent_mobile="03009876543",
                email="parent1@example.com",
                address="123 Main Street",
                last_school="ABC School",
                current_class="Class 5",
                admission_for_class="Class 6",
                status=InquiryStatus.PENDING.value,
            )
        )
        db_session.commit()

        # Check for duplicate
        duplicate = repo.find_duplicate_inquiry(
            first_name="Ahmed",
            last_name="Khan",
            father_name="Mohammed Khan",
            date_of_birth=date(2015, 6, 15),
        )

        assert duplicate is not None
        from unittest.mock import MagicMock

        with pytest.raises(ConflictException):
            InquiryService(db_session).create_public_inquiry(
                sample_inquiry_data,
                MagicMock(),
            )
        assert duplicate.id == inquiry1.id
        assert duplicate.inquiry_code == inquiry_code

    def test_find_duplicate_case_insensitive(self, db_session: Session):
        """Test that duplicate detection is case-insensitive."""
        repo = StudentInquiryRepository(db_session)

        from app.models.student_inquiry import StudentInquiry
        from app.utils.inquiry_ids import generate_inquiry_identifiers

        inquiry_code, serial_number = generate_inquiry_identifiers(db_session)
        inquiry1 = repo.create(
            StudentInquiry(
                inquiry_code=inquiry_code,
                serial_number=serial_number,
                first_name="Ahmed",
                last_name="Khan",
                father_name="Mohammed Khan",
                date_of_birth=date(2015, 6, 15),
                gender=Gender.MALE.value,
                parent_mobile="03009876543",
                email="parent1@example.com",
                address="123 Main Street",
                last_school="ABC School",
                current_class="Class 5",
                admission_for_class="Class 6",
                status=InquiryStatus.PENDING.value,
            )
        )
        db_session.commit()

        # Check with different case
        duplicate = repo.find_duplicate_inquiry(
            first_name="AHMED",
            last_name="khan",
            father_name="mohammed KHAN",
            date_of_birth=date(2015, 6, 15),
        )

        assert duplicate is not None
        assert duplicate.id == inquiry1.id

    def test_no_duplicate_different_names(self, db_session: Session):
        """Test that different names are not considered duplicates."""
        repo = StudentInquiryRepository(db_session)

        from app.models.student_inquiry import StudentInquiry
        from app.utils.inquiry_ids import generate_inquiry_identifiers

        inquiry_code, serial_number = generate_inquiry_identifiers(db_session)
        repo.create(
            StudentInquiry(
                inquiry_code=inquiry_code,
                serial_number=serial_number,
                first_name="Ahmed",
                last_name="Khan",
                father_name="Mohammed Khan",
                date_of_birth=date(2015, 6, 15),
                gender=Gender.MALE.value,
                parent_mobile="03009876543",
                email="parent1@example.com",
                address="123 Main Street",
                last_school="ABC School",
                current_class="Class 5",
                admission_for_class="Class 6",
                status=InquiryStatus.PENDING.value,
            )
        )
        db_session.commit()

        # Check with different first name
        duplicate = repo.find_duplicate_inquiry(
            first_name="Ali",
            last_name="Khan",
            father_name="Mohammed Khan",
            date_of_birth=date(2015, 6, 15),
        )

        assert duplicate is None

    def test_no_duplicate_different_dob(self, db_session: Session):
        """Test that different DOB is not considered a duplicate."""
        repo = StudentInquiryRepository(db_session)

        from app.models.student_inquiry import StudentInquiry
        from app.utils.inquiry_ids import generate_inquiry_identifiers

        inquiry_code, serial_number = generate_inquiry_identifiers(db_session)
        repo.create(
            StudentInquiry(
                inquiry_code=inquiry_code,
                serial_number=serial_number,
                first_name="Ahmed",
                last_name="Khan",
                father_name="Mohammed Khan",
                date_of_birth=date(2015, 6, 15),
                gender=Gender.MALE.value,
                parent_mobile="03009876543",
                email="parent1@example.com",
                address="123 Main Street",
                last_school="ABC School",
                current_class="Class 5",
                admission_for_class="Class 6",
                status=InquiryStatus.PENDING.value,
            )
        )
        db_session.commit()

        # Check with different DOB (sibling with different DOB)
        duplicate = repo.find_duplicate_inquiry(
            first_name="Ahmed",
            last_name="Khan",
            father_name="Mohammed Khan",
            date_of_birth=date(2016, 3, 20),  # Different DOB
        )

        assert duplicate is None

    def test_rejected_status_still_blocks_duplicate_inquiry(self, db_session: Session):
        """A terminal rejected inquiry still blocks another submission for that student."""
        repo = StudentInquiryRepository(db_session)

        from app.models.student_inquiry import StudentInquiry
        from app.utils.inquiry_ids import generate_inquiry_identifiers

        inquiry_code, serial_number = generate_inquiry_identifiers(db_session)
        repo.create(
            StudentInquiry(
                inquiry_code=inquiry_code,
                serial_number=serial_number,
                first_name="Ahmed",
                last_name="Khan",
                father_name="Mohammed Khan",
                date_of_birth=date(2015, 6, 15),
                gender=Gender.MALE.value,
                parent_mobile="03009876543",
                email="parent1@example.com",
                address="123 Main Street",
                last_school="ABC School",
                current_class="Class 5",
                admission_for_class="Class 6",
                status=InquiryStatus.REJECTED.value,  # REJECTED status
            )
        )
        db_session.commit()

        # Legacy terminal records may have a null duplicate key.
        duplicate = repo.find_duplicate_inquiry(
            first_name="Ahmed",
            last_name="Khan",
            father_name="Mohammed Khan",
            date_of_birth=date(2015, 6, 15),
        )

        assert duplicate is not None

    def test_interview_fail_status_still_blocks_duplicate_inquiry(self, db_session: Session):
        """A failed interview does not permit duplicate inquiry submissions."""
        repo = StudentInquiryRepository(db_session)

        from app.models.student_inquiry import StudentInquiry
        from app.utils.inquiry_ids import generate_inquiry_identifiers

        inquiry_code, serial_number = generate_inquiry_identifiers(db_session)
        repo.create(
            StudentInquiry(
                inquiry_code=inquiry_code,
                serial_number=serial_number,
                first_name="Ahmed",
                last_name="Khan",
                father_name="Mohammed Khan",
                date_of_birth=date(2015, 6, 15),
                gender=Gender.MALE.value,
                parent_mobile="03009876543",
                email="parent1@example.com",
                address="123 Main Street",
                last_school="ABC School",
                current_class="Class 5",
                admission_for_class="Class 6",
                status=InquiryStatus.INTERVIEW_FAIL.value,  # INTERVIEW_FAIL status
            )
        )
        db_session.commit()

        # Legacy terminal records may have a null duplicate key.
        duplicate = repo.find_duplicate_inquiry(
            first_name="Ahmed",
            last_name="Khan",
            father_name="Mohammed Khan",
            date_of_birth=date(2015, 6, 15),
        )

        assert duplicate is not None

    def test_service_raises_conflict_on_duplicate(self, db_session: Session, sample_inquiry_data):
        """Test that InquiryService raises ConflictException on duplicate."""
        from unittest.mock import MagicMock

        from app.models.student_inquiry import StudentInquiry
        from app.utils.inquiry_ids import generate_inquiry_identifiers

        repo = StudentInquiryRepository(db_session)

        # Create first inquiry
        inquiry_code, serial_number = generate_inquiry_identifiers(db_session)
        repo.create(
            StudentInquiry(
                inquiry_code=inquiry_code,
                serial_number=serial_number,
                first_name="Ahmed",
                last_name="Khan",
                father_name="Mohammed Khan",
                date_of_birth=date(2015, 6, 15),
                gender=Gender.MALE.value,
                parent_mobile="03009876543",
                email="parent1@example.com",
                address="123 Main Street",
                last_school="ABC School",
                current_class="Class 5",
                admission_for_class="Class 6",
                status=InquiryStatus.PENDING.value,
            )
        )
        db_session.commit()

        # Create service and attempt to create duplicate
        service = InquiryService(db_session)
        request_mock = MagicMock()

        with pytest.raises(ConflictException) as exc_info:
            service.create_public_inquiry(sample_inquiry_data, request_mock)

        assert "Student inquiry already exists" in str(exc_info.value.message)
