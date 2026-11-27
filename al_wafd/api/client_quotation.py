import frappe
from al_wafd.api.alert_response import resolve_alert
from frappe import _
from frappe.utils import getdate, nowdate, now_datetime

from al_wafd.api.client_portal import get_logged_in_customer


def get_client_quotation(enquiry_name, lock=False):
    customer = get_logged_in_customer()

    enquiry_name = str(enquiry_name or "").strip()

    if not enquiry_name:
        frappe.throw(_("Travel Enquiry is required."))

    # Lock the enquiry row while processing a client response.
    if lock:
        frappe.db.sql(
            "SELECT name FROM `tabTravel Enquiry` WHERE name = %s FOR UPDATE",
            (enquiry_name,),
        )

    enquiry = frappe.db.get_value(
        "Travel Enquiry",
        {"name": enquiry_name, "customer": customer},
        [
            "name",
            "customer",
            "traveller_profile",
            "quotation",
            "enquiry_status",
            "client_quotation_response",
            "client_quotation_remarks",
            "client_quotation_response_date",
        ],
        as_dict=True,
    )

    if not enquiry:
        frappe.throw(
            _("Enquiry not found or access denied."),
            frappe.PermissionError,
        )

    if not enquiry.quotation:
        frappe.throw(_("Quotation is not available yet."))

    if lock:

        locked = frappe.db.sql(
            "SELECT name FROM `tabQuotation` "
            "WHERE name = %s FOR UPDATE",
            (enquiry.quotation,)
        )

        if not locked:
            frappe.throw(_("Quotation no longer exists."))

    quotation = frappe.get_doc("Quotation", enquiry.quotation)

    if lock:
        quotation.reload()

    if (
        quotation.docstatus != 1
        or quotation.quotation_to != "Customer"
        or quotation.party_name != customer
        or quotation.get("custom_travel_enquiry") != enquiry.name
    ):
        frappe.throw(
            _("Quotation is not available for this enquiry."),
            frappe.PermissionError,
        )

    return enquiry, quotation


@frappe.whitelist(methods=["GET"])
def my_quotation(enquiry_name):
    enquiry, quotation = get_client_quotation(enquiry_name)

    return {
        "enquiry": enquiry.name,
        "quotation": quotation.name,
        "status": quotation.status,
        "transaction_date": quotation.transaction_date,
        "valid_till": quotation.valid_till,
        "currency": quotation.currency,
        "grand_total": quotation.grand_total,
        "client_response": enquiry.client_quotation_response or "Pending",
        "enquiry_status": enquiry.enquiry_status,
        "client_remarks": enquiry.client_quotation_remarks,
        "items": [
            {
                "item_code": item.item_code,
                "item_name": item.item_name,
                "description": item.description,
                "qty": item.qty,
                "rate": item.rate,
                "amount": item.amount,
            }
            for item in quotation.items
        ],
    }


def resolve_quote_alerts(enquiry_name):
    """Resolve outstanding quotation follow-up alerts."""
    alerts = frappe.get_all(
        "Smart Alert",
        filters={
            "travel_enquiry": enquiry_name,
            "alert_type": "Quote Gone Quiet",
            "status": ["in", ["Pending", "Sent"]],
        },
        pluck="name",
    )

    for alert_name in alerts:
        resolve_alert(
            alert_name,
            "Client responded to the quotation."
        )


@frappe.whitelist(methods=["POST"])
def respond_to_quotation(enquiry_name, response, remarks=None, quotation_name=None):
    if response not in ("Accepted", "Changes Requested"):
        frappe.throw(_("Invalid quotation response."))

    remarks = str(remarks or "").strip()

    if response == "Changes Requested" and not remarks:
        frappe.throw(_("Please explain the requested changes."))

    if len(remarks) > 2000:
        frappe.throw(_("Remarks cannot exceed 2000 characters."))

    enquiry, quotation = get_client_quotation(enquiry_name, lock=True)

    if not quotation_name or quotation.name != quotation_name:
        frappe.throw(
            _("Quotation has changed. Please reopen it before responding.")
        )

    if enquiry.enquiry_status != "Quotation Sent":
        frappe.throw(_("This enquiry is not awaiting quotation approval."))

    if enquiry.client_quotation_response in ("Accepted", "Changes Requested"):
        frappe.throw(_("A response has already been submitted."))

    if quotation.status in ("Lost", "Cancelled", "Expired", "Ordered"):
        frappe.throw(_("This quotation is no longer available for approval."))

    if quotation.valid_till and getdate(quotation.valid_till) < getdate(nowdate()):
        frappe.throw(_("Quotation has expired."))

    values = {
        "client_quotation_response": response,
        "client_quotation_remarks": remarks,
        "client_quotation_response_date": now_datetime(),
    }

    if response == "Accepted":
        values["enquiry_status"] = "Pending Staff Confirmation"
        values["acceptance_quotation"] = quotation.name
        values["quotation_confirmed_by"] = None
        values["quotation_confirmed_on"] = None

    # Only server-controlled response fields are updated.
    frappe.db.set_value(
        "Travel Enquiry",
        enquiry.name,
        values,
    )

    resolve_quote_alerts(enquiry.name)

    if response == "Accepted":
        from al_wafd.api.milestone_alerts import notify_milestone

        notify_milestone(
            customer=enquiry.customer,
            milestone="quotation_acceptance_requested",
            event_id=quotation.name,
            travel_enquiry=enquiry.name,
            traveller_profile=enquiry.traveller_profile,
            message=(
                f"Your acceptance of quotation {quotation.name} "
                "has been recorded. Our travel team will "
                "review and confirm the next steps."
            ),
        )

    return {
        "enquiry": enquiry.name,
        "quotation": quotation.name,
        "client_response": response,
        "enquiry_status": values.get(
            "enquiry_status",
            enquiry.enquiry_status,
        ),
        "message": (
            "Acceptance submitted. Awaiting staff confirmation."
            if response == "Accepted"
            else "Your change request has been submitted."
        ),
    }


@frappe.whitelist(methods=["POST"])
def mark_quotation_viewed(enquiry_name, quotation_name):

    enquiry, quotation = get_client_quotation(
        enquiry_name,
        lock=True,
    )

    if quotation.name != quotation_name:
        frappe.throw(
            _("Quotation has changed. Please reopen it.")
        )

    viewed_on = now_datetime()

    frappe.db.sql(
        """
        UPDATE `tabQuotation`
        SET
            custom_client_viewed = 1,
            custom_client_first_viewed_on = COALESCE(
                custom_client_first_viewed_on,
                %(viewed_on)s
            ),
            custom_client_last_viewed_on = %(viewed_on)s,
            custom_client_viewed_by = %(user)s
        WHERE
            name = %(quotation)s
            AND docstatus = 1
            AND quotation_to = 'Customer'
            AND party_name = %(customer)s
            AND custom_travel_enquiry = %(enquiry)s
        """,
        {
            "viewed_on": viewed_on,
            "user": frappe.session.user,
            "quotation": quotation.name,
            "customer": enquiry.customer,
            "enquiry": enquiry.name,
        },
    )

    frappe.clear_document_cache(
        "Quotation",
        quotation.name,
    )

    return {
        "quotation": quotation.name,
        "client_viewed": True,
    }
