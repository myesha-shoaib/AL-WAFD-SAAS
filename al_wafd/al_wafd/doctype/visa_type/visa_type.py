import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import cint


class VisaType(Document):

    def validate(self):
        staff_days = cint(self.staff_alert_days)
        client_days = cint(self.client_alert_days)

        if staff_days < 0 or client_days < 0:
            frappe.throw(
                _("Reminder days cannot be negative.")
            )

        if staff_days < client_days:
            frappe.throw(
                _("Staff reminder must start before or at the client reminder.")
            )
