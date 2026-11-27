import frappe

from frappe.utils import cint, getdate, get_time, now_datetime
from al_wafd.api.client_portal import get_logged_in_customer
from al_wafd.api.travel_milestones import require_staff


ITINERARY_FIELDS = (
    "day_number",
    "service_date",
    "start_time",
    "end_time",
    "activity_type",
    "activity_title",
    "location",
    "service_provider",
    "description",
)


ACTIVITY_TYPES = (
    "Flight",
    "Hotel Check-in",
    "Hotel Check-out",
    "Transport",
    "Ziyarat",
    "Activity",
    "Free Time",
    "Other",
)


def get_itinerary_rows(doc):

    if not doc:
        return []

    return [
        tuple(
            str(row.get(field) or "")
            for field in ITINERARY_FIELDS
        )
        for row in doc.get("custom_itinerary_items") or []
    ]


def validate_itinerary(doc, method=None):

    old = doc.get_doc_before_save()

    status = doc.custom_itinerary_status or "Draft"

    old_status = (
        old.custom_itinerary_status or "Draft"
        if old else "Draft"
    )

    rows = doc.get("custom_itinerary_items") or []

    rows_changed = (
        get_itinerary_rows(doc) != get_itinerary_rows(old)
    )

    status_changed = status != old_status

    if status not in ("Draft", "Published"):
        frappe.throw("Invalid itinerary status.")

    if rows_changed or status_changed:
        require_staff()

    if doc.booking_status == "Cancelled":

        if status == "Published" and (
            rows_changed or status_changed
        ):
            frappe.throw(
                "Cannot publish itinerary for a cancelled booking."
            )

    if old_status == "Published" and status == "Published":

        if rows_changed:
            frappe.throw(
                "Change itinerary status to Draft and save "
                "before editing a published itinerary."
            )

    if rows_changed or status_changed or status == "Published":

        for row in rows:

            prefix = f"Itinerary row {row.idx}: "

            if cint(row.day_number) < 1:
                frappe.throw(
                    prefix + "Day number must be at least 1."
                )

            if not row.service_date:
                frappe.throw(
                    prefix + "Service date is required."
                )

            if not (row.activity_title or "").strip():
                frappe.throw(
                    prefix + "Activity title is required."
                )

            if row.activity_type not in ACTIVITY_TYPES:
                frappe.throw(
                    prefix + "Invalid activity type."
                )

            service_date = getdate(row.service_date)

            if doc.departure_date:

                departure = getdate(doc.departure_date)

                if service_date < departure:
                    frappe.throw(
                        prefix + "Service date cannot be before departure."
                    )

                expected_day = (
                    service_date - departure
                ).days + 1

                if cint(row.day_number) != expected_day:
                    frappe.throw(
                        prefix +
                        f"Day number must be {expected_day} "
                        "according to the departure date."
                    )

            if doc.return_date:

                if service_date > getdate(doc.return_date):
                    frappe.throw(
                        prefix + "Service date cannot be after return date."
                    )

            if row.start_time and row.end_time:

                if get_time(row.end_time) < get_time(row.start_time):
                    frappe.throw(
                        prefix +
                        "End time cannot be before start time."
                    )

    if status == "Published":

        if not rows:
            frappe.throw(
                "Add itinerary activities before publishing."
            )

        if not doc.departure_date or not doc.return_date:
            frappe.throw(
                "Departure and return dates are required."
            )

        if status_changed:

            doc.custom_itinerary_published_on = now_datetime()
            doc.custom_itinerary_published_by = frappe.session.user

        elif old:

            doc.custom_itinerary_published_on = (
                old.custom_itinerary_published_on
            )

            doc.custom_itinerary_published_by = (
                old.custom_itinerary_published_by
            )

    else:

        doc.custom_itinerary_published_on = None
        doc.custom_itinerary_published_by = None

    doc.custom_itinerary_status = status


@frappe.whitelist(methods=["GET"])
def my_itineraries():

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
            "custom_itinerary_status": "Published",
            "booking_status": ["!=", "Cancelled"],
        },
        fields=[
            "name",
            "destination_country",
            "departure_date",
            "return_date",
            "booking_status",
            "custom_itinerary_published_on",
            "custom_itinerary_published_by",
        ],
        order_by="departure_date asc",
        limit_page_length=100,
    )

    itineraries = []

    for booking in bookings:

        if not (
            booking.custom_itinerary_published_on
            and booking.custom_itinerary_published_by
        ):
            continue

        items = frappe.get_all(
            "Travel Itinerary Item",
            filters={
                "parent": booking.name,
                "parenttype": "Travel Booking",
                "parentfield": "custom_itinerary_items",
            },
            fields=list(ITINERARY_FIELDS) + ["idx"],
            order_by="day_number asc, start_time asc, idx asc",
            limit_page_length=0,
        )

        days = {}

        for item in items:

            day = cint(item.day_number)

            if day not in days:

                days[day] = {
                    "day_number": day,
                    "service_date": item.service_date,
                    "activities": [],
                }

            days[day]["activities"].append({
                "start_time": (
                    str(item.start_time)
                    if item.start_time is not None else None
                ),
                "end_time": (
                    str(item.end_time)
                    if item.end_time is not None else None
                ),
                "activity_type": item.activity_type,
                "activity_title": item.activity_title,
                "location": item.location,
                "service_provider": item.service_provider,
                "description": item.description,
            })

        itineraries.append({
            "booking": booking.name,
            "destination": booking.destination_country,
            "departure_date": booking.departure_date,
            "return_date": booking.return_date,
            "booking_status": booking.booking_status,
            "published_on": booking.custom_itinerary_published_on,
            "days": list(days.values()),
        })

    return itineraries
