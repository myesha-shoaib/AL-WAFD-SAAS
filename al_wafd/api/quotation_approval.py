
import frappe

from frappe import _
from frappe.utils import getdate, nowdate, now_datetime


STAFF_ROLES = {
    "System Manager",
    "Travel Manager",
    "Travel Staff",
}


def require_staff():
    user = frappe.session.user

    if user == "Guest":
        frappe.throw("Login required.", frappe.PermissionError)

    if not STAFF_ROLES.intersection(frappe.get_roles()):
        frappe.throw("Staff access required.", frappe.PermissionError)

    account = frappe.db.get_value(
        "User",
        user,
        ["enabled", "user_type"],
        as_dict=True
    )

    if (
        not account
        or not account.enabled
        or account.user_type != "System User"
    ):
        frappe.throw("Staff access required.", frappe.PermissionError)


@frappe.whitelist(methods=["POST"])
def confirm_acceptance(enquiry_name):

    require_staff()

    enquiry = frappe.get_doc("Travel Enquiry", enquiry_name)
    enquiry.check_permission("write")

    frappe.db.sql(
        "SELECT name FROM `tabTravel Enquiry` "
        "WHERE name = %s FOR UPDATE",
        (enquiry_name,)
    )

    enquiry.reload()
    enquiry.check_permission("write")

    if enquiry.enquiry_status != "Pending Staff Confirmation":
        frappe.throw("Enquiry is not awaiting staff confirmation.")

    if enquiry.client_quotation_response != "Accepted":
        frappe.throw("Client acceptance is required.")

    if not enquiry.acceptance_quotation:
        frappe.throw("Accepted quotation reference is missing.")

    if enquiry.quotation != enquiry.acceptance_quotation:
        frappe.throw("Quotation has changed since client acceptance.")

    locked = frappe.db.sql(
        "SELECT name FROM `tabQuotation` "
        "WHERE name = %s FOR UPDATE",
        (enquiry.quotation,)
    )

    if not locked:
        frappe.throw("Quotation no longer exists.")

    quotation = frappe.get_doc("Quotation", enquiry.quotation)
    quotation.reload()
    quotation.check_permission("read")

    if (
        quotation.docstatus != 1
        or quotation.quotation_to != "Customer"
        or quotation.party_name != enquiry.customer
        or quotation.custom_travel_enquiry != enquiry.name
    ):
        frappe.throw("Invalid linked quotation.")

    if quotation.status in (
        "Lost", "Cancelled", "Expired", "Ordered"
    ):
        frappe.throw("Quotation is no longer available.")

    if (
        quotation.valid_till
        and getdate(quotation.valid_till) < getdate(nowdate())
    ):
        frappe.throw("Quotation has expired.")

    frappe.db.set_value(
        "Travel Enquiry",
        enquiry.name,
        {
            "enquiry_status": "Quotation Accepted",
            "quotation_confirmed_by": frappe.session.user,
            "quotation_confirmed_on": now_datetime(),
        }
    )

    from al_wafd.api.milestone_alerts import notify_milestone

    notify_milestone(
        customer=enquiry.customer,
        milestone="quotation_accepted",
        event_id=quotation.name,
        travel_enquiry=enquiry.name,
        traveller_profile=enquiry.traveller_profile,
        message=(
            f"Our travel team has confirmed your acceptance "
            f"of quotation {quotation.name}. "
            "Your booking can now be prepared."
        )
    )

    return {
        "enquiry": enquiry.name,
        "enquiry_status": "Quotation Accepted",
        "confirmed": True
    }
