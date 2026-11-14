from datetime import date

from sqlalchemy import select

from app.core.security import hash_password
from app.db.seed import _seed_classes, _seed_curriculum
from app.models.academics import ExaminationResult
from app.models.class_model import Class
from app.models.enums import UserStatus
from app.models.role import Role
from app.models.student import Student
from app.models.subject import ClassSubject, Subject, TeacherClassSubject
from app.models.teacher import Teacher
from app.models.user import User

PASSWORD = "ValidPassword@123"


def _create_student(db_session, class_record: Class, code: str, email: str) -> tuple[Student, User]:
    role = db_session.scalar(select(Role).where(Role.code == "STUDENT"))
    user = User(
        first_name="Test",
        last_name="Student",
        email=email,
        password_hash=hash_password(PASSWORD),
        status=UserStatus.ACTIVE.value,
    )
    user.roles.append(role)
    db_session.add(user)
    db_session.flush()
    student = Student(
        user_id=user.id,
        student_code=code,
        first_name=user.first_name,
        last_name=user.last_name,
        date_of_birth=date(2015, 5, 10),
        gender="other",
        email=email,
        class_id=class_record.id,
        current_class_id=class_record.id,
        academic_year=class_record.academic_year,
        roll_number=int(code[-1]),
        status="active",
    )
    db_session.add(student)
    db_session.flush()
    return student, user


def _student_headers(client, email: str) -> dict[str, str]:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": PASSWORD, "portal": "student"},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['data']['access_token']}"}


def test_admin_examination_publication_correction_and_student_privacy(
    client,
    db_session,
    auth_headers,
):
    class_record = Class(
        name="Grade 8",
        section="B",
        academic_year="2026-2027",
        capacity=30,
        status="active",
    )
    subject = Subject(code="SCI-8", name="Science", category="Core")
    db_session.add_all([class_record, subject])
    db_session.flush()
    db_session.add(
        ClassSubject(
            class_id=class_record.id,
            subject_id=subject.id,
            subject_type="mandatory",
            is_active=True,
        )
    )
    first_student, first_user = _create_student(
        db_session, class_record, "RPS98001", "student.one@example.test"
    )
    second_student, _ = _create_student(
        db_session, class_record, "RPS98002", "student.two@example.test"
    )
    db_session.commit()

    created = client.post(
        "/api/v1/academics/examinations",
        headers=auth_headers,
        json={
            "name": "Term 1",
            "class_id": class_record.id,
            "examination_type": "term",
            "start_date": "2026-11-02",
            "end_date": "2026-11-13",
            "subjects": [
                {
                    "subject_id": subject.id,
                    "max_marks": 100,
                    "passing_marks": 40,
                    "components": [
                        {
                            "name": "Written",
                            "component_type": "theory",
                            "max_marks": 100,
                            "passing_marks": 40,
                        }
                    ],
                }
            ],
        },
    )
    assert created.status_code == 201
    examination = created.json()["data"]
    examination_id = examination["id"]
    component_id = examination["subjects"][0]["components"][0]["id"]

    scheduled = client.post(
        f"/api/v1/academics/examinations/{examination_id}/schedule",
        headers=auth_headers,
    )
    assert scheduled.status_code == 200
    marks = client.post(
        f"/api/v1/academics/examinations/{examination_id}/marks",
        headers=auth_headers,
        json={
            "marks": [
                {
                    "student_id": first_student.id,
                    "component_id": component_id,
                    "status": "PRESENT",
                    "obtained_marks": 84,
                },
                {
                    "student_id": second_student.id,
                    "component_id": component_id,
                    "status": "PRESENT",
                    "obtained_marks": 39,
                },
            ]
        },
    )
    assert marks.status_code == 200

    published = client.post(
        f"/api/v1/academics/examinations/{examination_id}/publish",
        headers=auth_headers,
    )
    assert published.status_code == 200
    assert published.json()["data"]["status"] == "published"
    result_rows = client.get(
        f"/api/v1/academics/examinations/{examination_id}/results",
        headers=auth_headers,
    )
    assert result_rows.status_code == 200
    results = {row["student_id"]: row for row in result_rows.json()["data"]}
    assert results[first_student.id]["percentage"] == 84
    assert results[first_student.id]["grade"] == "A+"
    assert results[first_student.id]["status"] == "PASS"
    assert results[first_student.id]["subjects"] == [
        {
            "subject_id": subject.id,
            "subject_name": "Science",
            "max_marks": 100,
            "obtained_marks": 84,
            "percentage": 84,
            "grade": "A+",
            "status": "PASS",
        }
    ]
    assert results[second_student.id]["status"] == "FAIL"

    student_headers = _student_headers(client, first_user.email)
    private_results = client.get(
        "/api/v1/academics/students/me/results",
        headers=student_headers,
    )
    assert private_results.status_code == 200
    assert len(private_results.json()["data"]) == 1
    assert private_results.json()["data"][0]["examination_id"] == examination_id
    assert private_results.json()["data"][0]["marks"][0]["obtained_marks"] == 84
    assert private_results.json()["data"][0]["subjects"][0]["grade"] == "A+"
    assert (
        client.get(
            f"/api/v1/academics/examinations/{examination_id}/results",
            headers=student_headers,
        ).status_code
        == 403
    )

    correction = client.post(
        f"/api/v1/academics/examinations/{examination_id}/corrections",
        headers=auth_headers,
        json={
            "reason": "Verified original score entry",
            "marks": [
                {
                    "student_id": second_student.id,
                    "component_id": component_id,
                    "status": "PRESENT",
                    "obtained_marks": 45,
                }
            ],
        },
    )
    assert correction.status_code == 200
    revised_result = db_session.scalar(
        select(ExaminationResult).where(
            ExaminationResult.examination_id == examination_id,
            ExaminationResult.student_id == second_student.id,
        )
    )
    assert revised_result.percentage == 45
    assert revised_result.grade == "C"
    assert revised_result.result_status == "PASS"

    custom_scale = client.put(
        "/api/v1/academics/grading-scales/CUSTOM",
        headers=auth_headers,
        json={
            "rules": [
                {
                    "grade": "S",
                    "minimum_percentage": 0,
                    "maximum_percentage": 100,
                    "description": "School scale",
                }
            ]
        },
    )
    assert custom_scale.status_code == 200
    assignment = client.put(
        f"/api/v1/academics/classes/{class_record.id}/grading-scale",
        headers=auth_headers,
        json={"scale_code": "CUSTOM"},
    )
    assert assignment.status_code == 200
    corrected = client.post(
        f"/api/v1/academics/examinations/{examination_id}/corrections",
        headers=auth_headers,
        json={
            "reason": "Recalculate on assigned class scale",
            "marks": [
                {
                    "student_id": first_student.id,
                    "component_id": component_id,
                    "status": "PRESENT",
                    "obtained_marks": 84,
                }
            ],
        },
    )
    assert corrected.status_code == 200
    custom_results = client.get(
        f"/api/v1/academics/examinations/{examination_id}/results",
        headers=auth_headers,
    )
    assert custom_results.status_code == 200
    assert all(row["grade"] == "S" for row in custom_results.json()["data"])
    assert all(
        row["subjects"][0]["grade"] == "S"
        for row in custom_results.json()["data"]
    )


def test_academic_examination_validates_configuration_and_marks(
    client,
    db_session,
    auth_headers,
):
    class_record = Class(
        name="Grade 9",
        section="A",
        academic_year="2026-2027",
        capacity=30,
        status="active",
    )
    subject = Subject(code="MATH-9", name="Mathematics")
    db_session.add_all([class_record, subject])
    db_session.flush()
    db_session.add(ClassSubject(class_id=class_record.id, subject_id=subject.id))
    student, _ = _create_student(db_session, class_record, "RPS99001", "student.nine@example.test")
    db_session.commit()

    invalid_components = client.post(
        "/api/v1/academics/examinations",
        headers=auth_headers,
        json={
            "name": "Invalid component totals",
            "class_id": class_record.id,
            "examination_type": "term",
            "start_date": "2026-12-10",
            "end_date": "2026-12-09",
            "subjects": [
                {
                    "subject_id": subject.id,
                    "max_marks": 50,
                    "passing_marks": 20,
                    "components": [
                        {
                            "name": "Written",
                            "component_type": "theory",
                            "max_marks": 100,
                            "passing_marks": 20,
                        }
                    ],
                }
            ],
        },
    )
    assert invalid_components.status_code == 422

    created = client.post(
        "/api/v1/academics/examinations",
        headers=auth_headers,
        json={
            "name": "Valid exam",
            "class_id": class_record.id,
            "examination_type": "term",
            "start_date": "2026-12-09",
            "end_date": "2026-12-10",
            "subjects": [
                {
                    "subject_id": subject.id,
                    "max_marks": 50,
                    "passing_marks": 20,
                    "components": [
                        {
                            "name": "Written",
                            "component_type": "theory",
                            "max_marks": 50,
                            "passing_marks": 20,
                        }
                    ],
                }
            ],
        },
    )
    assert created.status_code == 201
    examination_id = created.json()["data"]["id"]
    component_id = created.json()["data"]["subjects"][0]["components"][0]["id"]
    assert (
        client.post(
            f"/api/v1/academics/examinations/{examination_id}/schedule",
            headers=auth_headers,
        ).status_code
        == 200
    )

    over_max = client.post(
        f"/api/v1/academics/examinations/{examination_id}/marks",
        headers=auth_headers,
        json={
            "marks": [
                {
                    "student_id": student.id,
                    "component_id": component_id,
                    "status": "PRESENT",
                    "obtained_marks": 51,
                }
            ]
        },
    )
    assert over_max.status_code == 422

    incomplete = client.post(
        f"/api/v1/academics/examinations/{examination_id}/publish",
        headers=auth_headers,
    )
    assert incomplete.status_code == 422


def test_teacher_academic_access_is_limited_to_assigned_subjects(
    client,
    db_session,
    auth_headers,
):
    class_record = Class(
        name="Grade 10",
        section="A",
        academic_year="2026-2027",
        capacity=30,
        status="active",
    )
    mathematics = Subject(code="MATH-10", name="Mathematics")
    science = Subject(code="SCI-10", name="Science")
    teacher_role = db_session.scalar(select(Role).where(Role.code == "TEACHER"))
    teacher_user = User(
        first_name="Assigned",
        last_name="Teacher",
        email="assigned.academic.teacher@example.test",
        password_hash=hash_password(PASSWORD),
        status=UserStatus.ACTIVE.value,
    )
    teacher_user.roles.append(teacher_role)
    db_session.add_all([class_record, mathematics, science, teacher_user])
    db_session.flush()
    teacher = Teacher(
        user_id=teacher_user.id,
        employee_no="EMP-ACADEMIC-ASSIGNED",
        first_name=teacher_user.first_name,
        last_name=teacher_user.last_name,
        email=teacher_user.email,
        status="active",
    )
    db_session.add(teacher)
    db_session.flush()
    db_session.add_all(
        [
            ClassSubject(class_id=class_record.id, subject_id=mathematics.id),
            ClassSubject(class_id=class_record.id, subject_id=science.id),
            TeacherClassSubject(
                teacher_id=teacher.id,
                class_id=class_record.id,
                subject_id=mathematics.id,
                is_active=True,
            ),
        ]
    )
    student, _ = _create_student(
        db_session,
        class_record,
        "RPS10001",
        "student.academic.scope@example.test",
    )
    db_session.commit()

    created = client.post(
        "/api/v1/academics/examinations",
        headers=auth_headers,
        json={
            "name": "Grade 10 Term 1",
            "class_id": class_record.id,
            "examination_type": "term",
            "start_date": "2026-11-02",
            "end_date": "2026-11-13",
            "subjects": [
                {
                    "subject_id": subject.id,
                    "max_marks": 100,
                    "passing_marks": 40,
                    "components": [
                        {
                            "name": "Written",
                            "component_type": "theory",
                            "max_marks": 100,
                            "passing_marks": 40,
                        }
                    ],
                }
                for subject in (mathematics, science)
            ],
        },
    )
    assert created.status_code == 201
    examination = created.json()["data"]
    examination_id = examination["id"]
    component_ids = {
        subject["subject_id"]: subject["components"][0]["id"]
        for subject in examination["subjects"]
    }
    assert client.post(
        f"/api/v1/academics/examinations/{examination_id}/schedule",
        headers=auth_headers,
    ).status_code == 200

    teacher_login = client.post(
        "/api/v1/auth/login",
        json={"email": teacher_user.email, "password": PASSWORD, "portal": "teacher"},
    )
    assert teacher_login.status_code == 200
    teacher_headers = {
        "Authorization": f"Bearer {teacher_login.json()['data']['access_token']}"
    }
    visible_examinations = client.get(
        "/api/v1/academics/examinations",
        headers=teacher_headers,
    )
    assert visible_examinations.status_code == 200
    assert len(visible_examinations.json()["data"]) == 1
    assert [
        item["subject_id"] for item in visible_examinations.json()["data"][0]["subjects"]
    ] == [mathematics.id]

    roster = client.get(
        f"/api/v1/academics/examinations/{examination_id}/roster",
        headers=teacher_headers,
    )
    assert roster.status_code == 200
    assert [item["subject_id"] for item in roster.json()["data"][0]["subjects"]] == [
        mathematics.id
    ]

    unauthorized_mark = client.post(
        f"/api/v1/academics/examinations/{examination_id}/marks",
        headers=teacher_headers,
        json={
            "marks": [
                {
                    "student_id": student.id,
                    "component_id": component_ids[science.id],
                    "status": "PRESENT",
                    "obtained_marks": 90,
                }
            ]
        },
    )
    assert unauthorized_mark.status_code == 403
    assert client.post(
        f"/api/v1/academics/examinations/{examination_id}/marks",
        headers=teacher_headers,
        json={
            "marks": [
                {
                    "student_id": student.id,
                    "component_id": component_ids[mathematics.id],
                    "status": "PRESENT",
                    "obtained_marks": 85,
                }
            ]
        },
    ).status_code == 200

    assert client.post(
        f"/api/v1/academics/examinations/{examination_id}/marks",
        headers=auth_headers,
        json={
            "marks": [
                {
                    "student_id": student.id,
                    "component_id": component_ids[science.id],
                    "status": "PRESENT",
                    "obtained_marks": 75,
                }
            ]
        },
    ).status_code == 200
    assert client.post(
        f"/api/v1/academics/examinations/{examination_id}/publish",
        headers=auth_headers,
    ).status_code == 200
    teacher_results = client.get(
        f"/api/v1/academics/examinations/{examination_id}/results",
        headers=teacher_headers,
    )
    assert teacher_results.status_code == 200
    result = teacher_results.json()["data"][0]
    assert result["total_max_marks"] == 100
    assert result["total_obtained_marks"] == 85
    assert [subject_result["subject_name"] for subject_result in result["subjects"]] == [
        "Mathematics"
    ]


def test_class_curriculum_teacher_assignment_and_student_elective_access(
    client,
    db_session,
    auth_headers,
):
    class_record = Class(
        name="Grade 7",
        section="C",
        academic_year="2026-2027",
        capacity=30,
        status="active",
    )
    mandatory = Subject(code="ENG-7", name="English", category="Languages")
    elective = Subject(code="ART-7", name="Visual Arts", category="Creative")
    inactive = Subject(
        code="OLD-7",
        name="Inactive subject",
        category="Creative",
        is_active=False,
    )
    db_session.add_all([class_record, mandatory, elective, inactive])
    db_session.flush()
    db_session.add_all(
        [
            ClassSubject(class_id=class_record.id, subject_id=mandatory.id),
            ClassSubject(
                class_id=class_record.id,
                subject_id=inactive.id,
                subject_type="elective",
            ),
        ]
    )
    teacher = Teacher(
        employee_no="EMP-ACADEMIC-7",
        first_name="Curriculum",
        last_name="Teacher",
        email="curriculum.teacher@example.test",
        status="active",
    )
    db_session.add(teacher)
    student, student_user = _create_student(
        db_session, class_record, "RPS97001", "student.elective@example.test"
    )
    db_session.commit()

    configure = client.put(
        f"/api/v1/academics/classes/{class_record.id}/subjects/{elective.id}",
        headers=auth_headers,
        json={"subject_type": "elective", "stream": "Creative Arts", "is_active": True},
    )
    assert configure.status_code == 200
    assign_teacher = client.put(
        f"/api/v1/academics/classes/{class_record.id}/subjects/{elective.id}/teacher",
        headers=auth_headers,
        params={"teacher_id": teacher.id},
    )
    assert assign_teacher.status_code == 200

    curriculum = client.get(
        f"/api/v1/academics/classes/{class_record.id}/subjects",
        headers=auth_headers,
    )
    assert curriculum.status_code == 200
    offerings = {item["subject_id"]: item for item in curriculum.json()["data"]}
    assert offerings[mandatory.id]["subject_type"] == "mandatory"
    assert offerings[elective.id]["stream"] == "Creative Arts"
    assert offerings[elective.id]["teacher_id"] == teacher.id

    selection = client.put(
        f"/api/v1/academics/students/{student.id}/electives",
        headers=auth_headers,
        json=[inactive.id],
    )
    assert selection.status_code == 422
    selection = client.put(
        f"/api/v1/academics/students/{student.id}/electives",
        headers=auth_headers,
        json=[elective.id],
    )
    assert selection.status_code == 200
    student_headers = _student_headers(client, student_user.email)
    student_subjects = client.get(
        "/api/v1/academics/students/me/subjects",
        headers=student_headers,
    )
    assert student_subjects.status_code == 200
    subjects = {item["subject_id"]: item for item in student_subjects.json()["data"]}
    assert subjects[mandatory.id]["selected"] is True
    assert subjects[elective.id]["selected"] is True


def test_senior_class_subjects_and_electives_are_stream_scoped(
    client,
    db_session,
    auth_headers,
):
    class_record = Class(
        name="11th Grade",
        section="B",
        academic_year="2026-2027",
        capacity=30,
        status="active",
    )
    common = Subject(code="ENG-11", name="English")
    science = Subject(code="PHY-11", name="Physics")
    commerce = Subject(code="ACC-11", name="Accountancy")
    db_session.add_all([class_record, common, science, commerce])
    db_session.flush()
    db_session.add_all(
        [
            ClassSubject(
                class_id=class_record.id,
                subject_id=common.id,
                subject_type="mandatory",
            ),
            ClassSubject(
                class_id=class_record.id,
                subject_id=science.id,
                subject_type="elective",
                stream="science",
            ),
            ClassSubject(
                class_id=class_record.id,
                subject_id=commerce.id,
                subject_type="elective",
                stream="commerce",
            ),
        ]
    )
    student, _ = _create_student(
        db_session, class_record, "RPS11001", "student.science@example.test"
    )
    student.stream = "science"
    db_session.commit()

    subjects = client.get(
        f"/api/v1/academics/students/{student.id}/subjects",
        headers=auth_headers,
    )
    assert subjects.status_code == 200
    visible_ids = {row["subject_id"] for row in subjects.json()["data"]}
    assert visible_ids == {common.id, science.id}

    selection = client.put(
        f"/api/v1/academics/students/{student.id}/electives",
        headers=auth_headers,
        json=[science.id],
    )
    assert selection.status_code == 200
    wrong_stream_selection = client.put(
        f"/api/v1/academics/students/{student.id}/electives",
        headers=auth_headers,
        json=[commerce.id],
    )
    assert wrong_stream_selection.status_code == 422


def test_starter_curriculum_seed_is_idempotent(db_session):
    _seed_classes(db_session)
    _seed_curriculum(db_session)
    first_subject_count = len(db_session.scalars(select(Subject)).all())
    first_offering_count = len(db_session.scalars(select(ClassSubject)).all())

    _seed_classes(db_session)
    _seed_curriculum(db_session)
    db_session.flush()

    assert len(db_session.scalars(select(Subject)).all()) == first_subject_count
    assert len(db_session.scalars(select(ClassSubject)).all()) == first_offering_count
    class_names = set(db_session.scalars(select(Class.name)).all())
    assert {"Nursery", "LKG", "UKG", "11th Grade", "12th Grade"} <= class_names
    senior_class = db_session.scalar(
        select(Class).where(Class.name == "11th Grade", Class.section == "A")
    )
    senior_streams = set(
        db_session.scalars(
            select(ClassSubject.stream).where(
                ClassSubject.class_id == senior_class.id,
                ClassSubject.stream.is_not(None),
            )
        ).all()
    )
    assert senior_streams == {"science", "commerce", "humanities"}


def test_teacher_cannot_manage_academic_configuration(client, db_session):
    teacher_role = db_session.scalar(select(Role).where(Role.code == "TEACHER"))
    teacher_user = User(
        first_name="Academic",
        last_name="Teacher",
        email="academic.teacher@example.test",
        password_hash=hash_password(PASSWORD),
        status=UserStatus.ACTIVE.value,
    )
    teacher_user.roles.append(teacher_role)
    db_session.add(teacher_user)
    db_session.commit()
    login = client.post(
        "/api/v1/auth/login",
        json={"email": teacher_user.email, "password": PASSWORD, "portal": "teacher"},
    )
    assert login.status_code == 200
    teacher_headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}

    response = client.get(
        "/api/v1/academics/classes/1/subjects",
        headers=teacher_headers,
    )
    assert response.status_code == 403
