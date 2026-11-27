import frappe
from al_wafd.api.alert_response import resolve_alert
from frappe import _
from frappe.model.document import Document
from frappe.utils import getdate


class TravellerDocument(Document):

    def validate(self):

        if self.traveller_profile:
            frappe.db.sql(
                "SELECT name FROM `tabTraveller Profile` "
                "WHERE name = %s FOR UPDATE",
                (self.traveller_profile,)
            )

        self.validate_verification_permission()
        self.validate_passport_history()
        self.validate_traveller()
        self.validate_dates()
        self.validate_document()
        self.prevent_duplicate_document()

    def on_update(self):
        self.sync_verified_passport()

    def sync_verified_passport(self):
        if self.document_type != "Passport":
            return

        if self.verification_status != "Verified":
            return

        if not self.can_manage_verification():
            return

        if not self.document_number or not self.expiry_date:
            return

        traveller = frappe.get_doc(
            "Traveller Profile",
            self.traveller_profile,
        )

        if traveller.customer != self.customer:
            return

        if traveller.passport_expiry_date:

            current_expiry = getdate(
                traveller.passport_expiry_date
            )

            new_expiry = getdate(self.expiry_date)

            if new_expiry < current_expiry:
                return

            if (
                new_expiry == current_expiry
                and traveller.passport_number
                and traveller.passport_number
                != self.document_number
            ):
                return

        traveller.db_set({
            "passport_number": self.document_number,
            "passport_issue_date": self.issue_date,
            "passport_expiry_date": self.expiry_date,
            "passport_issuing_country": (
                self.issuing_country
                or traveller.passport_issuing_country
            ),
            "passport_copy": self.document_file,
        })

        alerts = frappe.get_all(
            "Smart Alert",
            filters={
                "customer": self.customer,
                "traveller_profile": self.traveller_profile,
                "alert_type": "Passport Expiry",
                "status": ["in", ["Pending", "Sent"]],
                "due_date": ["<", self.expiry_date],
            },
            pluck="name",
        )

        for alert_name in alerts:
            resolve_alert(
                alert_name,
                "Renewed passport verified."
            )

    def validate_passport_history(self):

        previous = self.get_doc_before_save()

        if not previous:
            return

        if (
            previous.document_type != "Passport"
            or previous.verification_status
            not in ("Verified", "Expired", "Rejected")
        ):
            return

        protected = (
            "customer",
            "traveller_profile",
            "document_type",
            "document_number",
            "issue_date",
            "expiry_date",
            "issuing_country",
            "document_file",
        )

        if any(
            self.get(field) != previous.get(field)
            for field in protected
        ):
            frappe.throw(
                _("Create a replacement passport document "
                  "instead of modifying passport history.")
            )

        if (
            previous.verification_status in ("Rejected", "Expired")
            and self.verification_status in (
                "Pending", "Under Review", "Verified"
            )
        ):
            frappe.throw(
                _("Create a new replacement passport document.")
            )

    def validate_verification_permission(self):
        if self.is_new():
            if self.verification_status in ("Verified", "Rejected", "Expired"):
                if not self.can_manage_verification():
                    frappe.throw(
                        _("You are not permitted to verify or reject documents."),
                        frappe.PermissionError,
                    )
            return

        previous = self.get_doc_before_save()

        if previous:
            previous_status = previous.verification_status
        else:
            previous_status = frappe.db.get_value(
                "Traveller Document",
                self.name,
                "verification_status",
            )

        if previous_status is None:
            frappe.throw(
                _("Unable to determine previous document verification status."),
                frappe.PermissionError,
            )

        if previous_status == "Verified" and not self.can_manage_verification():

            protected_fields = (
                "customer",
                "traveller_profile",
                "document_type",
                "document_number",
                "issue_date",
                "expiry_date",
                "issuing_country",
                "document_file",
            )

            if not previous:
                previous = frappe.get_doc(
                    "Traveller Document", self.name
                )

            for field in protected_fields:
                if self.get(field) != previous.get(field):
                    frappe.throw(
                        _("Only authorized managers can modify verified document details."),
                        frappe.PermissionError,
                    )

        if previous_status != self.verification_status:
            if not self.can_manage_verification():
                frappe.throw(
                    _("Only Travel Managers or System Managers can change document verification status."),
                    frappe.PermissionError,
                )

    def can_manage_verification(self):
        if frappe.session.user == "Administrator":
            return True

        roles = frappe.get_roles(frappe.session.user)

        return (
            "System Manager" in roles
            or "Travel Manager" in roles
        )

    def validate_traveller(self):
        if not self.traveller_profile:
            frappe.throw(_("Traveller Profile is required."))

        traveller = frappe.get_doc("Traveller Profile", self.traveller_profile)

        if self.customer != traveller.customer:
            frappe.throw(_("Document Customer must match Traveller Profile Customer."))

        if self.document_type == "Passport":
            if traveller.passport_number and self.document_number:
                if traveller.passport_number != self.document_number:
                    if (
                        not self.expiry_date
                        or (
                            traveller.passport_expiry_date
                            and getdate(self.expiry_date)
                            <= getdate(traveller.passport_expiry_date)
                        )
                    ):
                        frappe.throw(_("Passport Number must match Traveller Profile unless this is a renewal."))

    def validate_dates(self):
        if self.issue_date and self.expiry_date:
            if getdate(self.expiry_date) < getdate(self.issue_date):
                frappe.throw(_("Document Expiry Date cannot be earlier than Issue Date."))

    def validate_document(self):
        if self.document_type == "Passport":

            if not self.document_number:
                frappe.throw(_("Passport Number is required."))

            if not self.issue_date or not self.expiry_date:
                frappe.throw(_("Passport Issue and Expiry Dates are required."))

            if getdate(self.expiry_date) <= getdate(self.issue_date):
                frappe.throw(_("Passport Expiry Date must be after Issue Date."))

        if self.verification_status == "Verified":

            if self.document_type == "Passport":

                if not self.is_new():

                    private_file = frappe.db.exists(
                        "File",
                        {
                            "file_url": self.document_file,
                            "attached_to_doctype": "Traveller Document",
                            "attached_to_name": self.name,
                            "is_private": 1
                        }
                    )

                    if not private_file:
                        frappe.throw(
                            _("Attach a private passport file "
                              "before verification.")
                        )

                else:
                    frappe.throw(
                        _("Save the passport as Pending "
                          "before verification.")
                    )

                if not self.document_number:
                    frappe.throw(_("Passport Number is required."))

                if not self.issue_date or not self.expiry_date:
                    frappe.throw(_("Passport Issue and Expiry Dates are required."))

                if getdate(self.expiry_date) <= getdate(self.issue_date):
                    frappe.throw(_("Passport Expiry Date must be after Issue Date."))

            if not self.document_file:
                frappe.throw(_("Document File is required before verification."))

        if self.expiry_date and getdate(self.expiry_date) < getdate():
            if self.verification_status == "Verified":
                frappe.throw(_("Expired documents cannot be marked Verified."))

    def prevent_duplicate_document(self):
        if not self.traveller_profile or not self.document_number:
            return

        if self.document_type == "Passport":

            existing_passports = frappe.get_all(
                "Traveller Document",
                filters={
                    "traveller_profile": self.traveller_profile,
                    "customer": self.customer,
                    "document_type": "Passport",
                    "name": ["!=", self.name or ""],
                },
                fields=[
                    "name",
                    "document_number",
                    "verification_status",
                    "expiry_date"
                ],
                limit_page_length=0
            )

            if self.verification_status in ("Rejected", "Expired"):
                return

            for row in existing_passports:

                if row.verification_status in (
                    "Rejected", "Expired"
                ):
                    continue

                if row.verification_status in (
                    "Pending", "Under Review"
                ):
                    frappe.throw(
                        _("A passport is already awaiting verification.")
                    )

                if row.verification_status == "Verified":

                    if not row.expiry_date:
                        frappe.throw(
                            _("Review the existing verified passport first.")
                        )

                    if getdate(row.expiry_date) < getdate():
                        continue

                    if getdate(self.expiry_date) <= getdate(row.expiry_date):
                        frappe.throw(
                            _("Renewed passport must have a later expiry date.")
                        )

            return

        existing = frappe.db.exists(
            "Traveller Document",
            {
                "traveller_profile": self.traveller_profile,
                "document_type": self.document_type,
                "document_number": self.document_number,
                "name": ["!=", self.name or ""],
            },
        )

        if existing:
            frappe.throw(
                _("This document already exists for the traveller: {0}").format(existing)
            )
