import frappe
from frappe import _
from frappe.utils import getdate, nowdate


def require_travel_staff():
    if frappe.session.user == "Guest":
        frappe.throw(
            _("Authentication required"),
            frappe.PermissionError,
        )

    allowed_roles = {
        "System Manager",
        "Travel Manager",
        "Travel Staff",
    }

    if not allowed_roles.intersection(set(frappe.get_roles())):
        frappe.throw(
            _("Travel staff access required"),
            frappe.PermissionError,
        )


@frappe.whitelist(methods=["GET"])
def get_customer_travellers(customer):
    require_travel_staff()

    if not customer:
        frappe.throw(_("Customer is required"))

    if not frappe.db.exists("Customer", customer):
        frappe.throw(_("Customer not found"))

    if not frappe.has_permission(
        "Customer",
        "read",
        doc=customer,
    ):
        frappe.throw(
            _("Not permitted to access this customer"),
            frappe.PermissionError,
        )

    travellers = frappe.get_list(
        "Traveller Profile",
        filters={"customer": customer},
        fields=[
            "name",
            "traveller_name",
            "customer",
            "passport_expiry_date",
        ],
        order_by="creation asc",
        limit_page_length=100,
    )

    for traveller in travellers:
        traveller["documents"] = frappe.get_list(
            "Traveller Document",
            filters={
                "traveller_profile": traveller["name"],
                "customer": customer,
            },
            fields=[
                "name",
                "document_type",
                "verification_status",
                "expiry_date",
            ],
            limit_page_length=100,
        )

        expiry = traveller.get("passport_expiry_date")

        traveller["passport_days_remaining"] = (
            (getdate(expiry) - getdate(nowdate())).days
            if expiry
            else None
        )

    return {
        "customer": customer,
        "traveller_count": len(travellers),
        "travellers": travellers,
    }


# Family participant validation

from frappe.utils import cint


def get_participant_names(doc):
    names = []

    if doc.get("traveller_profile"):
        names.append(doc.traveller_profile)

    for row in doc.get("additional_travellers") or []:
        if not row.traveller_profile:
            frappe.throw(_("Traveller profile is required."))

        names.append(row.traveller_profile)

    return names


def validate_participants(doc):
    names = get_participant_names(doc)
    additional = doc.get("additional_travellers") or []
    count = cint(doc.number_of_travellers)

    if count < 1 or count > 100:
        frappe.throw(
            _("Number of travellers must be between 1 and 100.")
        )

    if additional and not doc.traveller_profile:
        frappe.throw(_("Select a primary traveller first."))

    if len(names) != len(set(names)):
        frappe.throw(_("Duplicate travellers are not allowed."))

    for name in names:
        customer = frappe.db.get_value(
            "Traveller Profile",
            name,
            "customer"
        )

        if not customer or customer != doc.customer:
            frappe.throw(
                _("Traveller does not belong to this customer."),
                frappe.PermissionError
            )

    if len(names) > count:
        frappe.throw(
            _("Selected travellers exceed the declared traveller count.")
        )

    if additional and len(names) != count:
        frappe.throw(
            _("Traveller count must match selected participants.")
        )


def validate_booking_participants(doc):
    validate_participants(doc)

    if doc.booking_status not in ("Confirmed", "In Progress"):
        return

    names = get_participant_names(doc)

    if len(names) == cint(doc.number_of_travellers):
        return

    previous = doc.get_doc_before_save()

    if (
        previous
        and previous.booking_status == doc.booking_status
        and previous.customer == doc.customer
        and previous.number_of_travellers == doc.number_of_travellers
        and get_participant_names(previous) == names
    ):
        return

    frappe.throw(
        _("All travellers must be assigned before confirming the booking.")
    )


def validate_enquiry_event(doc, method=None):
    validate_participants(doc)


def inherit_enquiry_participants(doc):

    if not doc.is_new() or not doc.travel_enquiry:
        return

    enquiry = frappe.get_doc(
        "Travel Enquiry",
        doc.travel_enquiry
    )

    if enquiry.customer != doc.customer:
        frappe.throw(
            _("Booking and enquiry customer must match."),
            frappe.PermissionError
        )

    if doc.get("additional_travellers"):
        return

    participants = enquiry.get("additional_travellers") or []

    if not participants:
        return

    validate_participants(enquiry)

    if doc.traveller_profile and (
        doc.traveller_profile != enquiry.traveller_profile
    ):
        frappe.throw(
            _("Primary traveller must match the linked enquiry.")
        )

    if cint(doc.number_of_travellers) != cint(
        enquiry.number_of_travellers
    ):
        frappe.throw(
            _("Booking traveller count must match the accepted enquiry.")
        )

    doc.traveller_profile = enquiry.traveller_profile

    for row in participants:
        doc.append("additional_travellers", {
            "traveller_profile": row.traveller_profile
        })


def validate_booking_event(doc, method=None):
    inherit_enquiry_participants(doc)
    validate_booking_participants(doc)
