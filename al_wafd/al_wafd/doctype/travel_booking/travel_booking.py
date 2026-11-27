import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import getdate


class TravelBooking(Document):

    def validate(self):
        self.validate_booking_workflow()
        self.validate_travel_dates()
        self.validate_enquiry()
        self.validate_quotation()
        self.prevent_duplicate_booking()

    def validate_travel_dates(self):
        if self.departure_date and self.return_date:
            if getdate(self.return_date) < getdate(self.departure_date):
                frappe.throw(
                    _("Return Date cannot be earlier than Departure Date.")
                )

    def validate_enquiry(self):
        if not self.travel_enquiry:
            frappe.throw(_("Travel Enquiry is required."))

        enquiry = frappe.get_doc("Travel Enquiry", self.travel_enquiry)

        if enquiry.customer != self.customer:
            frappe.throw(
                _("Booking Customer must match Travel Enquiry Customer.")
            )

        if enquiry.enquiry_status != "Quotation Accepted":
            frappe.throw(
                _("Travel Enquiry must be Quotation Accepted before booking.")
            )

        if enquiry.get("acceptance_quotation"):

            if (
                not enquiry.get("quotation_confirmed_by")
                or not enquiry.get("quotation_confirmed_on")
                or enquiry.quotation != enquiry.acceptance_quotation
            ):
                frappe.throw(
                    _("Staff quotation confirmation is required.")
                )


    def validate_quotation(self):
        if not self.quotation:
            frappe.throw(_("Quotation is required."))

        enquiry = frappe.get_doc("Travel Enquiry", self.travel_enquiry)

        if enquiry.quotation != self.quotation:
            frappe.throw(
                _("Quotation must match the Travel Enquiry quotation.")
            )

        quotation = frappe.get_doc("Quotation", self.quotation)

        if quotation.docstatus != 1:
            frappe.throw(_("Quotation must be submitted."))

        if quotation.status in ("Lost", "Cancelled", "Expired"):
            frappe.throw(
                _("Cannot create booking from a Lost, Cancelled or Expired Quotation.")
            )

        if quotation.quotation_to != "Customer" or quotation.party_name != self.customer:
            frappe.throw(
                _("Quotation Customer must match Booking Customer.")
            )

    def prevent_duplicate_booking(self):
        existing = frappe.db.exists(
            "Travel Booking",
            {
                "travel_enquiry": self.travel_enquiry,
                "booking_status": ["!=", "Cancelled"],
                "name": ["!=", self.name or ""],
            },
        )

        if existing:
            frappe.throw(
                _("An active booking already exists for this enquiry: {0}").format(
                    existing
                )
            )

    def validate_booking_workflow(self):
        from frappe.utils import flt

        allowed = {
            "Pending": {"Awaiting Payment", "Confirmed", "Cancelled"},
            "Awaiting Payment": {"Confirmed", "Cancelled"},
            "Confirmed": {"In Progress", "Cancelled"},
            "In Progress": {"Completed", "Cancelled"},
            "Completed": set(),
            "Cancelled": set(),
        }

        current = self.booking_status or "Pending"

        if current not in allowed:
            frappe.throw(_("Invalid Booking Status: {0}").format(current))

        if self.is_new():
            if current != "Pending":
                frappe.throw(_("New bookings must start as Pending."))
            return

        previous = frappe.db.get_value(
            "Travel Booking",
            self.name,
            "booking_status",
        )

        if not previous:
            return

        if current == previous:
            return

        if current not in allowed.get(previous, set()):
            frappe.throw(
                _("Booking status cannot change from {0} to {1}.").format(
                    previous, current
                )
            )

        if current == "Confirmed":
            invoices = frappe.get_all(
                "Sales Invoice",
                filters={
                    "custom_travel_booking": self.name,
                    "docstatus": 1,
                },
                fields=["grand_total", "outstanding_amount"],
            )

            received = sum(
                flt(row.grand_total) - flt(row.outstanding_amount)
                for row in invoices
            )

            if received <= 0:
                frappe.throw(
                    _("Payment must be received before confirming booking.")
                )

        if current == "Cancelled":
            submitted_invoice = frappe.db.exists(
                "Sales Invoice",
                {
                    "custom_travel_booking": self.name,
                    "docstatus": 1,
                },
            )

            if submitted_invoice:
                frappe.throw(
                    _(
                        "Cannot cancel booking while a submitted "
                        "Sales Invoice is linked. Resolve the accounting "
                        "documents first."
                    )
                )
