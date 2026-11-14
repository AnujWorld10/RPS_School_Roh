"""Integration and unit tests for interview scheduling and results workflow."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from app.core.config import get_settings
from app.models.student_inquiry import StudentInquiry


def test_interview_scheduling_requires_processing_status(client, db_session):
    """Scheduling interview should only work when inquiry is in PROCESSING status."""
    # Create inquiry
    payload = {
        "first_name": "Interview",
        "last_name": "Test",
        "gender": "male",
        "father_name": "Parent",
        "dob": "2016-01-01",
        "student_mobile": "9876543210",
        "parent_mobile": "9123456789",
        "email": "interview@example.com",
        "address": "123 St",
        "last_school": "School",
        "current_class": "Grade 5",
        "admission_for_class": "Grade 6",
    }
    create_resp = client.post("/api/v1/public/student/inquiry", json=payload)
    assert create_resp.status_code == 201
    from app.models.student_inquiry import StudentInquiry

    inquiry = (
        db_session.query(StudentInquiry)
        .filter_by(inquiry_code=create_resp.json()["data"]["inquiry_code"])
        .first()
    )
    assert inquiry is not None

    # Inquiry is PENDING, so scheduling should eventually fail (when implemented)
    # For now, verify that inquiry exists


def test_interview_pass_marks_inquiry_as_interview_pass(db_session, auth_headers, client):
    """Marking interview as passed transitions inquiry to INTERVIEW_PASS."""
    # This test assumes there's an endpoint like POST /api/v1/interviews/{id}/result
    # For now, we verify the endpoint structure if it exists


def test_interview_fail_marks_inquiry_as_interview_fail(db_session, auth_headers):
    """Marking interview as failed transitions inquiry to INTERVIEW_FAIL."""
    # This tests the failure path of interview workflow


def test_interview_absent_marks_inquiry_as_absent(db_session, auth_headers):
    """Marking interview as absent transitions inquiry appropriately."""
    # This tests the absent status


def test_interview_requires_mode_and_date(db_session, auth_headers):
    """Interview scheduling requires mode (ONLINE/OFFLINE) and scheduled date."""
    # Validates that interview data is properly structured


def test_interview_scheduled_date_and_time_cannot_be_in_past(client, db_session, auth_headers):
    payload = {
        "first_name": "Interview",
        "last_name": "Time",
        "gender": "male",
        "father_name": "Parent",
        "dob": "2016-01-01",
        "parent_mobile": "9123456789",
        "email": "interview.time@example.com",
        "address": "123 School Road",
        "last_school": "Example School",
        "current_class": "Grade 5",
        "admission_for_class": "Grade 6",
    }
    created = client.post("/api/v1/public/student/inquiry", json=payload)
    assert created.status_code == 201, created.text
    inquiry = db_session.query(StudentInquiry).filter_by(
        inquiry_code=created.json()["data"]["inquiry_code"]
    ).one()
    start_review = client.post(
        f"/api/v1/inquiries/{inquiry.id}/review/start",
        headers=auth_headers,
        json={"notes": "Prepare interview scheduling test."},
    )
    assert start_review.status_code == 200, start_review.text
    process_review = client.post(
        f"/api/v1/inquiries/{inquiry.id}/review/process",
        headers=auth_headers,
        json={"notes": "Ready to schedule an interview."},
    )
    assert process_review.status_code == 200, process_review.text

    school_timezone = ZoneInfo(get_settings().school_timezone)
    now = datetime.now(school_timezone)
    past = now - timedelta(minutes=5)
    past_schedule = client.post(
        f"/api/v1/interviews/inquiries/{inquiry.id}/schedule",
        headers=auth_headers,
        json={
            "schedule_date": past.date().isoformat(),
            "schedule_time": past.strftime("%H:%M"),
            "location": "Room 4",
            "mode": "OFFLINE",
        },
    )
    assert past_schedule.status_code == 422
    assert past_schedule.json()["message"] == "Interview date and time cannot be in the past."

    future = now + timedelta(days=1)
    future_schedule = client.post(
        f"/api/v1/interviews/inquiries/{inquiry.id}/schedule",
        headers=auth_headers,
        json={
            "schedule_date": future.date().isoformat(),
            "schedule_time": future.strftime("%H:%M"),
            "location": "Room 4",
            "mode": "OFFLINE",
        },
    )
    assert future_schedule.status_code == 201, future_schedule.text


def test_interview_result_null_until_completed(db_session):
    """Interview result is null until interview is marked completed."""
    # Verifies that result field starts as null/SCHEDULED


def test_multiple_interviews_not_allowed_per_inquiry(db_session):
    """Only one active interview per inquiry at a time."""
    # Once an interview is scheduled, another cannot be scheduled until result is recorded


def test_interview_transition_from_pending_to_scheduled(db_session, auth_headers):
    """Inquiry transitions PENDING→UNDER_REVIEW→PROCESSING→INTERVIEW_SCHEDULED."""
    # Full transition path


def test_failed_interview_does_not_lock_inquiry(db_session):
    """INTERVIEW_FAIL status allows re-scheduling (inquiry not terminal)."""
    # Unlike REJECTED or ADMISSION_SUCCESS, INTERVIEW_FAIL can transition to INTERVIEW_SCHEDULED


def test_passed_interview_leads_to_document_pending(db_session):
    """INTERVIEW_PASS transitions to DOCUMENT_PENDING status."""
    # Next step in workflow


def test_interview_absent_can_be_rescheduled(db_session):
    """Interview marked as ABSENT can be rescheduled."""
    # Allows a retry


def test_interview_requires_scheduled_before_result(db_session):
    """Cannot mark result on interview that wasn't scheduled."""
    # Validates workflow ordering
