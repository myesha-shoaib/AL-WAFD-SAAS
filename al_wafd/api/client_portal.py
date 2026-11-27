
import frappe
from frappe import _
from frappe.utils import getdate, nowdate


def get_logged_in_customer():
    user = frappe.session.user

    if not user or user == "Guest":
        frappe.throw(
            _("Please log in first"),
            frappe.PermissionError,
        )

    user_doc = frappe.get_doc("User", user)

    if (
        not user_doc.enabled
        or user_doc.user_type != "Website User"
    ):
        frappe.throw(
            _("Client portal access is restricted"),
            frappe.PermissionError,
        )

    roles = set(frappe.get_roles(user))

    if roles.intersection({
        "Agent Portal",
        "System Manager",
        "Travel Manager",
        "Travel Staff",
    }):
        frappe.throw(
            _("This account cannot access the Client Portal."),
            frappe.PermissionError,
        )

    if frappe.db.exists("Travel Agent", {"user": user}):
        frappe.throw(
            _("Agent and customer accounts must be separate."),
            frappe.PermissionError,
        )

    customers = frappe.get_all(
        "Portal User",
        filters={
            "user": user,
            "parenttype": "Customer",
            "parentfield": "portal_users",
        },
        pluck="parent",
        limit_page_length=2,
    )

    if not customers:
        frappe.throw(
            _("No Customer account is linked to this user"),
            frappe.PermissionError,
        )

    if len(customers) != 1:
        frappe.throw(
            _("Multiple Customer mappings require staff review"),
            frappe.PermissionError,
        )

    return customers[0]


@frappe.whitelist(methods=["GET"])
def my_family():
    customer = get_logged_in_customer()

    # Portal User is an authorization mapping.
    # Only expose explicitly selected fields.
    travellers = frappe.get_all(
        "Traveller Profile",
        filters={"customer": customer},
        fields=[
            "name",
            "traveller_name",
            "family_relationship",
            "date_of_birth",
            "gender",
            "nationality",
            "passport_expiry_date",
        ],
        order_by="creation asc",
        limit_page_length=100,
    )

    for traveller in travellers:
        expiry = traveller.get("passport_expiry_date")

        traveller["passport_days_remaining"] = (
            (getdate(expiry) - getdate(nowdate())).days
            if expiry
            else None
        )

        traveller["documents"] = frappe.get_all(
            "Traveller Document",
            filters={
                "customer": customer,
                "traveller_profile": traveller["name"],
            },
            fields=[
                "name",
                "document_type",
                "verification_status",
                "expiry_date",
            ],
            limit_page_length=100,
        )

    return {
        "customer": customer,
        "traveller_count": len(travellers),
        "travellers": travellers,
    }


FAMILY_RELATIONSHIPS = {
    "Self", "Spouse", "Father", "Mother",
    "Son", "Daughter", "Brother", "Sister", "Other"
}


def set_family_details(
    doc,
    traveller_name,
    family_relationship,
    date_of_birth=None,
    gender=None,
    nationality=None,
):

    traveller_name = (traveller_name or "").strip()

    if not traveller_name or len(traveller_name) > 140:
        frappe.throw(_("Please enter a valid traveller name."))

    if family_relationship not in FAMILY_RELATIONSHIPS:
        frappe.throw(_("Invalid family relationship."))

    if date_of_birth:
        if getdate(date_of_birth) > getdate(nowdate()):
            frappe.throw(_("Date of birth cannot be in the future."))

    if nationality:
        if not frappe.db.exists("Country", nationality):
            frappe.throw(_("Invalid nationality."))

    if gender:
        options = frappe.get_meta(
            "Traveller Profile"
        ).get_field("gender").options or ""

        if gender not in options.splitlines():
            frappe.throw(_("Invalid gender."))

    doc.traveller_name = traveller_name
    doc.family_relationship = family_relationship
    doc.date_of_birth = date_of_birth or None
    doc.gender = gender or None
    doc.nationality = nationality or None


@frappe.whitelist(methods=["POST"])
def add_family_member(
    traveller_name,
    family_relationship,
    date_of_birth=None,
    gender=None,
    nationality=None,
):

    customer = get_logged_in_customer()

    doc = frappe.new_doc("Traveller Profile")
    doc.customer = customer

    set_family_details(
        doc,
        traveller_name,
        family_relationship,
        date_of_birth,
        gender,
        nationality,
    )

    doc.insert(ignore_permissions=True)

    return {
        "name": doc.name,
        "traveller_name": doc.traveller_name,
        "family_relationship": doc.family_relationship,
        "message": "Family member added successfully."
    }


@frappe.whitelist(methods=["POST"])
def update_family_member(
    traveller_profile,
    traveller_name,
    family_relationship,
    date_of_birth=None,
    gender=None,
    nationality=None,
):

    customer = get_logged_in_customer()

    doc = frappe.get_doc(
        "Traveller Profile",
        traveller_profile
    )

    if doc.customer != customer:
        frappe.throw(
            _("Traveller access denied."),
            frappe.PermissionError
        )

    verified_passport = frappe.db.exists(
        "Traveller Document",
        {
            "customer": customer,
            "traveller_profile": doc.name,
            "document_type": "Passport",
            "verification_status": "Verified",
        }
    )

    additional_bookings = frappe.get_all(
        "Travel Participant",
        filters={
            "parenttype": "Travel Booking",
            "parentfield": "additional_travellers",
            "traveller_profile": doc.name,
        },
        pluck="parent",
    )

    active_statuses = [
        "Awaiting Payment",
        "Confirmed",
        "In Progress",
    ]

    active_primary = frappe.db.exists(
        "Travel Booking",
        {
            "customer": customer,
            "traveller_profile": doc.name,
            "booking_status": ["in", active_statuses],
        }
    )

    active_additional = (
        frappe.db.exists(
            "Travel Booking",
            {
                "name": ["in", additional_bookings],
                "customer": customer,
                "booking_status": ["in", active_statuses],
            }
        )
        if additional_bookings else False
    )

    identity_protected = bool(
        verified_passport
        or active_primary
        or active_additional
        or doc.passport_number
    )

    previous_identity = (
        doc.traveller_name or "",
        str(doc.date_of_birth or ""),
        doc.gender or "",
        doc.nationality or "",
    )

    set_family_details(
        doc,
        traveller_name,
        family_relationship,
        date_of_birth,
        gender,
        nationality,
    )

    updated_identity = (
        doc.traveller_name or "",
        str(doc.date_of_birth or ""),
        doc.gender or "",
        doc.nationality or "",
    )

    if identity_protected and previous_identity != updated_identity:
        frappe.throw(
            _("Please contact travel staff to update protected identity details."),
            frappe.PermissionError
        )

    doc.save(ignore_permissions=True)

    return {
        "name": doc.name,
        "traveller_name": doc.traveller_name,
        "family_relationship": doc.family_relationship,
        "message": "Family member updated successfully."
    }


@frappe.whitelist(methods=["GET"])
def get_family_countries():
    get_logged_in_customer()

    return frappe.get_all(
        "Country",
        pluck="name",
        order_by="name asc",
        limit_page_length=500
    )
