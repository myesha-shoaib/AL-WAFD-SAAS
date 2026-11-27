import frappe
from frappe import _


def validate_quotation(doc, method=None):
    if not doc.custom_travel_enquiry:
        return

    enquiry = frappe.get_doc("Travel Enquiry", doc.custom_travel_enquiry)

    if doc.quotation_to != "Customer":
        frappe.throw(_("Al Wafd quotations must be addressed to a Customer."))

    if doc.party_name != enquiry.customer:
        frappe.throw(_("Quotation Customer must match Travel Enquiry Customer."))

    if enquiry.quotation and enquiry.quotation != doc.name:
        frappe.throw(
            _("Travel Enquiry already has another linked Quotation: {0}").format(
                enquiry.quotation
            )
        )


def link_quotation(doc, method=None):
    if not doc.custom_travel_enquiry:
        return

    enquiry = frappe.get_doc("Travel Enquiry", doc.custom_travel_enquiry)

    if enquiry.quotation and enquiry.quotation != doc.name:
        frappe.throw(_("Travel Enquiry already has a linked Quotation."))

    enquiry.quotation = doc.name

    if enquiry.enquiry_status in ("New", "Under Review"):
        enquiry.enquiry_status = "Quotation Sent" if doc.docstatus == 1 else "Under Review"

    enquiry.save()


def update_quotation_status(doc, method=None):
    if not doc.custom_travel_enquiry:
        return

    enquiry = frappe.get_doc("Travel Enquiry", doc.custom_travel_enquiry)

    if enquiry.quotation != doc.name or doc.docstatus != 1:
        return

    if not enquiry.quotation_sent_on:
        enquiry.quotation_sent_on = frappe.utils.now_datetime()

    if enquiry.enquiry_status == "Under Review":
        enquiry.enquiry_status = "Quotation Sent"

    enquiry.save()


def before_cancel_quotation(doc, method=None):

    if not doc.custom_travel_enquiry:
        return

    from al_wafd.api.quotation_approval import require_staff

    require_staff()

    frappe.db.sql(
        "SELECT name FROM `tabTravel Enquiry` "
        "WHERE name = %s FOR UPDATE",
        (doc.custom_travel_enquiry,)
    )

    enquiry = frappe.get_doc(
        "Travel Enquiry",
        doc.custom_travel_enquiry
    )

    enquiry.check_permission("write")

    bookings = frappe.db.sql(
        """
        SELECT name
        FROM `tabTravel Booking`
        WHERE quotation = %s
        FOR UPDATE
        """,
        (doc.name,)
    )

    if bookings:
        frappe.throw(
            _("Cannot cancel a quotation linked to a Travel Booking.")
        )

    if enquiry.quotation != doc.name:
        return

    if enquiry.enquiry_status == "Confirmed":
        frappe.throw(
            _("Cannot cancel a confirmed enquiry quotation.")
        )


def reset_cancelled_quotation(doc, method=None):

    if not doc.custom_travel_enquiry:
        return

    enquiry = frappe.get_doc(
        "Travel Enquiry",
        doc.custom_travel_enquiry
    )

    if enquiry.quotation != doc.name:
        return

    if doc.docstatus != 2:
        frappe.throw(_("Quotation must be cancelled first."))

    from frappe.utils import escape_html
    import json

    history = {
        "quotation": doc.name,
        "previous_status": enquiry.enquiry_status,
        "client_response": enquiry.client_quotation_response,
        "client_remarks": enquiry.client_quotation_remarks,
        "response_date": enquiry.client_quotation_response_date,
        "accepted_quotation": enquiry.acceptance_quotation,
        "confirmed_by": enquiry.quotation_confirmed_by,
        "confirmed_on": enquiry.quotation_confirmed_on,
        "cancelled_by": frappe.session.user,
    }

    enquiry.add_comment(
        "Comment",
        text=(
            "Quotation cancelled. Previous response history:<br>"
            + escape_html(
                json.dumps(history, default=str, ensure_ascii=False)
            )
        )
    )

    frappe.db.set_value(
        "Travel Enquiry",
        enquiry.name,
        {
            "quotation": None,
            "enquiry_status": (
                "Cancelled"
                if enquiry.enquiry_status == "Cancelled"
                else "Under Review"
            ),
            "quotation_sent_on": None,
            "client_quotation_response": None,
            "client_quotation_remarks": None,
            "client_quotation_response_date": None,
            "acceptance_quotation": None,
            "quotation_confirmed_by": None,
            "quotation_confirmed_on": None,
        }
    )

    from al_wafd.api.alert_response import resolve_alert

    alerts = frappe.get_all(
        "Smart Alert",
        filters={
            "travel_enquiry": enquiry.name,
            "alert_type": "Quote Gone Quiet",
            "status": ["in", ["Pending", "Sent"]],
        },
        pluck="name",
    )

    for alert_name in alerts:
        resolve_alert(
            alert_name,
            "Previous quotation cancelled."
        )
