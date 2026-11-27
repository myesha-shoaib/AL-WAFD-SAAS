# Copyright (c) 2026, Al Wafd and contributors
# For license information, please see license.txt

# import frappe
import frappe
from frappe.model.document import Document



class TravelEnquiry(Document):

    def validate(self):

        previous = self.get_doc_before_save()

        if previous:

            if self.enquiry_source != previous.enquiry_source:
                frappe.throw(
                    "Enquiry source cannot be changed after creation."
                )

            if (
                previous.enquiry_status in (
                    "Pending Staff Confirmation",
                    "Quotation Accepted",
                    "Confirmed",
                )
                or previous.acceptance_quotation
            ):
                if (
                    self.quotation != previous.quotation
                    or self.customer != previous.customer
                ):
                    frappe.throw(
                        "Cannot change the quotation or customer "
                        "after quotation acceptance."
                    )

        protected_fields = (
            "acceptance_quotation",
            "quotation_confirmed_by",
            "quotation_confirmed_on",
            "client_quotation_response",
            "client_quotation_remarks",
            "client_quotation_response_date",
        )

        for field in protected_fields:

            old_value = previous.get(field) if previous else None
            new_value = self.get(field)

            if (old_value or "") != (new_value or ""):
                frappe.throw(
                    "Quotation response and confirmation fields "
                    "are controlled by the server."
                )

        if self.enquiry_status == "Pending Staff Confirmation":

            if (
                not previous
                or previous.enquiry_status != "Pending Staff Confirmation"
            ):
                frappe.throw(
                    "Pending confirmation must originate "
                    "from a client acceptance."
                )

        if (
            previous
            and previous.enquiry_status == "Pending Staff Confirmation"
        ):

            if self.enquiry_status not in (
                "Pending Staff Confirmation",
                "Cancelled"
            ):
                frappe.throw(
                    "Use Confirm Client Acceptance to approve "
                    "this quotation."
                )

            if (
                self.quotation != previous.quotation
                or self.customer != previous.customer
            ):
                frappe.throw(
                    "Cannot change quotation or customer "
                    "while acceptance is awaiting confirmation."
                )

        if (
            self.acceptance_quotation
            and self.enquiry_status == "Quotation Accepted"
        ):

            if (
                not self.quotation_confirmed_by
                or not self.quotation_confirmed_on
                or self.quotation != self.acceptance_quotation
            ):
                frappe.throw("Staff confirmation is required.")

        if (
            self.enquiry_status == "Quotation Accepted"
            and (
                not previous
                or previous.enquiry_status != "Quotation Accepted"
            )
            and self.enquiry_source == "Client Portal"
        ):
            frappe.throw(
                "Client portal quotations must be confirmed "
                "through the approval process."
            )
