
import frappe
from frappe import _


def validate_active_agent(agent):

    if not agent:
        return

    status = frappe.db.get_value(
        "Travel Agent",
        agent,
        "status",
    )

    if status != "Active":
        frappe.throw(
            _("Please select an active Travel Agent.")
        )


def validate_enquiry_agent(doc, method=None):

    previous = doc.get_doc_before_save()

    if doc.enquiry_source == "Agent Portal":
        if not doc.travel_agent:
            frappe.throw(
                _("Travel Agent is required for agent enquiries.")
            )

    if not previous or previous.travel_agent != doc.travel_agent:

        validate_active_agent(doc.travel_agent)

        if previous and frappe.db.exists(
            "Travel Booking",
            {"travel_enquiry": doc.name},
        ):
            frappe.throw(
                _("Agent ownership cannot be changed after booking creation.")
            )


def validate_booking_agent(doc, method=None):

    previous = doc.get_doc_before_save()

    if doc.travel_enquiry:

        enquiry = frappe.db.get_value(
            "Travel Enquiry",
            doc.travel_enquiry,
            ["customer", "travel_agent"],
            as_dict=True,
        )

        if not enquiry:
            frappe.throw(_("Travel Enquiry does not exist."))

        if enquiry.customer != doc.customer:
            frappe.throw(
                _("Booking customer must match enquiry customer.")
            )

        if doc.travel_agent and (
            doc.travel_agent != enquiry.travel_agent
        ):
            frappe.throw(
                _("Booking agent must match enquiry agent.")
            )

        doc.travel_agent = enquiry.travel_agent

    elif doc.travel_agent:
        frappe.throw(
            _("An agent booking must reference its Travel Enquiry.")
        )

    if previous:

        if previous.travel_agent != doc.travel_agent:
            frappe.throw(
                _("Agent ownership cannot be changed after booking creation.")
            )

    else:

        validate_active_agent(doc.travel_agent)
