
import re

import frappe
from frappe.model.document import Document
from frappe.utils import now_datetime


APPROVER_ROLES = {
    "System Manager",
    "Travel Manager",
}

STAFF_ROLES = APPROVER_ROLES | {"Travel Staff"}


class AlWafdAIKnowledge(Document):

    def validate(self):

        roles = set(frappe.get_roles())

        if not roles.intersection(STAFF_ROLES):
            frappe.throw(
                "Staff access required.",
                frappe.PermissionError
            )

        can_approve = bool(
            roles.intersection(APPROVER_ROLES)
        )

        previous = self.get_doc_before_save()

        self.question = (self.question or "").strip()
        self.answer = (self.answer or "").strip()
        self.keywords = (self.keywords or "").strip()

        if not self.question or not self.answer:
            frappe.throw("Question and answer are required.")

        if len(self.question) > 140:
            frappe.throw("Question is too long.")

        if len(self.answer) > 2000:
            frappe.throw("Answer cannot exceed 2000 characters.")

        if len(self.keywords) > 500:
            frappe.throw("Keywords cannot exceed 500 characters.")

        if self.status not in (
            "Draft", "Approved", "Disabled"
        ):
            frappe.throw("Invalid knowledge status.")

        content = " ".join([
            self.question,
            self.answer,
            self.keywords
        ])

        if (
            re.search(r"\b\d{5,}\b", content)
            or re.search(
                r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}",
                content
            )
            or re.search(r"https?://|www\.", content, re.I)
        ):
            frappe.throw(
                "Knowledge must contain public guidance only. "
                "Remove sensitive numbers, email addresses and URLs."
            )

        if not can_approve:

            if previous and previous.status != "Draft":
                frappe.throw(
                    "Only managers can modify approved or disabled knowledge.",
                    frappe.PermissionError
                )

            if self.status != "Draft":
                frappe.throw(
                    "Only managers can approve or disable knowledge.",
                    frappe.PermissionError
                )

        content_changed = bool(
            previous and any(
                (self.get(field) or "") !=
                (previous.get(field) or "")
                for field in (
                    "question", "answer", "keywords"
                )
            )
        )

        # Editing published content requires fresh approval.
        if (
            previous
            and previous.status == "Approved"
            and content_changed
        ):
            self.status = "Draft"

        if self.status == "Approved":

            if (
                not previous
                or previous.status != "Approved"
            ):
                self.approved_by = frappe.session.user
                self.approved_on = now_datetime()

            else:
                self.approved_by = previous.approved_by
                self.approved_on = previous.approved_on

        else:
            self.approved_by = None
            self.approved_on = None
