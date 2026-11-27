
import hashlib

import frappe
from frappe.model.document import Document
from frappe.utils import today, getdate


class AgentCustomerAssignment(Document):

    def validate(self):

        roles = set(frappe.get_roles())

        if (
            frappe.session.user != "Administrator"
            and not roles.intersection(
                {"System Manager", "Travel Manager"}
            )
        ):
            frappe.throw(
                "You are not authorized to manage agent assignments.",
                frappe.PermissionError
            )

        previous = self.get_doc_before_save()

        if previous:

            if (
                previous.travel_agent != self.travel_agent
                or previous.customer != self.customer
            ):
                frappe.throw(
                    "Agent and customer cannot be changed. "
                    "Deactivate this assignment and create another."
                )

        if not frappe.db.exists("Customer", self.customer):
            frappe.throw("Customer does not exist.")

        agent_status = frappe.db.get_value(
            "Travel Agent",
            self.travel_agent,
            "status"
        )

        if not agent_status:
            frappe.throw("Travel Agent does not exist.")

        if self.status not in ("Active", "Inactive"):
            frappe.throw("Invalid assignment status.")

        if self.status == "Active" and agent_status != "Active":
            frappe.throw("Only active agents can receive customers.")

        if not self.assignment_date:
            self.assignment_date = today()

        if getdate(self.assignment_date) > getdate(today()):
            frappe.throw("Assignment date cannot be in the future.")

        self.assignment_key = hashlib.sha256(
            frappe.as_json([
                self.travel_agent,
                self.customer
            ]).encode()
        ).hexdigest()

        duplicate = frappe.db.exists(
            "Agent Customer Assignment",
            {
                "assignment_key": self.assignment_key,
                "name": ["!=", self.name or ""]
            }
        )

        if duplicate:
            frappe.throw(
                "This customer assignment already exists. "
                "Update the existing assignment."
            )

        if not previous:
            self.assigned_by = frappe.session.user
        else:
            self.assigned_by = previous.assigned_by
            self.assignment_date = previous.assignment_date
