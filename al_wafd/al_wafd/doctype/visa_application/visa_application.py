import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import getdate, today


class VisaApplication(Document):

    def validate(self):
        self.validate_booking()
        self.validate_dates()
        self.validate_status()
        self.validate_alert_settings()
        self.prevent_duplicate_application()

    def validate_booking(self):
        if not self.travel_booking:
            frappe.throw(_("Travel Booking is required."))

        booking = frappe.get_doc("Travel Booking", self.travel_booking)

        if booking.booking_status == "Cancelled":
            frappe.throw(_("Cannot create a Visa Application for a cancelled booking."))

        if self.customer != booking.customer:
            frappe.throw(_("Visa Customer must match Travel Booking Customer."))

        if not self.traveller_profile:
            frappe.throw(_("Traveller Profile is required."))

        from al_wafd.api.family import get_participant_names

        traveller_customer = frappe.db.get_value(
            "Traveller Profile",
            self.traveller_profile,
            "customer"
        )

        if not traveller_customer or traveller_customer != booking.customer:
            frappe.throw(
                _("Traveller does not belong to the booking customer."),
                frappe.PermissionError
            )

        participants = get_participant_names(booking)

        if self.traveller_profile not in participants:
            frappe.throw(
                _("Traveller must be assigned to the Travel Booking.")
            )

        if self.visa_country != booking.destination_country:
            frappe.throw(_("Visa Country must match Booking Destination Country."))

    def validate_dates(self):
        if self.application_date and getdate(self.application_date) > getdate(today()):
            frappe.throw(_("Application Date cannot be in the future."))

        if self.submission_date and self.application_date:
            if getdate(self.submission_date) < getdate(self.application_date):
                frappe.throw(_("Submission Date cannot be earlier than Application Date."))

        if self.expected_decision_date and self.submission_date:
            if getdate(self.expected_decision_date) < getdate(self.submission_date):
                frappe.throw(_("Expected Decision Date cannot be earlier than Submission Date."))

        if self.visa_expiry_date and self.submission_date:
            if getdate(self.visa_expiry_date) < getdate(self.submission_date):
                frappe.throw(_("Visa Expiry Date cannot be earlier than Submission Date."))

    def validate_status(self):
        if self.visa_status == "Approved" and not self.visa_expiry_date:
            frappe.throw(_("Visa Expiry Date is required for Approved visas."))

        if self.visa_status in ("Submitted", "Under Process", "Approved", "Rejected"):
            if not self.submission_date:
                frappe.throw(_("Submission Date is required for this Visa Status."))

    def prevent_duplicate_application(self):
        if not self.travel_booking or not self.traveller_profile:
            return

        existing = frappe.db.exists(
            "Visa Application",
            {
                "travel_booking": self.travel_booking,
                "traveller_profile": self.traveller_profile,
                "visa_country": self.visa_country,
                "visa_status": ["not in", ["Rejected", "Cancelled"]],
                "name": ["!=", self.name or ""],
            },
        )

        if existing:
            frappe.throw(
                _("An active Visa Application already exists: {0}").format(existing)
            )


    def validate_alert_settings(self):
        from frappe.utils import cint

        staff_days = cint(self.staff_alert_days)
        client_days = cint(self.client_alert_days)

        if staff_days < 0 or client_days < 0:
            frappe.throw(
                _("Visa reminder days cannot be negative.")
            )

        if staff_days < client_days:
            frappe.throw(
                _("Staff reminder must start before or at the client reminder.")
            )
