import frappe
from frappe.model.document import Document


class AgentEnquiryDraft(Document):

    def validate(self):

        previous = self.get_doc_before_save()

        if previous:

            if (
                previous.travel_agent != self.travel_agent
                or previous.customer != self.customer
            ):
                frappe.throw(
                    "Draft ownership cannot be changed."
                )

            if previous.status == "Submitted":
                frappe.throw(
                    "Submitted drafts cannot be modified."
                )

        if self.status not in ("Draft", "Submitted"):
            frappe.throw("Invalid draft status.")

        if self.status == "Draft":

            if (
                self.travel_enquiry
                or self.submitted_on
                or self.submitted_by
            ):
                frappe.throw(
                    "Unsubmitted drafts cannot contain submission details."
                )

        if self.status == "Submitted":

            if not previous or previous.status != "Draft":
                frappe.throw("Invalid submission transition.")

            if not all([
                self.travel_enquiry,
                self.submitted_on,
                self.submitted_by,
            ]):
                frappe.throw("Submission details are required.")

            enquiry = frappe.db.get_value(
                "Travel Enquiry",
                self.travel_enquiry,
                [
                    "customer",
                    "travel_agent",
                    "enquiry_source",
                ],
                as_dict=True,
            )

            if (
                not enquiry
                or enquiry.customer != self.customer
                or enquiry.travel_agent != self.travel_agent
                or enquiry.enquiry_source != "Agent Portal"
            ):
                frappe.throw(
                    "Invalid linked Travel Enquiry."
                )

    def on_trash(self):

        if self.status == "Submitted":
            frappe.throw(
                "Submitted drafts cannot be deleted."
            )
