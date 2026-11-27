
import frappe
from frappe import _
from frappe.model.document import Document
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


class AlWafdSettings(Document):

    def validate(self):

        if self.company:

            company = frappe.get_doc("Company", self.company)

            self.country = self.country or company.country
            self.currency = self.currency or company.default_currency

            if self.country != company.country:
                frappe.throw(_("Country must match Company."))

            if self.currency != company.default_currency:
                frappe.throw(_("Currency must match Company."))

        if self.timezone:
            try:
                ZoneInfo(self.timezone)
            except (ZoneInfoNotFoundError, ValueError):
                frappe.throw(_("Invalid timezone."))

        if self.configuration_status == "Confirmed":

            for fieldname in (
                "company", "country", "currency", "timezone"
            ):
                if not self.get(fieldname):
                    frappe.throw(_("Complete business configuration first."))
