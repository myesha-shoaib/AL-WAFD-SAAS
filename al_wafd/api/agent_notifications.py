
import frappe


def get_passport_alert_agents(alert):

    if alert.alert_type != "Passport Expiry":
        return []

    if not alert.customer or not alert.traveller_profile:
        return []

    bookings = frappe.get_all(
        "Travel Booking",
        filters={
            "customer": alert.customer,
            "booking_status": [
                "in",
                ["Awaiting Payment", "Confirmed", "In Progress"],
            ],
            "travel_agent": ["is", "set"],
        },
        fields=["name", "traveller_profile", "travel_agent", "travel_enquiry"],
    )

    additional_booking_names = set(
        frappe.get_all(
            "Travel Participant",
            filters={
                "parenttype": "Travel Booking",
                "parentfield": "additional_travellers",
                "traveller_profile": alert.traveller_profile,
            },
            pluck="parent",
        )
    )

    owner = frappe.db.get_value(
        "Traveller Profile",
        alert.traveller_profile,
        "customer"
    )

    if owner != alert.customer:
        return []

    bookings = [
        booking for booking in bookings
        if (
            booking.traveller_profile == alert.traveller_profile
            or booking.name in additional_booking_names
        )
    ]

    agents = set()

    for booking in bookings:

        if not booking.travel_enquiry:
            continue

        enquiry = frappe.db.get_value(
            "Travel Enquiry",
            booking.travel_enquiry,
            ["customer", "travel_agent"],
            as_dict=True,
        )

        if (
            enquiry
            and enquiry.customer == alert.customer
            and enquiry.travel_agent == booking.travel_agent
        ):
            agents.add(booking.travel_agent)

    if not agents:
        return []

    return frappe.get_all(
        "Travel Agent",
        filters={
            "name": ["in", list(agents)],
            "status": "Active",
        },
        fields=[
            "name",
            "agent_name",
            "email",
            "whatsapp_number",
            "whatsapp_opt_in",
        ],
    )
