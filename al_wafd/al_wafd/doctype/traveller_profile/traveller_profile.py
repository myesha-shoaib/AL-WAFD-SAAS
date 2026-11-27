# Copyright (c) 2026, Al Wafd and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document
from frappe import _
from frappe.utils import getdate, today


class TravellerProfile(Document):

    def validate(self):
        self.validate_traveller_dates()

        previous = self.get_doc_before_save()

        if not previous:
            return

        protected_fields = (
            "passport_number",
            "passport_issue_date",
            "passport_issuing_country",
            "passport_expiry_date",
            "passport_copy",
            "customer",
        )

        changed = [
            field for field in protected_fields
            if self.get(field) != previous.get(field)
        ]

        if not changed:
            return

        verified_passport = frappe.db.exists(
            "Traveller Document",
            {
                "traveller_profile": self.name,
                "document_type": "Passport",
                "verification_status": "Verified"
            }
        )

        if verified_passport:
            frappe.throw(
                "Verified passport information cannot be "
                "edited directly. Upload a replacement passport "
                "and complete staff verification."
            )

    def validate_traveller_dates(self):
        current_date = getdate(today())

        if self.date_of_birth:
            if getdate(self.date_of_birth) > current_date:
                frappe.throw(
                    _("Date of birth cannot be in the future.")
                )

        if self.passport_issue_date:
            if getdate(self.passport_issue_date) > current_date:
                frappe.throw(
                    _("Passport issue date cannot be in the future.")
                )

        if self.passport_issue_date and self.passport_expiry_date:
            if getdate(self.passport_expiry_date) <= getdate(
                self.passport_issue_date
            ):
                frappe.throw(
                    _("Passport expiry date must be after the issue date.")
                )
