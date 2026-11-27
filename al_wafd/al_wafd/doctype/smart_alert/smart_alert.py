# Copyright (c) 2026, Al Wafd and contributors

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import getdate


class SmartAlert(Document):

    def validate(self):
        self.validate_dates()
        self.validate_customer_links()
        self.validate_status()
        self.prevent_duplicate_alert()

    def validate_dates(self):
        if self.alert_date and self.due_date:
            if (self.alert_type not in ("Passport Expiry", "Payment Due", "Visa Application Pending", "Missing Document", "Quote Gone Quiet") and getdate(self.alert_date) > getdate(self.due_date)):
                frappe.throw(_("Alert Date cannot be after Due Date."))

    def validate_customer_links(self):
        if self.traveller_profile:
            traveller_customer = frappe.db.get_value(
                "Traveller Profile", self.traveller_profile, "customer"
            )
            if traveller_customer != self.customer:
                frappe.throw(_("Traveller Profile Customer does not match Alert Customer."))

        if self.travel_booking:
            booking_customer = frappe.db.get_value(
                "Travel Booking", self.travel_booking, "customer"
            )
            if booking_customer != self.customer:
                frappe.throw(_("Travel Booking Customer does not match Alert Customer."))

    def validate_status(self):
        if self.status == "Sent" and not self.sent_on:
            frappe.throw(_("Sent On is required when status is Sent."))

    def prevent_duplicate_alert(self):
        if not self.alert_type or not self.due_date:
            return

        filters = {
            "alert_type": self.alert_type,
            "due_date": self.due_date,
            "alert_date": self.alert_date,
            "status": ["in", ["Pending", "Sent"]],
            "name": ["!=", self.name or ""],
        }

        if not any([
            self.customer,
            self.traveller_profile,
            self.travel_booking,
        ]):
            return

        filters["customer"] = self.customer or ""
        filters["traveller_profile"] = self.traveller_profile or ""
        filters["travel_booking"] = self.travel_booking or ""

        existing = frappe.db.exists(
            "Smart Alert",
            {
                "alert_key": self.alert_key,
                "name": ["!=", self.name or ""],
            },
        ) if self.alert_key else frappe.db.exists("Smart Alert", filters)

        if existing:
            frappe.throw(
                _("An active alert already exists: {0}").format(existing)
            )
