# Copyright (c) 2026, Al Wafd and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class TravellerProfile(Document):

    def validate(self):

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
