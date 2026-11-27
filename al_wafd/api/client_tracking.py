import frappe
from al_wafd.api.client_portal import get_logged_in_customer


@frappe.whitelist(methods=["GET"])
def my_tracking():
    customer = get_logged_in_customer()

    if not customer:
        frappe.throw("Customer account not found.", frappe.PermissionError)

    bookings = frappe.get_all(
        "Travel Booking",
        filters={"customer": customer},
        fields=[
            "name",
            "booking_date",
            "destination_country",
            "departure_date",
            "return_date",
            "number_of_travellers",
            "booking_status",
            "currency",
            "package_amount",
            "paid_amount",
            "outstanding_amount",
            "payment_status",
        ],
        order_by="creation desc",
        limit_page_length=100,
    )

    visas = frappe.get_all(
        "Visa Application",
        filters={"customer": customer},
        fields=[
            "name",
            "travel_booking",
            "visa_country",
            "visa_type",
            "application_date",
            "submission_date",
            "expected_decision_date",
            "visa_status",
        ],
        order_by="creation desc",
        limit_page_length=100,
    )

    return {
        "bookings": bookings,
        "visas": visas,
    }
