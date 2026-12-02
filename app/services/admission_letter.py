"""Generate the parent-downloadable admission confirmation letter."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import date, datetime
from decimal import Decimal
from html import escape
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import (
    Flowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.models.admission import AdmissionDocument, InquiryAdmission
from app.models.enums import DocumentVerificationStatus

NAVY = colors.HexColor("#0b1528")
NAVY_LIGHT = colors.HexColor("#162b4d")
EMERALD = colors.HexColor("#0f5132")
GOLD = colors.HexColor("#fbbf24")
INK = colors.HexColor("#243247")
MUTED = colors.HexColor("#627083")
LINE = colors.HexColor("#dce2e8")
DEFAULT_FIELD_LABEL_COLOR = colors.HexColor("#f0f3f6")

_styles = getSampleStyleSheet()
_SCHOOL_NAME = ParagraphStyle(
    "AdmissionSchoolName",
    parent=_styles["Heading1"],
    fontName="Times-Bold",
    fontSize=16,
    leading=18,
    textColor=colors.white,
    spaceAfter=2,
)
_SCHOOL_DETAILS = ParagraphStyle(
    "AdmissionSchoolDetails",
    parent=_styles["Normal"],
    fontName="Helvetica",
    fontSize=6.7,
    leading=9,
    textColor=colors.HexColor("#e4eaf0"),
)
_REFERENCE = ParagraphStyle(
    "AdmissionReference",
    parent=_SCHOOL_DETAILS,
    fontSize=6.5,
    leading=9,
    alignment=TA_RIGHT,
)
_TITLE = ParagraphStyle(
    "AdmissionTitle",
    parent=_styles["Heading1"],
    fontName="Times-Bold",
    fontSize=18,
    leading=20,
    textColor=NAVY,
    spaceAfter=2,
)
_SUBTITLE = ParagraphStyle(
    "AdmissionSubtitle",
    parent=_styles["Normal"],
    fontName="Helvetica-Bold",
    fontSize=6.5,
    leading=8,
    textColor=EMERALD,
    tracking=0.8,
)
_BODY = ParagraphStyle(
    "AdmissionBody",
    parent=_styles["BodyText"],
    fontName="Helvetica",
    fontSize=7.6,
    leading=10.4,
    textColor=INK,
)
_BODY_SMALL = ParagraphStyle(
    "AdmissionBodySmall",
    parent=_BODY,
    fontSize=6.7,
    leading=8.5,
)
_SECTION_TITLE = ParagraphStyle(
    "AdmissionSectionTitle",
    parent=_BODY,
    fontName="Helvetica-Bold",
    fontSize=7.2,
    leading=9,
    textColor=colors.white,
)
_SECTION_NOTE = ParagraphStyle(
    "AdmissionSectionNote",
    parent=_SECTION_TITLE,
    fontName="Helvetica",
    fontSize=6,
    alignment=TA_RIGHT,
)
_FIELD_LABEL = ParagraphStyle(
    "AdmissionFieldLabel",
    parent=_BODY_SMALL,
    fontName="Helvetica-Bold",
    textColor=MUTED,
)
_FIELD_VALUE = ParagraphStyle(
    "AdmissionFieldValue",
    parent=_BODY_SMALL,
    textColor=INK,
)
_JOINING_LABEL = ParagraphStyle(
    "AdmissionJoiningLabel",
    parent=_BODY_SMALL,
    fontName="Helvetica-Bold",
    textColor=colors.white,
    alignment=TA_CENTER,
)
_JOINING_VALUE = ParagraphStyle(
    "AdmissionJoiningValue",
    parent=_BODY_SMALL,
    fontName="Helvetica-Bold",
    fontSize=7.1,
    textColor=colors.white,
    alignment=TA_CENTER,
)
_CENTERED = ParagraphStyle(
    "AdmissionCentered",
    parent=_BODY_SMALL,
    alignment=TA_CENTER,
)
_FOOTER = ParagraphStyle(
    "AdmissionFooter",
    parent=_BODY_SMALL,
    fontSize=6.2,
    leading=8,
    textColor=colors.HexColor("#e4eaf0"),
    alignment=TA_CENTER,
)


class _SchoolCrest(Flowable):
    def __init__(self) -> None:
        super().__init__()
        self.width = 18 * mm
        self.height = 18 * mm

    def draw(self) -> None:
        canvas = self.canv
        canvas.saveState()
        canvas.setFillColor(colors.white)
        canvas.setStrokeColor(GOLD)
        canvas.setLineWidth(1)
        canvas.roundRect(0, 0, self.width, self.height, 2 * mm, fill=1, stroke=1)
        shield = canvas.beginPath()
        shield.moveTo(3.2 * mm, 14.5 * mm)
        shield.lineTo(14.8 * mm, 14.5 * mm)
        shield.lineTo(13.9 * mm, 6 * mm)
        shield.lineTo(9 * mm, 2.8 * mm)
        shield.lineTo(4.1 * mm, 6 * mm)
        shield.close()
        canvas.setFillColor(NAVY)
        canvas.drawPath(shield, fill=1, stroke=0)
        canvas.setFillColor(GOLD)
        canvas.setFont("Helvetica-Bold", 6.5)
        canvas.drawCentredString(self.width / 2, 8.3 * mm, "RPS")
        canvas.setStrokeColor(colors.white)
        canvas.setLineWidth(0.6)
        canvas.line(5.5 * mm, 6.4 * mm, 12.5 * mm, 6.4 * mm)
        canvas.restoreState()


def _display(value: object | None, fallback: str = "Not recorded") -> str:
    if value is None:
        return fallback
    result = str(value).strip()
    return result or fallback


def _format_date(value: date | datetime | None, fallback: str = "Not recorded") -> str:
    return value.strftime("%d %B %Y") if value else fallback


def _format_decimal(value: Decimal | None, suffix: str = "") -> str:
    if value is None:
        return "Not recorded"
    return f"{value.normalize():f}{suffix}"


def _paragraph(
    value: object | None,
    style: ParagraphStyle,
    fallback: str = "Not recorded",
) -> Paragraph:
    return Paragraph(escape(_display(value, fallback)), style)


def _field_table(
    rows: Sequence[tuple[str, object | None]],
    label_color: colors.Color,
) -> Table:
    cells = [
        [
            Paragraph(escape(label), _FIELD_LABEL),
            _paragraph(value, _FIELD_VALUE),
        ]
        for label, value in rows
    ]
    table = Table(cells, colWidths=[30 * mm, 61 * mm], hAlign="LEFT")
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), label_color),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 2.2),
                ("RIGHTPADDING", (0, 0), (-1, -1), 2.2),
                ("TOPPADDING", (0, 0), (-1, -1), 2.2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2.2),
                ("LINEBELOW", (0, 0), (-1, -1), 0.35, LINE),
                ("LINEAFTER", (0, 0), (0, -1), 0.35, LINE),
            ]
        )
    )
    return table


def _section(
    title: str,
    note: str,
    left_rows: Sequence[tuple[str, object | None]],
    right_rows: Sequence[tuple[str, object | None]],
    header_color: colors.Color = NAVY_LIGHT,
    label_color: colors.Color = DEFAULT_FIELD_LABEL_COLOR,
) -> Table:
    header = Table(
        [
            [
                Paragraph(escape(title), _SECTION_TITLE),
                Paragraph(escape(note), _SECTION_NOTE),
            ]
        ],
        colWidths=[143 * mm, 43 * mm],
    )
    header.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), header_color),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    columns = Table(
        [[
            _field_table(left_rows, label_color),
            _field_table(right_rows, label_color),
        ]],
        colWidths=[95 * mm, 95 * mm],
    )
    columns.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ("LINEBEFORE", (1, 0), (1, 0), 0.6, LINE),
            ]
        )
    )
    section = Table([[header], [columns]], colWidths=[190 * mm])
    section.setStyle(
        TableStyle(
            [
                ("BOX", (0, 0), (-1, -1), 0.55, LINE),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
            ]
        )
    )
    return section


def _draw_page_frame(pdf_canvas: Canvas, _: SimpleDocTemplate) -> None:
    pdf_canvas.saveState()
    page_width, page_height = A4
    pdf_canvas.setStrokeColor(NAVY)
    pdf_canvas.setLineWidth(1.1)
    pdf_canvas.roundRect(5 * mm, 5 * mm, page_width - 10 * mm, page_height - 10 * mm, 3 * mm)
    pdf_canvas.setStrokeColor(GOLD)
    pdf_canvas.setLineWidth(0.45)
    pdf_canvas.roundRect(6.5 * mm, 6.5 * mm, page_width - 13 * mm, page_height - 13 * mm, 2.2 * mm)
    pdf_canvas.restoreState()


def _transfer_certificate_status(documents: list[AdmissionDocument]) -> str:
    for document in documents:
        if document.document_type == "transfer_certificate":
            if document.verification_status == DocumentVerificationStatus.VERIFIED.value:
                return "Submitted and verified"
            return _display(document.verification_status, "Status not recorded")
    return "Not recorded"


def create_admission_letter(admission: InquiryAdmission) -> bytes:
    """Create an A4 enrollment confirmation letter using current school records."""
    student = admission.student
    if student is None:
        raise ValueError("Admission letter generation requires an enrolled student.")

    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=10 * mm,
        rightMargin=10 * mm,
        topMargin=9 * mm,
        bottomMargin=9 * mm,
        title="RPS School Roh - Admission Confirmation",
        author="RPS School Roh",
    )

    inquiry = admission.inquiry
    student_name = " ".join(
        part for part in (inquiry.first_name, inquiry.middle_name, inquiry.last_name) if part
    )
    class_name = _display(admission.school_class.name)
    parent_name = _display(inquiry.father_name, "Parent or guardian")
    parent_mobile = _display(inquiry.parent_mobile)
    admission_reference = admission.admission_code or student.student_code
    documents = list(admission.documents)
    enrollment_date = _format_date(student.created_at)
    joining_date = _format_date(admission.joining_date)
    reporting_time = _display(admission.reporting_time, "Contact school office")
    gender_and_blood_group = " · ".join(
        value
        for value in (
            _display(inquiry.gender, "Not recorded").title(),
            f"Blood group: {_display(admission.blood_group, 'Not provided')}",
        )
        if value
    )

    school_info = [
        Paragraph("RPS SCHOOL ROH", _SCHOOL_NAME),
        Paragraph(
            "Learning Today, Leading Tomorrow<br/>"
            "Roh, Nawada, Bihar, India",
            _SCHOOL_DETAILS,
        ),
        Paragraph(
            "Office: +91 89675 58216&nbsp;&nbsp; | &nbsp;&nbsp;"
            "rpsschoolroh@gmail.com",
            _SCHOOL_DETAILS,
        ),
    ]
    reference_info = [
        Paragraph(f"<b>ADMISSION REF</b><br/>{escape(_display(admission_reference))}", _REFERENCE),
        Paragraph(f"<b>INQUIRY ID</b><br/>{escape(_display(inquiry.inquiry_code))}", _REFERENCE),
        Paragraph(f"<b>ENROLLED ON</b><br/>{escape(enrollment_date)}", _REFERENCE),
    ]
    reference_table = Table([[item] for item in reference_info], colWidths=[62 * mm])
    reference_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 2),
                ("RIGHTPADDING", (0, 0), (-1, -1), 2),
                ("TOPPADDING", (0, 0), (-1, -1), 1.3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1.3),
                ("LINEBELOW", (0, 0), (-1, 1), 0.35, colors.HexColor("#46607a")),
            ]
        )
    )
    letterhead = Table(
        [[_SchoolCrest(), school_info, reference_table]],
        colWidths=[20 * mm, 103 * mm, 67 * mm],
    )
    letterhead.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), NAVY),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LINEBEFORE", (2, 0), (2, 0), 0.6, GOLD),
            ]
        )
    )

    title_row = Table(
        [
            [
                [
                    Paragraph("OFFICIAL ENROLLMENT RECORD", _SUBTITLE),
                    Paragraph("Admission Confirmation", _TITLE),
                ],
                Table(
                    [
                        [Paragraph("SCHOOL JOINING DATE", _JOINING_LABEL)],
                        [Paragraph(escape(joining_date), _JOINING_VALUE)],
                        [Paragraph(f"Report: {escape(reporting_time)}", _JOINING_LABEL)],
                    ],
                    colWidths=[55 * mm],
                    style=TableStyle(
                        [
                            ("BACKGROUND", (0, 0), (-1, -1), EMERALD),
                            ("BOX", (0, 0), (-1, -1), 0.7, GOLD),
                            ("LEFTPADDING", (0, 0), (-1, -1), 5),
                            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                            ("TOPPADDING", (0, 0), (-1, -1), 2.4),
                            ("BOTTOMPADDING", (0, 0), (-1, -1), 2.4),
                        ]
                    ),
                ),
            ]
        ],
        colWidths=[125 * mm, 65 * mm],
    )
    title_row.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
                ("ALIGN", (1, 0), (1, 0), "RIGHT"),
            ]
        )
    )

    enrollment_fields = [
        ("Student ID", student.student_code),
        ("Admission reference", admission_reference),
        ("Inquiry ID", inquiry.inquiry_code),
        ("Academic year", admission.academic_year),
    ]
    assignment_fields = [
        (
            "Class & Section",
            f"{class_name} · Section {admission.section}"
            if admission.section
            else class_name,
        ),
        ("Roll number", student.roll_number),
        ("Enrolled on", enrollment_date),
        (
            "School joining date",
            f"{joining_date} ({reporting_time})"
            if admission.reporting_time
            else joining_date,
        ),
    ]
    profile_fields = [
        ("Student name", student_name),
        ("Date of birth", _format_date(inquiry.date_of_birth)),
        ("Gender / Blood group", gender_and_blood_group),
        ("Admission category", "General / Regular Admission"),
    ]
    school_history_fields = [
        ("Previous school", inquiry.last_school),
        (
            "Prev. marks / percentage",
            f"{_format_decimal(admission.last_school_marks)} / "
            f"{_format_decimal(admission.last_school_percentage, '%')}",
        ),
        ("Prev. school ID / roll no.", admission.last_school_id_or_roll_number),
        ("Transfer certificate (TC)", _transfer_certificate_status(documents)),
    ]
    parent_fields = [
        ("Parent / guardian", parent_name),
        ("Parent email", inquiry.email),
        ("Parent mobile", inquiry.parent_mobile),
    ]
    emergency_contact = (
        f"Same as {parent_mobile}" if parent_mobile != "Not recorded" else None
    )
    contact_fields = [
        ("Emergency contact", emergency_contact),
        ("Transport / hostel", "Not recorded"),
        ("Residential address", admission.permanent_address or inquiry.address),
    ]

    joining_note = Table(
        [[
            Paragraph(
                f"<b>First-Day Joining Checklist ({escape(joining_date)})</b><br/>"
                f"Please report to the School Office by <b>{escape(reporting_time)}</b> "
                "carrying a printed copy of this Admission Confirmation letter, the original "
                "Transfer Certificate (if pending), and two recent passport-size student "
                "photographs.",
                _BODY_SMALL,
            )
        ]],
        colWidths=[185 * mm],
    )
    joining_note.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f2f7f5")),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#a8cec2")),
                ("LINEBEFORE", (0, 0), (0, 0), 2.2, EMERALD),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )

    verification_badge = Table(
        [
            [Paragraph("ENROLLMENT CONFIRMED", _JOINING_LABEL)],
            [Paragraph(escape(_display(student.student_code)), _JOINING_VALUE)],
            [Paragraph("Recorded by RPS School Roh", _CENTERED)],
        ],
        colWidths=[52 * mm],
    )
    verification_badge.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), EMERALD),
                ("BOX", (0, 0), (-1, -1), 0.8, GOLD),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    signoff = Table(
        [
            [Paragraph("With best wishes for a successful academic journey.", _BODY)],
            [Paragraph("For RPS School Roh", _BODY)],
            [Paragraph("____________________________", _CENTERED)],
            [Paragraph("<b>Principal &amp; Admissions Registrar</b>", _CENTERED)],
        ],
        colWidths=[75 * mm],
    )
    signoff.setStyle(
        TableStyle(
            [
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("LEFTPADDING", (0, 0), (-1, -1), 2),
                ("RIGHTPADDING", (0, 0), (-1, -1), 2),
                ("TOPPADDING", (0, 0), (-1, -1), 1.2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1.2),
            ]
        )
    )
    signoff_row = Table(
        [[verification_badge, signoff]],
        colWidths=[95 * mm, 95 * mm],
    )
    signoff_row.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (0, 0), (0, 0), "LEFT"),
                ("ALIGN", (1, 0), (1, 0), "RIGHT"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
            ]
        )
    )
    footer = Table(
        [[
            Paragraph(
                "RPS SCHOOL ROH  |  Roh, Nawada, Bihar, India<br/>"
                "Office: +91 89675 58216  |  rpsschoolroh@gmail.com<br/>"
                "This letter confirms enrollment based on the school's admission record. "
                "Joining date and reporting time are assigned by school management.",
                _FOOTER,
            )
        ]],
        colWidths=[186 * mm],
    )
    footer.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), NAVY),
                ("LINEABOVE", (0, 0), (-1, 0), 1, GOLD),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )

    story = [
        letterhead,
        Spacer(1, 3 * mm),
        title_row,
        Spacer(1, 2 * mm),
        Paragraph(
            f"Dear {escape(parent_name)},<br/>"
            f"We are pleased to confirm the enrollment of <b>{escape(student_name)}</b> "
            f"at RPS School Roh. The student has been admitted to <b>Class "
            f"{escape(class_name)}</b> for the academic year "
            f"<b>{escape(_display(admission.academic_year))}</b>. "
            "Keep this letter for your records.",
            _BODY,
        ),
        Spacer(1, 2.5 * mm),
        _section(
            "Section A — Enrollment & Academic Assignment",
            "Confirmed seat allocation",
            enrollment_fields,
            assignment_fields,
            header_color=NAVY,
        ),
        Spacer(1, 2 * mm),
        _section(
            "Section B — Student & Previous School Profile",
            "Personal / academic record",
            profile_fields,
            school_history_fields,
            header_color=EMERALD,
            label_color=colors.HexColor("#edf5ef"),
        ),
        Spacer(1, 2 * mm),
        _section(
            "Section C — Parent / Guardian & Contact Details",
            "Registered guardian record",
            parent_fields,
            contact_fields,
            header_color=NAVY_LIGHT,
            label_color=colors.HexColor("#fff8e8"),
        ),
        Spacer(1, 2.5 * mm),
        joining_note,
        Spacer(1, 2.5 * mm),
        signoff_row,
        Spacer(1, 2 * mm),
        footer,
    ]

    document.build(story, onFirstPage=_draw_page_frame, onLaterPages=_draw_page_frame)
    return buffer.getvalue()
