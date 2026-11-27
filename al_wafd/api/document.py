import frappe
from frappe import _


@frappe.whitelist()
def get_document_file(document_name):
    """Return a private file through a permission-checked endpoint."""

    if frappe.session.user == "Guest":
        frappe.throw(_("Login required"), frappe.PermissionError)

    document = frappe.get_doc("Traveller Document", document_name)
    document.check_permission("read")

    if not document.document_file:
        frappe.throw(_("No file attached to this document"))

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
        frappe.throw(_("Private file not found or not linked to this document"))

    file_doc = frappe.get_doc("File", files[0].name)
    file_doc.check_permission("read")

    frappe.local.response.filename = file_doc.file_name
    frappe.local.response.filecontent = file_doc.get_content()
    frappe.local.response.type = "download"
    frappe.local.response.display_content_as = "inline"


@frappe.whitelist()
def get_filtered_document_count(filters=None, or_filters=None):
    """Count documents using the current user's read permissions."""

    if frappe.session.user == "Guest":
        frappe.throw(_("Login required"), frappe.PermissionError)

    if not frappe.has_permission("Traveller Document", "read"):
        frappe.throw(_("Not permitted"), frappe.PermissionError)

    filters = frappe.parse_json(filters) if filters else []
    or_filters = frappe.parse_json(or_filters) if or_filters else []

    if not isinstance(filters, list) or not isinstance(or_filters, list):
        frappe.throw(_("Invalid document filters"))

    if len(filters) > 10 or len(or_filters) > 10:
        frappe.throw(_("Too many document filters"))

    allowed_fields = {
        "name",
        "customer",
        "document_number",
        "document_type",
        "verification_status",
        "expiry_date",
    }

    allowed_operators = {"=", "like", "<", "<=", ">", ">="}

    for condition in filters + or_filters:
        if (
            not isinstance(condition, list)
            or len(condition) != 3
            or condition[0] not in allowed_fields
            or condition[1].lower() not in allowed_operators
        ):
            frappe.throw(_("Invalid filter condition"))

    rows = frappe.get_list(
        "Traveller Document",
        fields=["name"],
        filters=filters,
        or_filters=or_filters,
        limit_page_length=0,
    )

    return len(rows)



@frappe.whitelist()
def get_document_expiry_summary():
    """Return permission-aware document expiry counts."""

    from frappe.utils import add_days, today

    if frappe.session.user == "Guest":
        frappe.throw(_("Login required"), frappe.PermissionError)

    if not frappe.has_permission("Traveller Document", "read"):
        frappe.throw(_("Not permitted"), frappe.PermissionError)

    current_date = today()
    future_date = add_days(current_date, 30)

    def count_documents(date_filters):
        rows = frappe.get_list(
            "Traveller Document",
            filters=[
                ["expiry_date", "is", "set"],
                *date_filters,
            ],
            fields=["name"],
            limit_page_length=0,
        )
        return len(rows)

    return {
        "valid": count_documents([
            ["expiry_date", ">", future_date],
        ]),
        "expiring": count_documents([
            ["expiry_date", ">=", current_date],
            ["expiry_date", "<=", future_date],
        ]),
        "expired": count_documents([
            ["expiry_date", "<", current_date],
        ]),
        "missing": len(frappe.get_list(
            "Traveller Document",
            filters=[["expiry_date", "is", "not set"]],
            fields=["name"],
            limit_page_length=0,
        )),
    }
