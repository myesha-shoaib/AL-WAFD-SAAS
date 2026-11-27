import os

import frappe
from frappe import _
from frappe.utils.file_manager import save_file

from al_wafd.api.client_portal import get_logged_in_customer


ALLOWED_TYPES = {
    "Passport",
    "Visa",
    "CNIC",
    "National ID",
    "Birth Certificate",
    "Passport Photo",
    "Marriage Certificate",
    "Vaccination Certificate",
    "Travel Insurance",
    "Flight Ticket",
    "Hotel Voucher",
    "Other",
}

MAX_FILE_SIZE = 5 * 1024 * 1024


def validate_file(filename, content):
    extension = os.path.splitext(filename.lower())[1]

    if extension not in {".pdf", ".jpg", ".jpeg", ".png"}:
        frappe.throw(_("Only PDF, JPG and PNG files are allowed."))

    if not content:
        frappe.throw(_("File is empty."))

    if len(content) > MAX_FILE_SIZE:
        frappe.throw(_("Maximum file size is 5 MB."))

    if extension == ".pdf" and not content.startswith(b"%PDF-"):
        frappe.throw(_("Invalid PDF file."))

    if extension in {".jpg", ".jpeg"} and not content.startswith(b"\xff\xd8\xff"):
        frappe.throw(_("Invalid JPEG file."))

    if extension == ".png" and not content.startswith(b"\x89PNG\r\n\x1a\n"):
        frappe.throw(_("Invalid PNG file."))


def get_owned_document(document_name, customer):
    document = frappe.get_doc("Traveller Document", document_name)

    if document.customer != customer:
        frappe.throw(_("Document access denied."), frappe.PermissionError)

    traveller_customer = frappe.db.get_value(
        "Traveller Profile",
        document.traveller_profile,
        "customer",
    )

    if traveller_customer != customer:
        frappe.throw(_("Document access denied."), frappe.PermissionError)

    return document


@frappe.whitelist(methods=["POST"])
def upload_document():
    customer = get_logged_in_customer()

    traveller_profile = frappe.form_dict.get("traveller_profile")
    document_type = frappe.form_dict.get("document_type")
    document_number = frappe.form_dict.get("document_number")
    issue_date = frappe.form_dict.get("issue_date")
    expiry_date = frappe.form_dict.get("expiry_date")

    if not traveller_profile:
        frappe.throw(_("Traveller Profile is required."))

    if document_type not in ALLOWED_TYPES:
        frappe.throw(_("Invalid document type."))

    traveller_customer = frappe.db.get_value(
        "Traveller Profile",
        traveller_profile,
        "customer",
    )

    if traveller_customer != customer:
        frappe.throw(_("Traveller access denied."), frappe.PermissionError)

    uploaded = frappe.request.files.get("file")

    if not uploaded:
        frappe.throw(_("Please select a document."))

    filename = os.path.basename(uploaded.filename or "")
    content = uploaded.read(MAX_FILE_SIZE + 1)

    validate_file(filename, content)

    document = frappe.get_doc({
        "doctype": "Traveller Document",
        "customer": customer,
        "traveller_profile": traveller_profile,
        "document_type": document_type,
        "document_number": document_number,
        "issue_date": issue_date or None,
        "expiry_date": expiry_date or None,
        "verification_status": "Pending",
    })

    # Store the file privately before inserting the document.
    # The document_file field is mandatory on Traveller Document.
    file_doc = save_file(
        filename,
        content,
        None,
        None,
        is_private=1,
    )

    document.document_file = file_doc.file_url
    document.insert(ignore_permissions=True)

    # Attach the private file to the newly created document.
    file_doc = frappe.get_doc("File", file_doc.name)

    file_doc.attached_to_doctype = "Traveller Document"
    file_doc.attached_to_name = document.name
    file_doc.attached_to_field = "document_file"
    file_doc.save(ignore_permissions=True)

    return {
        "name": document.name,
        "document_type": document.document_type,
        "verification_status": document.verification_status,
        "message": "Document uploaded successfully.",
    }


@frappe.whitelist(methods=["GET"])
def download_document(document_name):
    customer = get_logged_in_customer()

    document = get_owned_document(document_name, customer)

    if not document.document_file:
        frappe.throw(_("No file attached."))

    files = frappe.get_all(
        "File",
        filters={
            "file_url": document.document_file,
            "attached_to_doctype": "Traveller Document",
            "attached_to_name": document.name,
            "is_private": 1,
        },
        fields=["name"],
        limit_page_length=1,
    )

    if not files:
        frappe.throw(_("Private document file not found."))

    file_doc = frappe.get_doc("File", files[0].name)

    frappe.local.response.filename = file_doc.file_name
    frappe.local.response.filecontent = file_doc.get_content()
    frappe.local.response.type = "download"
    frappe.local.response.display_content_as = "attachment"


@frappe.whitelist(methods=["GET"])
def my_document_checklist():
    from frappe.utils import getdate

    customer = get_logged_in_customer()
    today = getdate()

    travellers = frappe.get_all(
        "Traveller Profile",
        filters={"customer": customer},
        fields=["name", "traveller_name"],
        limit_page_length=0,
    )

    owned = {row.name for row in travellers}

    bookings = frappe.get_all(
        "Travel Booking",
        filters={
            "customer": customer,
            "booking_status": [
                "in",
                ["Pending", "Awaiting Payment",
                 "Confirmed", "In Progress"],
            ],
        },
        fields=["name"],
        limit_page_length=0,
    )

    documents = frappe.get_all(
        "Traveller Document",
        filters={"customer": customer},
        fields=[
            "name",
            "traveller_profile",
            "document_type",
            "verification_status",
            "expiry_date",
            "document_file",
        ],
        limit_page_length=0,
    )

    document_map = {}

    for doc in documents:
        if doc.traveller_profile not in owned:
            continue

        if not doc.document_file:
            continue

        key = (doc.traveller_profile, doc.document_type)
        document_map.setdefault(key, []).append(doc)

    result = {name: [] for name in owned}

    for booking_row in bookings:
        booking = frappe.get_doc(
            "Travel Booking", booking_row.name
        )

        if booking.customer != customer:
            continue

        participants = {booking.traveller_profile}

        for row in booking.get("additional_travellers") or []:
            participants.add(row.traveller_profile)

        participants = participants.intersection(owned)

        required = {
            row.document_type
            for row in booking.get("required_documents") or []
            if row.document_type
        }

        for traveller in sorted(participants):
            for document_type in sorted(required):

                records = document_map.get(
                    (traveller, document_type), []
                )

                valid = [
                    doc for doc in records
                    if doc.verification_status
                    not in ("Rejected", "Expired")
                    and (
                        not doc.expiry_date
                        or getdate(doc.expiry_date) >= today
                    )
                ]

                if any(
                    doc.verification_status == "Verified"
                    for doc in valid
                ):
                    status = "Verified"

                elif valid:
                    status = "Awaiting Verification"

                elif records:
                    status = "Replacement Required"

                else:
                    status = "Missing"

                result[traveller].append({
                    "booking": booking.name,
                    "document_type": document_type,
                    "status": status,
                    "upload_supported":
                        document_type in ALLOWED_TYPES,
                })

    return result
