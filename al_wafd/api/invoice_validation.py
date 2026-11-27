import frappe
from frappe import _


def validate_booking_invoice(doc, method=None):

    booking_name = doc.get("custom_travel_booking")

    previous = doc.get_doc_before_save()

    if previous and previous.docstatus == 1:
        if previous.get("custom_travel_booking") != booking_name:
            frappe.throw(
                _("Submitted invoice booking reference cannot be changed.")
            )

    if doc.get("is_return") and doc.get("return_against"):

        original = frappe.db.get_value(
            doc.doctype,
            doc.return_against,
            ["custom_travel_booking", "company"],
            as_dict=True
        )

        if original and (
            booking_name or original.custom_travel_booking
        ):

            if booking_name != original.custom_travel_booking:
                frappe.throw(
                    _("Return invoice must reference the original booking.")
                )

            if doc.company != original.company:
                frappe.throw(
                    _("Return invoice company must match the original invoice.")
                )

    if not booking_name:
        return

    booking = frappe.get_doc("Travel Booking", booking_name)

    booking.check_permission("read")

    # AL WAFD DUPLICATE SALES INVOICE PROTECTION
    if (
        doc.doctype == "Sales Invoice"
        and not doc.get("is_return")
        and doc.docstatus < 2
    ):
        # Serialize invoice creation for the same booking.
        frappe.db.sql(
            """
            SELECT name
            FROM `tabTravel Booking`
            WHERE name = %s
            FOR UPDATE
            """,
            (booking_name,)
        )

        existing = frappe.db.sql(
            """
            SELECT name
            FROM `tabSales Invoice`
            WHERE custom_travel_booking = %s
              AND docstatus < 2
              AND IFNULL(is_return, 0) = 0
              AND name != %s
            LIMIT 1
            FOR UPDATE
            """,
            (booking_name, doc.name or ""),
            as_dict=True
        )

        if existing:
            frappe.throw(
                _("An active Sales Invoice already exists for this booking.")
            )


    if (
        booking.booking_status == "Cancelled"
        and not doc.get("is_return")
    ):
        frappe.throw(_("Cannot invoice a cancelled booking."))

    if not booking.quotation:
        frappe.throw(_("Booking quotation is required."))

    quotation = frappe.db.get_value(
        "Quotation",
        booking.quotation,
        ["company", "party_name", "docstatus"],
        as_dict=True
    )

    if not quotation or quotation.docstatus != 1:
        frappe.throw(_("Booking must have a submitted quotation."))

    if quotation.party_name != booking.customer:
        frappe.throw(_("Booking quotation customer mismatch."))

    if doc.company != quotation.company:
        frappe.throw(
            _("Invoice company must match the booking quotation company.")
        )

    if doc.doctype == "Sales Invoice":

        if doc.customer != booking.customer:
            frappe.throw(
                _("Invoice customer must match the booking customer.")
            )

        booking_currency = booking.get("currency")

        if booking_currency and doc.currency != booking_currency:
            frappe.throw(
                _("Sales Invoice currency must match booking currency.")
            )


# AL WAFD BOOKING DUE DATE SYNCHRONIZATION

def sync_invoice_due_date(doc, method=None):
    from frappe.utils import flt, getdate

    if doc.doctype != "Sales Invoice":
        return

    if doc.docstatus != 0 and getattr(doc, "_action", None) != "submit":
        return

    if doc.get("is_return") or doc.get("is_pos"):
        return

    if doc.get("is_opening") == "Yes":
        return

    booking_name = doc.get("custom_travel_booking")

    if not booking_name:
        return

    booking = frappe.get_doc("Travel Booking", booking_name)
    booking.check_permission("read")

    if not booking.payment_due_date:
        return

    if doc.get("payment_terms_template"):
        return

    schedule = doc.get("payment_schedule") or []

    if schedule:
        if (
            len(schedule) != 1
            or schedule[0].get("payment_term")
            or flt(schedule[0].invoice_portion) != 100
            or flt(schedule[0].discount)
        ):
            return

    due_date = getdate(booking.payment_due_date)

    if doc.posting_date and due_date < getdate(doc.posting_date):
        frappe.throw(
            _("Booking payment due date cannot be before invoice posting date.")
        )

    doc.due_date = due_date

    if schedule:
        schedule[0].due_date = due_date
