"""Integration tests for public student inquiry APIs."""

import logging
import uuid

from app.core.logging.formatters import JSONFormatter


def get_unique_inquiry_payload(suffix=""):
    """Generate an inquiry payload that does not collide with other test data."""
    if not suffix:
        suffix = f"{uuid.uuid4().int % 10000:04d}"
    name_suffix = "".join(chr(ord("A") + int(char, 16)) for char in uuid.uuid4().hex[:6])
    phone_suffix = f"{uuid.uuid4().int % 10000:04d}"
    return {
        "first_name": f"Aarav {name_suffix}",
        "middle_name": "Kumar",
        "last_name": f"Sharma {name_suffix}",
        "gender": "male",
        "father_name": f"Rohit {name_suffix}",
        "dob": "2018-04-10",
        "student_mobile": f"987654{phone_suffix}",
        "parent_mobile": f"912345{phone_suffix}",
        "email": f"parent{suffix}@example.com",
        "address": "123 School Road, City",
        "last_school": "ABC Public School",
        "current_class": "Grade 4",
        "admission_for_class": "Grade 5",
        "last_school_percentage": 85.5,
}


def test_invalid_request_id_is_replaced_with_generated_uuid(client):
    response = client.get(
        "/live",
        headers={"X-Request-ID": "private@example.com"},
    )

    assert response.status_code == 200
    response_request_id = response.headers["X-Request-ID"]
    assert str(uuid.UUID(response_request_id)) == response_request_id
    assert response_request_id != "private@example.com"


def test_public_create_inquiry(client):
    """POST /public/student/inquiry returns inquiry_code and PENDING status."""
    payload = get_unique_inquiry_payload("001")
    response = client.post("/api/v1/public/student/inquiry", json=payload)
    if response.status_code != 201:
        print("CREATE RESPONSE JSON:", response.json())
    assert response.status_code == 201
    body = response.json()
    assert body["success"] is True
    data = body["data"]
    assert data["inquiry_code"].startswith("INQ")
    assert data["status"] == "PENDING"


def test_committed_service_event_is_correlated_and_redacted(client, caplog):
    payload = get_unique_inquiry_payload("101")
    with caplog.at_level(logging.INFO, logger="app.service"):
        response = client.post("/api/v1/public/student/inquiry", json=payload)

    assert response.status_code == 201
    event = next(
        record
        for record in caplog.records
        if getattr(record, "event", None) == "service.operation.committed"
        and getattr(record, "action", None) == "inquiry.create.public"
    )
    assert event.request_id == response.headers["X-Request-ID"]
    formatted = JSONFormatter().format(event)
    assert payload["email"] not in formatted
    assert payload["parent_mobile"] not in formatted
    assert payload["first_name"] not in formatted


def test_public_admission_classes_include_only_active_parent_facing_options(client, db_session):
    from app.models.class_model import Class

    active_class = Class(
        name="Public Grade 11",
        section="A",
        academic_year="2027-2028",
        capacity=30,
        status="active",
    )
    inactive_class = Class(
        name="Closed Grade 11",
        section=None,
        academic_year="2027-2028",
        capacity=30,
        status="inactive",
    )
    db_session.add_all([active_class, inactive_class])
    db_session.commit()

    response = client.get("/api/v1/public/student/classes")

    assert response.status_code == 200
    classes = response.json()["data"]
    assert {
        "id": active_class.id,
        "name": "Public Grade 11",
        "section": "A",
        "academic_year": "2027-2028",
    } in classes
    assert all(item["name"] != "Closed Grade 11" for item in classes)
    assert set(classes[0]) == {"id", "name", "section", "academic_year"}


def test_public_status_check(client):
    """GET status by inquiry_code returns timeline after create."""
    payload = get_unique_inquiry_payload("002")
    create_resp = client.post("/api/v1/public/student/inquiry", json=payload)
    assert create_resp.status_code == 201
    inquiry_code = create_resp.json()["data"]["inquiry_code"]

    status_resp = client.get(
        f"/api/v1/public/student/inquiry/status/{inquiry_code}",
        headers={
            "X-Parent-Email": payload["email"],
            "X-Parent-Mobile": payload["parent_mobile"],
        },
    )
    assert status_resp.status_code == 200
    status_body = status_resp.json()["data"]
    assert status_body["inquiry_code"] == inquiry_code
    assert status_body["status"] == "PENDING"
    assert len(status_body["status_timeline"]) >= 1
    assert status_body["status_timeline"][0]["to_status"] == "PENDING"


def test_public_status_requires_matching_contact_headers(client):
    payload = get_unique_inquiry_payload("105")
    create_resp = client.post("/api/v1/public/student/inquiry", json=payload)
    inquiry_code = create_resp.json()["data"]["inquiry_code"]

    response = client.get(
        f"/api/v1/public/student/inquiry/status/{inquiry_code}",
        headers={
            "X-Parent-Email": "wrong@example.com",
            "X-Parent-Mobile": payload["parent_mobile"],
        },
    )
    assert response.status_code == 401


def test_public_update_requires_credentials(client):
    """PUT update fails without matching verification fields."""
    payload = get_unique_inquiry_payload("003")
    create_resp = client.post("/api/v1/public/student/inquiry", json=payload)
    assert create_resp.status_code == 201
    inquiry_code = create_resp.json()["data"]["inquiry_code"]

    bad_update = {
        "inquiry_code": inquiry_code,
        "email": "wrong@example.com",
        "parent_mobile": "9123456789",
        "first_name": "Updated",
    }
    response = client.put("/api/v1/public/student/inquiry/update", json=bad_update)
    assert response.status_code == 401


def test_public_update_success(client):
    """PUT update succeeds when inquiry_code, email, and parent_mobile match."""
    payload = get_unique_inquiry_payload("004")
    create_resp = client.post("/api/v1/public/student/inquiry", json=payload)
    assert create_resp.status_code == 201
    inquiry_code = create_resp.json()["data"]["inquiry_code"]
    update_payload = {
        "inquiry_code": inquiry_code,
        "email": payload["email"],
        "parent_mobile": payload["parent_mobile"],
        "first_name": "AaravUpdated",
    }
    response = client.put("/api/v1/public/student/inquiry/update", json=update_payload)
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    # Name is not in public status response; verify via staff-less re-fetch
    status_resp = client.get(
        f"/api/v1/public/student/inquiry/status/{inquiry_code}",
        headers={
            "X-Parent-Email": payload["email"],
            "X-Parent-Mobile": payload["parent_mobile"],
        },
    )
    assert status_resp.status_code == 200
