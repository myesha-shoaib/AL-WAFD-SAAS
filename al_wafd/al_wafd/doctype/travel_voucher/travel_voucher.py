import frappe
from frappe.model.document import Document


class TravelVoucher(Document):
    def validate(self):
        if not self.travel_booking:
            frappe.throw("Travel Booking is required.")

        booking = frappe.get_doc("Travel Booking", self.travel_booking)

        if booking.booking_status == "Cancelled":
            frappe.throw("Cannot create voucher for cancelled booking.")

        self.customer = booking.customer

        if self.status == "Issued":
            if not self.voucher_file:
                frappe.throw("Voucher file is required before issuing.")

            file = frappe.db.get_value(
                "File",
                {
                    "file_url": self.voucher_file,
                    "is_private": 1,
                    "attached_to_doctype": "Travel Voucher",
                    "attached_to_name": self.name,
                },
                ["name", "is_private"],
                as_dict=True,
            )

            if not file or not file.is_private:
                frappe.throw("Issued vouchers must use a private file attached to this voucher.")
