import frappe
from frappe.utils import today, date_diff

from al_wafd.api.client_portal import get_logged_in_customer


def get_customer_context():

    customer = get_logged_in_customer()

    if not customer:
        frappe.throw(
            "Customer account not found.",
            frappe.PermissionError
        )

    bookings = frappe.get_all(
        "Travel Booking",
        filters={
            "customer": customer,
            "booking_status": [
                "not in", ["Cancelled", "Completed"]
            ],
        },
        fields=[
            "name",
            "destination_country",
            "departure_date",
            "return_date",
            "booking_status",
            "number_of_travellers",
            "currency",
            "custom_hotel_confirmation_status",
            "custom_voucher_readiness_status",
            "custom_itinerary_status",
        ],
        order_by="departure_date asc",
        limit_page_length=10,
    )

    booking_names = [row.name for row in bookings]

    visas = []
    invoices = []
    vouchers = []
    itineraries = []

    if booking_names:

        visas = frappe.get_all(
            "Visa Application",
            filters={
                "customer": customer,
                "travel_booking": ["in", booking_names],
                "visa_status": ["!=", "Cancelled"],
            },
            fields=[
                "travel_booking",
                "visa_country",
                "visa_type",
                "visa_status",
                "submission_date",
                "expected_decision_date",
                "visa_expiry_date",
                "custom_visa_issued",
            ],
            order_by="creation desc",
            limit_page_length=30,
        )

        invoices = frappe.get_all(
            "Sales Invoice",
            filters={
                "customer": customer,
                "docstatus": 1,
                "is_return": 0,
                "custom_travel_booking": ["in", booking_names],
            },
            fields=[
                "name",
                "custom_travel_booking",
                "currency",
                "grand_total",
                "outstanding_amount",
                "due_date",
                "status",
            ],
            limit_page_length=30,
        )

        vouchers = frappe.get_all(
            "Travel Voucher",
            filters={
                "customer": customer,
                "travel_booking": ["in", booking_names],
                "status": "Issued",
            },
            fields=[
                "travel_booking",
                "voucher_type",
                "service_date",
                "provider",
            ],
            limit_page_length=30,
        )

        for booking in bookings:

            if booking.custom_itinerary_status != "Published":
                continue

            items = frappe.get_all(
                "Travel Itinerary Item",
                filters={
                    "parent": booking.name,
                    "parenttype": "Travel Booking",
                    "parentfield": "custom_itinerary_items",
                },
                fields=[
                    "day_number",
                    "service_date",
                    "start_time",
                    "end_time",
                    "activity_type",
                    "activity_title",
                    "location",
                ],
                order_by="day_number asc, idx asc",
                limit_page_length=50,
            )

            itineraries.append({
                "booking": booking.name,
                "activities": items,
            })

    travellers = frappe.get_all(
        "Traveller Profile",
        filters={"customer": customer},
        fields=[
            "family_relationship",
            "passport_expiry_date",
        ],
        limit_page_length=30,
    )

    passport_status = []

    for index, traveller in enumerate(travellers, 1):

        expiry = traveller.passport_expiry_date

        passport_status.append({
            "traveller": f"Traveller {index}",
            "relationship": traveller.family_relationship,
            "passport_expiry_date": expiry,
            "days_remaining": (
                date_diff(expiry, today())
                if expiry else None
            ),
        })

    documents = frappe.get_all(
        "Traveller Document",
        filters={"customer": customer},
        fields=[
            "document_type",
            "verification_status",
            "expiry_date",
        ],
        limit_page_length=50,
    )

    from al_wafd.api.client_alerts import my_alerts

    alerts = []

    for alert in my_alerts()[:30]:

        alerts.append({
            "alert_type": alert.get("alert_type"),
            "priority": alert.get("priority"),
            "due_date": alert.get("due_date"),
            "status": alert.get("status"),
            "travel_booking": alert.get("travel_booking"),
        })

    return {
        "current_date": today(),
        "active_bookings": bookings,
        "visa_applications": visas,
        "invoices": invoices,
        "passport_status": passport_status,
        "documents": documents,
        "issued_vouchers": vouchers,
        "published_itineraries": itineraries,
        "active_alerts": alerts,
        "data_scope": (
            "Limited customer records. "
            "Absence of a record does not prove "
            "that it does not exist."
        ),
    }


def get_scoped_customer_context(question):
    import re

    context = get_customer_context()

    text = question.lower()

    categories = {
        "booking": (
            r"booking|trip|journey|departure|travel date|"
            r"return date|hotel|safar|kab jana"
        ),
        "visa": (
            r"visa|issued|issuance|immigration"
        ),
        "payment": (
            r"payment|balance|outstanding|deposit|"
            r"invoice|paid|amount|pay|paisa|raqam"
        ),
        "document": (
            r"passport|document|missing|certificate|"
            r"photo|expiry|expire|validity|renew"
        ),
        "itinerary": (
            r"itinerary|schedule|activity|voucher"
        ),
        "alert": (
            r"alert|urgent|warning|reminder"
        ),
    }

    matched = {
        key for key, pattern in categories.items()
        if re.search(pattern, text)
    }

    result = {
        "current_date": context["current_date"],
        "data_scope": context["data_scope"],
    }

    if not matched:
        result["scope_note"] = (
            "Question category could not be determined. "
            "Ask the customer to clarify whether the question "
            "concerns bookings, visas, payments, documents, "
            "itinerary or alerts."
        )
        return result

    # Booking references are needed to identify related records.
    result["active_bookings"] = [
        {
            "name": row.get("name"),
            "destination_country": row.get("destination_country"),
            "departure_date": row.get("departure_date"),
            "return_date": row.get("return_date"),
            "booking_status": row.get("booking_status"),
            "custom_hotel_confirmation_status":
                row.get("custom_hotel_confirmation_status"),
            "custom_voucher_readiness_status":
                row.get("custom_voucher_readiness_status"),
        }
        for row in context["active_bookings"]
    ]

    if "visa" in matched:
        result["visa_applications"] = context["visa_applications"]

    if "payment" in matched:
        result["invoices"] = context["invoices"]

    if "document" in matched:
        result["passport_status"] = context["passport_status"]
        result["documents"] = context["documents"]

        from al_wafd.api.client_documents import my_document_checklist

        checklist = my_document_checklist()

        result["document_checklist"] = [
            {
                "traveller": f"Traveller {index}",
                "requirements": [
                    {
                        "booking": row.get("booking"),
                        "document_type": row.get("document_type"),
                        "status": row.get("status"),
                    }
                    for row in requirements
                ],
            }
            for index, requirements in enumerate(
                checklist.values(), 1
            )
        ]

        # Checklist numbering is independent of passport numbering.
        result["document_checklist_note"] = (
            "Checklist traveller labels are anonymous and "
            "must not be assumed to match passport traveller labels."
        )

    if "itinerary" in matched:
        result["issued_vouchers"] = [
            {
                "travel_booking": row.get("travel_booking"),
                "voucher_type": row.get("voucher_type"),
                "service_date": row.get("service_date"),
            }
            for row in context["issued_vouchers"]
        ]

        result["published_itineraries"] = [
            {
                "booking": itinerary["booking"],
                "activities": [
                    {
                        "day_number": item.get("day_number"),
                        "service_date": item.get("service_date"),
                        "start_time": item.get("start_time"),
                        "end_time": item.get("end_time"),
                        "activity_type": item.get("activity_type"),
                    }
                    for item in itinerary["activities"]
                ],
            }
            for itinerary in context["published_itineraries"]
        ]

    if "alert" in matched:
        result["active_alerts"] = context["active_alerts"]

    return result
