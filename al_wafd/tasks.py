# Copyright (c) 2026, Al Wafd and contributors

import frappe
from al_wafd.api.alert_response import resolve_alert
from frappe.utils import add_days, getdate, today


def create_alert(alert_type, customer, due_date, message,
                 traveller_profile=None, travel_booking=None,
                 priority="Medium", alert_key=None, travel_enquiry=None):

    if not customer or not due_date:
        return

    filters = {
        "alert_type": alert_type,
        "customer": customer,
        "traveller_profile": traveller_profile or "",
        "travel_booking": travel_booking or "",
        "due_date": due_date,
        "alert_date": today(),
        "status": ["in", ["Pending", "Sent"]],
    }

    existing = frappe.db.get_value(
        "Smart Alert",
        {"alert_key": alert_key},
        ["name", "status"],
        as_dict=True,
    ) if alert_key else None

    if existing:

        if (
            alert_type == "Payment Due"
            and existing.status in ("Pending", "Sent")
        ):

            frappe.db.set_value(
                "Smart Alert",
                existing.name,
                {
                    "message": message,
                    "priority": priority,
                    "due_date": due_date,
                },
            )

            return

        if alert_type == "Missing Document":
            if existing.status in ("Pending", "Sent"):
                current_priority = frappe.db.get_value(
                    "Smart Alert",
                    existing.name,
                    "priority",
                )

                if priority == "Critical" and current_priority != "Critical":
                    frappe.db.set_value(
                        "Smart Alert",
                        existing.name,
                        {
                            "priority": "Critical",
                            "status": "Pending",
                            "sent_on": None,
                            "alert_date": today(),
                            "message": message,
                        },
                    )
                    return

        if (
            alert_type in ("Missing Document", "Payment Due", "Quote Gone Quiet")
            and existing.status == "Resolved"
        ):
            alert = frappe.get_doc("Smart Alert", existing.name)
            from frappe.utils import escape_html

            history = (
                "<b>Alert Reopened</b><br>"
                f"Previous acknowledged by: {escape_html(str(alert.acknowledged_by or '-'))}<br>"
                f"Previous acknowledged on: {escape_html(str(alert.acknowledged_on or '-'))}<br>"
                f"Previous resolved by: {escape_html(str(alert.resolved_by or '-'))}<br>"
                f"Previous resolved on: {escape_html(str(alert.resolved_on or '-'))}<br>"
                f"Previous resolution source: {escape_html(str(alert.resolution_source or '-'))}<br>"
                f"Previous remarks: {escape_html(str(alert.resolution_remarks or '-'))}"
            )

            alert.add_comment("Info", history)

            alert.status = "Pending"
            alert.sent_on = None
            alert.alert_date = today()
            alert.due_date = due_date
            alert.priority = priority
            alert.message = message

            alert.acknowledged_by = None
            alert.acknowledged_on = None
            alert.resolved_by = None
            alert.resolved_on = None
            alert.resolution_source = None
            alert.resolution_remarks = None

            alert.save(ignore_permissions=True)
        return

    alert = frappe.get_doc({
        "doctype": "Smart Alert",
        "alert_key": alert_key,
        "alert_type": alert_type,
        "customer": customer,
        "traveller_profile": traveller_profile,
        "travel_booking": travel_booking,
        "travel_enquiry": travel_enquiry,
        "alert_date": today(),
        "due_date": due_date,
        "priority": priority,
        "status": "Pending",
        "notification_channel": "Portal",
        "message": message,
    })

    alert.insert(ignore_permissions=True)


def check_passport_expiry():
    from frappe.utils import add_months

    travellers = frappe.get_all(
        "Traveller Profile",
        filters={"passport_expiry_date": ["is", "set"]},
        fields=[
            "name",
            "traveller_name",
            "customer",
            "passport_expiry_date",
        ],
    )

    current_date = getdate(today())

    for traveller in travellers:
        if not traveller.customer:
            continue

        expiry = getdate(traveller.passport_expiry_date)
        days_left = (expiry - current_date).days

        six_month_date = getdate(add_months(expiry, -6))
        three_month_date = getdate(add_months(expiry, -3))

        key = None

        # Six-month gentle reminder
        if six_month_date <= current_date < three_month_date:

            reminder_month = 6

            for months in (5, 4):
                if current_date >= getdate(add_months(expiry, -months)):
                    reminder_month = months

            key = (
                f"passport:{traveller.name}:{reminder_month}m:{expiry}"
            )

            create_alert(
                alert_type="Passport Expiry",
                customer=traveller.customer,
                traveller_profile=traveller.name,
                due_date=expiry,
                priority="Medium",
                alert_key=key,
                message=(
                    f"Passport for {traveller.traveller_name} "
                    f"expires on {expiry}. "
                    "Please arrange passport renewal. "
                    "Check renewal requirements with your passport authority, "
                    "prepare the required documents and submit your renewal application. "
                    "Once renewed, upload your new passport in the Document Wallet "
                    "for staff verification. Contact Al Wafd if you need assistance."
                ),
            )

        # Three-month urgent reminder and weekly repeats
        elif three_month_date <= current_date:
            elapsed = (current_date - three_month_date).days
            week = elapsed // 7

            key = (
                f"passport:{traveller.name}:3m:{expiry}"
                if week == 0 else
                f"passport:{traveller.name}:weekly:{week}:{expiry}"
            )

            create_alert(
                alert_type="Passport Expiry",
                customer=traveller.customer,
                traveller_profile=traveller.name,
                due_date=expiry,
                priority="Critical",
                alert_key=key,
                message=(
                    f"URGENT: Passport for "
                    f"{traveller.traveller_name} "
                    + (
                        f"expired {abs(days_left)} days ago. "
                        if days_left < 0
                        else f"expires in {days_left} days. "
                    )
                    +
                    "Passport renewal is required. "
                    "Contact your passport authority immediately. "
                    "Complete the renewal application and upload your new passport "
                    "in the Document Wallet once received. "
                    "Our travel team will verify the replacement document "
                    "and review your travel arrangements."
                ),
            )

        # Keep only the latest applicable reminder active.
        if key:

            current_alert = frappe.db.exists(
                "Smart Alert",
                {
                    "alert_key": key,
                    "status": ["in", ["Pending", "Sent"]],
                },
            )

            if current_alert:

                previous_alerts = frappe.get_all(
                    "Smart Alert",
                    filters={
                        "alert_type": "Passport Expiry",
                        "traveller_profile": traveller.name,
                        "customer": traveller.customer,
                        "alert_key": ["like", "passport:%"],
                        "name": ["!=", current_alert],
                        "status": ["in", ["Pending", "Sent"]],
                    },
                    pluck="name",
                )

                for previous_alert in previous_alerts:

                    resolve_alert(
                        previous_alert,
                        "Superseded by the latest passport reminder."
                    )

        else:

            # Passport expiry is outside the reminder window.
            previous_alerts = frappe.get_all(
                "Smart Alert",
                filters={
                    "alert_type": "Passport Expiry",
                    "traveller_profile": traveller.name,
                    "customer": traveller.customer,
                    "alert_key": ["like", "passport:%"],
                    "status": ["in", ["Pending", "Sent"]],
                },
                pluck="name",
            )

            for previous_alert in previous_alerts:

                resolve_alert(
                    previous_alert,
                    "Passport expiry is outside the reminder window."
                )



def check_visa_expiry():
    applications = frappe.get_all(
        "Visa Application",
        filters={
            "visa_status": "Approved",
            "custom_visa_issued": 1,
            "visa_expiry_date": ["is", "set"],
        },
        fields=[
            "name",
            "customer",
            "traveller_profile",
            "travel_booking",
            "visa_expiry_date",
        ],
    )

    current_date = getdate(today())

    for application in applications:
        expiry_date = getdate(application.visa_expiry_date)
        days_left = (expiry_date - current_date).days

        if days_left in [30, 7]:
            create_alert(
                alert_type="Visa Expiry",
                alert_key=f"visa:{application.name}:{days_left}:{expiry_date}",
                customer=application.customer,
                traveller_profile=application.traveller_profile,
                travel_booking=application.travel_booking,
                due_date=expiry_date,
                priority="Critical" if days_left <= 7 else "High",
                message=(
                    f"Visa Application {application.name} "
                    f"expires in {days_left} days."
                ),
            )


def check_travel_departures():
    bookings = frappe.get_all(
        "Travel Booking",
        filters={
            "booking_status": ["in", ["Confirmed", "In Progress"]],
            "departure_date": ["is", "set"],
        },
        fields=[
            "name",
            "customer",
            "traveller_profile",
            "departure_date",
        ],
    )

    current_date = getdate(today())

    for booking in bookings:
        departure_date = getdate(booking.departure_date)
        days_left = (departure_date - current_date).days

        # Preserve existing departure reminders
        if days_left in (7, 1):
            create_alert(
                alert_type="Travel Departure",
                alert_key=f"departure:{booking.name}:{days_left}:{departure_date}",
                customer=booking.customer,
                traveller_profile=booking.traveller_profile,
                travel_booking=booking.name,
                due_date=departure_date,
                priority="Critical" if days_left == 1 else "High",
                message=(
                    f"Travel Booking {booking.name} "
                    f"departure is in {days_left} days."
                ),
            )

        # One-time pre-travel checklist
        if 0 <= days_left <= 3:
            create_alert(
                alert_type="Travel Departure",
                alert_key=f"departure:{booking.name}:3:{departure_date}",
                customer=booking.customer,
                traveller_profile=booking.traveller_profile,
                travel_booking=booking.name,
                due_date=departure_date,
                priority="High",
                message=(
                    f"Pre-Travel Checklist for booking {booking.name}. "
                    f"Departure date: {departure_date}. "
                    "Please check your passport, visa, flight tickets, "
                    "hotel vouchers, transport arrangements, "
                    "payment status and travel itinerary before departure."
                ),
            )


def resolve_missing_document_alert(alert_key):
    alerts = frappe.get_all(
        "Smart Alert",
        filters={
            "alert_key": alert_key,
            "alert_type": "Missing Document",
            "status": ["in", ["Pending", "Sent"]],
        },
        pluck="name",
    )

    for alert_name in alerts:
        resolve_alert(
            alert_name,
            "Document requirement cleared."
        )




def get_booking_alert_participants(booking):

    participants = []

    if booking.traveller_profile:
        participants.append(booking.traveller_profile)

    additional = frappe.get_all(
        "Travel Participant",
        filters={
            "parent": booking.name,
            "parenttype": "Travel Booking",
            "parentfield": "additional_travellers",
        },
        pluck="traveller_profile",
    )

    participants.extend(additional)

    return list(dict.fromkeys(
        name for name in participants if name
    ))


def get_family_alert_suffix(booking, traveller_name):

    if traveller_name == booking.traveller_profile:
        return ""

    return f":{traveller_name}"


def check_missing_documents():

    current_date = getdate(today())

    bookings = frappe.get_all(
        "Travel Booking",
        filters={
            "booking_status": [
                "in", ["Confirmed", "In Progress"]
            ]
        },
        fields=[
            "name",
            "customer",
            "traveller_profile",
            "departure_date",
        ],
    )

    active_keys = set()

    for booking in bookings:

        if not booking.customer or not booking.departure_date:
            continue

        departure = getdate(booking.departure_date)
        days_left = (departure - current_date).days

        if days_left > 14:
            continue

        priority = "Critical" if days_left <= 7 else "High"

        participants = get_booking_alert_participants(booking)

        if not participants:

            key = f"missing:traveller:{booking.name}"
            active_keys.add(key)

            create_alert(
                alert_type="Missing Document",
                customer=booking.customer,
                due_date=departure,
                message=(
                    f"Traveller profile missing for booking "
                    f"{booking.name}."
                ),
                travel_booking=booking.name,
                priority=priority,
                alert_key=key,
            )

            continue

        for traveller_name in participants:

            suffix = get_family_alert_suffix(
                booking, traveller_name
            )

            traveller = frappe.db.get_value(
                "Traveller Profile",
                {
                    "name": traveller_name,
                    "customer": booking.customer,
                },
                [
                    "traveller_name",
                    "passport_number",
                    "passport_copy",
                ],
                as_dict=True,
            )

            if not traveller:

                key = f"missing:traveller:{booking.name}{suffix}"
                active_keys.add(key)

                create_alert(
                    alert_type="Missing Document",
                    customer=booking.customer,
                    due_date=departure,
                    message=(
                        f"Invalid traveller assignment for "
                        f"booking {booking.name}. "
                        "Please contact travel staff."
                    ),
                    travel_booking=booking.name,
                    priority=priority,
                    alert_key=key,
                )

                continue

            missing = []

            if not traveller.passport_number:
                missing.append("Passport Number")

            if not traveller.passport_copy:

                passport_document = frappe.db.exists(
                    "Traveller Document",
                    {
                        "customer": booking.customer,
                        "traveller_profile": traveller_name,
                        "document_type": "Passport",
                        "document_file": ["is", "set"],
                        "verification_status": [
                            "not in", ["Rejected", "Expired"]
                        ],
                    },
                )

                if not passport_document:
                    missing.append("Passport Copy")

            for document in missing:

                document_key = document.lower().replace(" ", "_")

                key = (
                    f"missing:{document_key}:"
                    f"{booking.name}{suffix}"
                )

                active_keys.add(key)

                create_alert(
                    alert_type="Missing Document",
                    customer=booking.customer,
                    due_date=departure,
                    message=(
                        f"{document} missing for "
                        f"{traveller.traveller_name} "
                        f"in booking {booking.name}."
                    ),
                    traveller_profile=traveller_name,
                    travel_booking=booking.name,
                    priority=priority,
                    alert_key=key,
                )

    existing_alerts = frappe.get_all(
        "Smart Alert",
        filters={
            "alert_type": "Missing Document",
            "alert_key": ["like", "missing:%"],
            "status": ["in", ["Pending", "Sent"]],
        },
        fields=["name", "alert_key"],
    )

    for alert in existing_alerts:

        if alert.alert_key not in active_keys:

            resolve_alert(
                alert.name,
                "Document requirement cleared or booking "
                "is outside the active reminder window."
            )


def check_required_document_checklists():

    current_date = getdate(today())

    bookings = frappe.get_all(
        "Travel Booking",
        fields=[
            "name",
            "customer",
            "traveller_profile",
            "departure_date",
            "booking_status",
        ],
    )

    for booking in bookings:

        missing_keys = set()

        if (
            booking.booking_status in ("Confirmed", "In Progress")
            and booking.customer
            and booking.departure_date
        ):

            departure = getdate(booking.departure_date)
            days_left = (departure - current_date).days

            if days_left <= 14:

                required = set(frappe.get_all(
                    "Travel Document Requirement",
                    filters={
                        "parent": booking.name,
                        "parenttype": "Travel Booking",
                        "parentfield": "required_documents",
                    },
                    pluck="document_type",
                ))

                participants = get_booking_alert_participants(
                    booking
                )

                for traveller_name in participants:

                    traveller = frappe.db.get_value(
                        "Traveller Profile",
                        {
                            "name": traveller_name,
                            "customer": booking.customer,
                        },
                        "traveller_name",
                    )

                    if not traveller:
                        continue

                    suffix = get_family_alert_suffix(
                        booking, traveller_name
                    )

                    for document_type in sorted(required):

                        if document_type == "Passport":
                            continue

                        document_key = (
                            document_type.lower().replace(" ", "_")
                        )

                        key = (
                            f"checklist:{booking.name}:"
                            f"{document_key}{suffix}"
                        )

                        uploaded = frappe.db.exists(
                            "Traveller Document",
                            {
                                "customer": booking.customer,
                                "traveller_profile": traveller_name,
                                "document_type": document_type,
                                "document_file": ["is", "set"],
                                "verification_status": [
                                    "not in", ["Rejected", "Expired"]
                                ],
                            },
                        )

                        if uploaded:
                            resolve_missing_document_alert(key)
                            continue

                        missing_keys.add(key)

                        create_alert(
                            alert_type="Missing Document",
                            customer=booking.customer,
                            traveller_profile=traveller_name,
                            travel_booking=booking.name,
                            due_date=departure,
                            priority=(
                                "Critical"
                                if days_left <= 7 else "High"
                            ),
                            alert_key=key,
                            message=(
                                f"{document_type} is required for "
                                f"{traveller} in booking "
                                f"{booking.name}. "
                                "Please upload the missing document."
                            ),
                        )

        active_alerts = frappe.get_all(
            "Smart Alert",
            filters={
                "travel_booking": booking.name,
                "alert_type": "Missing Document",
                "alert_key": [
                    "like", f"checklist:{booking.name}:%"
                ],
                "status": ["in", ["Pending", "Sent"]],
            },
            fields=["alert_key"],
        )

        for alert in active_alerts:

            if alert.alert_key not in missing_keys:

                resolve_missing_document_alert(alert.alert_key)


def check_quote_gone_quiet():
    """Create staff reminders for unanswered quotations after 48 hours."""
    from datetime import timedelta
    from frappe.utils import get_datetime, now_datetime

    enquiries = frappe.get_all(
        "Travel Enquiry",
        filters={
            "enquiry_status": "Quotation Sent",
            "quotation_sent_on": ["is", "set"],
            "quotation": ["is", "set"],
        },
        fields=[
            "name", "customer", "traveller_profile",
            "quotation", "quotation_sent_on",
            "client_quotation_response",
        ],
    )

    current_time = get_datetime(now_datetime())

    for enquiry in enquiries:
        if enquiry.client_quotation_response not in (None, "", "Pending"):
            continue

        sent_on = get_datetime(enquiry.quotation_sent_on)

        if current_time < sent_on + timedelta(hours=48):
            continue

        if frappe.db.get_value(
            "Quotation", enquiry.quotation, "docstatus"
        ) != 1:
            continue

        create_alert(
            alert_type="Quote Gone Quiet",
            customer=enquiry.customer,
            traveller_profile=enquiry.traveller_profile,
            travel_enquiry=enquiry.name,
            due_date=sent_on.date() + timedelta(days=2),
            priority="High",
            message=(
                f"Quotation {enquiry.quotation} for enquiry "
                f"{enquiry.name} has received no response for 48 hours. "
                "Staff follow-up required."
            ),
            alert_key=f"quote_gone_quiet:{enquiry.name}",
        )


def daily_smart_alerts():
    check_passport_expiry()
    check_visa_expiry()
    check_travel_departures()
    check_missing_documents()
    check_required_document_checklists()
    check_pending_visa_applications()
    check_document_expiry()
    check_quote_gone_quiet()
    from al_wafd.api.payment import daily_payment_alerts
    daily_payment_alerts()
    send_smart_alert_emails()
    send_staff_alert_notifications()
    sync_staff_alert_tasks()
    send_staff_daily_digest()

    from al_wafd.api.whatsapp import dispatch_smart_alerts
    dispatch_smart_alerts()


def check_pending_visa_applications():
    from frappe.utils import cint

    current_date = getdate(today())

    applications = frappe.get_all(
        "Visa Application",
        fields=[
            "name", "customer", "traveller_profile",
            "travel_booking", "visa_status", "visa_type",
            "custom_visa_issued",
            "expected_decision_date",
            "staff_alert_days", "client_alert_days",
        ],
    )

    for application in applications:

        booking = frappe.db.get_value(
            "Travel Booking",
            application.travel_booking,
            ["departure_date", "booking_status"],
            as_dict=True,
        ) if application.travel_booking else None

        terminal = (
            application.visa_status in ("Rejected", "Cancelled")
            or (
                application.visa_status == "Approved"
                and cint(application.custom_visa_issued)
            )
        )

        if terminal or not booking or booking.booking_status in (
            "Cancelled", "Completed"
        ):
            alerts = frappe.get_all(
                "Smart Alert",
                filters={
                    "alert_type": "Visa Application Pending",
                    "alert_key": [
                        "like",
                        f"visa_pending:{application.name}:%"
                    ],
                    "status": ["in", ["Pending", "Sent"]],
                },
                pluck="name",
            )

            for name in alerts:
                resolve_alert(
                    name,
                    "Visa reminder condition cleared."
                )

            continue

        if not booking.departure_date:
            continue

        departure = getdate(booking.departure_date)
        days_left = (departure - current_date).days

        # Existing application settings remain the fallback.
        staff_days = cint(application.staff_alert_days)
        client_days = cint(application.client_alert_days)

        # Central configuration for the selected visa type.
        if application.visa_type:
            settings = frappe.db.get_value(
                "Visa Type",
                {"visa_type_name": application.visa_type},
                ["staff_alert_days", "client_alert_days"],
                as_dict=True,
            )

            if settings:
                staff_days = cint(settings.staff_alert_days)
                client_days = cint(settings.client_alert_days)

        overdue = bool(
            application.expected_decision_date
            and current_date >= getdate(
                application.expected_decision_date
            )
        )

        if days_left > staff_days and not overdue:

            obsolete_alerts = frappe.get_all(
                "Smart Alert",
                filters={
                    "alert_type": "Visa Application Pending",
                    "alert_key": [
                        "like",
                        f"visa_pending:{application.name}:%"
                    ],
                    "status": ["in", ["Pending", "Sent"]],
                },
                pluck="name",
            )

            for alert_name in obsolete_alerts:
                resolve_alert(
                    alert_name,
                    "Visa application is outside the reminder window."
                )

            continue

        client_visible = days_left <= client_days

        audience = "client" if client_visible else "staff"

        key = (
            f"visa_pending:{application.name}:"
            f"{audience}:{current_date}"
        )

        create_alert(
            alert_type="Visa Application Pending",
            customer=application.customer,
            traveller_profile=application.traveller_profile,
            travel_booking=application.travel_booking,
            due_date=departure,
            priority="Critical" if client_visible else "High",
            alert_key=key,
            message=(
                f"Visa application {application.name} "
                f"({application.visa_type or 'Visa'}) "
                f"is not yet issued. "
                f"Departure date: {departure}."
            ),
        )

        # Supersede older reminders only after the
        # current reminder has been created successfully.
        current_alert = frappe.db.exists(
            "Smart Alert",
            {
                "alert_key": key,
                "status": ["in", ["Pending", "Sent"]],
            },
        )

        if current_alert:

            previous_alerts = frappe.get_all(
                "Smart Alert",
                filters={
                    "alert_type": "Visa Application Pending",
                    "alert_key": [
                        "like",
                        f"visa_pending:{application.name}:%"
                    ],
                    "name": ["!=", current_alert],
                    "status": ["in", ["Pending", "Sent"]],
                },
                pluck="name",
            )

            for previous_alert in previous_alerts:

                resolve_alert(
                    previous_alert,
                    "Superseded by the latest daily visa reminder."
                )



def check_document_expiry():
    """Create reminders 30, 7 and 1 days before document expiry."""
    documents = frappe.get_all(
        "Traveller Document",
        filters={"expiry_date": ["is", "set"]},
        fields=[
            "name", "customer", "traveller_profile",
            "document_type", "expiry_date",
        ],
    )

    current_date = getdate(today())

    for document in documents:
        if not document.customer:
            continue

        expiry = getdate(document.expiry_date)
        days_left = (expiry - current_date).days

        if days_left not in (30, 7, 1):
            continue

        create_alert(
            alert_type="Document Expiry",
            customer=document.customer,
            traveller_profile=document.traveller_profile,
            due_date=expiry,
            message=(
                f"{document.document_type} document "
                f"{document.name} expires in {days_left} day(s)."
            ),
            priority="Critical" if days_left <= 7 else "High",
            alert_key=(
                f"document_expiry:{document.name}:"
                f"{days_left}:{expiry}"
            ),
        )


def send_smart_alert_emails(alert_name=None):
    """Queue customer and staff emails independently of portal alerts."""

    from frappe.utils import (
        escape_html,
        validate_email_address,
        getdate,
        today,
    )

    if not frappe.db.exists(
        "Email Account",
        {
            "enable_outgoing": 1,
            "default_outgoing": 1,
        },
    ):
        return

    current_date = getdate(today())

    alerts = frappe.get_all(
        "Smart Alert",
        filters={
            "status": ["in", ["Pending", "Sent"]],
        },
        fields=[
            "name",
            "customer",
            "traveller_profile",
            "travel_booking",
            "alert_type",
            "alert_key",
            "priority",
            "message",
            "alert_date",
            "due_date",
        ],
    )

    staff_users = frappe.get_all(
        "Has Role",
        filters={
            "role": ["in", [
                "Travel Staff",
                "Travel Manager",
                "System Manager",
            ]],
            "parenttype": "User",
        },
        pluck="parent",
    )

    staff = frappe.get_all(
        "User",
        filters={
            "name": ["in", list(set(staff_users))],
            "enabled": 1,
            "user_type": "System User",
        },
        fields=["name", "email"],
    ) if staff_users else []

    for row in alerts:
        if alert_name and row.name != alert_name:
            continue


        recipients = set()

        staff_only = (
            row.alert_type == "Quote Gone Quiet"
            or (
                row.alert_key or ""
            ).startswith("visa_pending:")
            and ":staff:" in (row.alert_key or "")
        )

        if not staff_only:

            email = None

            if frappe.get_meta("Customer").has_field("email_id"):
                email = frappe.db.get_value(
                    "Customer",
                    row.customer,
                    "email_id",
                )

            if email:
                recipients.add(email)

        notify_staff = (
            (
                row.alert_type == "Passport Expiry"
                and row.priority == "Critical"
            )
            or row.alert_type == "Visa Application Pending"
            or row.alert_type == "Missing Document"
            or row.alert_type == "Quote Gone Quiet"
            or (
                row.alert_type == "Payment Due"
                and (
                    row.priority == "Critical"
                    or (
                        row.due_date
                        and getdate(row.due_date) < current_date
                    )
                )
            )
        )

        if notify_staff:

            for user in staff:

                if not user.email:
                    continue

                if frappe.has_permission(
                    "Smart Alert",
                    ptype="read",
                    doc=row.name,
                    user=user.name,
                ):
                    recipients.add(user.email)

        repeat_daily = row.alert_type in (
            "Visa Application Pending",
            "Missing Document",
            "Payment Due",
            "Quote Gone Quiet",
        )

        delivery_date = (
            current_date if repeat_daily else row.alert_date
        )

        subject = (
            f"Al Wafd Alert: {row.alert_type} "
            f"[{row.name} - {delivery_date}]"
        )

        message = (
            "<h2>Al Wafd Travel Management</h2>"
            f"<p>{escape_html(row.message or '')}</p>"
            f"<p>Priority: {escape_html(row.priority or '')}</p>"
            f"<p>Due Date: {escape_html(str(row.due_date or '-'))}</p>"
            "<p>Please sign in to your Al Wafd account "
            "for further details.</p>"
        )

        delivery_marker = (
            f"ALWAFD-DELIVERY:{row.name}:{delivery_date}"
        )

        message += (
            f"<p style='font-size:10px;color:#94a3b8;'>"
            f"Reference: {escape_html(delivery_marker)}</p>"
        )


        if row.alert_type == "Passport Expiry":

            from al_wafd.api.agent_notifications import (
                get_passport_alert_agents,
            )

            for agent in get_passport_alert_agents(row):

                if agent.email:
                    recipients.add(agent.email)

        for email in recipients:

            if not validate_email_address(email, throw=False):
                continue

            queued = frappe.db.sql(
                """
                SELECT eq.name
                FROM `tabEmail Queue` eq
                INNER JOIN `tabEmail Queue Recipient` eqr
                    ON eqr.parent = eq.name
                WHERE eq.reference_doctype = %s
                  AND eq.reference_name = %s
                  AND eq.message LIKE %s
                  AND eqr.recipient = %s
                LIMIT 1
                """,
                (
                    "Smart Alert",
                    row.name,
                    f"%ALWAFD-DELIVERY:{row.name}:{delivery_date}%",
                    email,
                ),
            )

            if queued:
                continue

            try:

                frappe.sendmail(
                    recipients=[email],
                    subject=subject,
                    message=message,
                    reference_doctype="Smart Alert",
                    reference_name=row.name,
                    delayed=True,
                )

            except Exception:

                frappe.log_error(
                    title=f"Smart Alert Email: {row.name}"
                )


def get_staff_digest_summary():
    """Build a summary using the current user's permissions."""

    from frappe.model import get_permitted_fields

    current_date = today()

    def permitted_rows(doctype, filters, fields):

        if not frappe.has_permission(doctype, "read"):
            return None

        allowed = set(get_permitted_fields(
            doctype,
            user=frappe.session.user,
            permission_type="read"
        ))

        required = set(fields) | set(filters)

        if not required.issubset(allowed):
            return None

        return frappe.get_list(
            doctype,
            filters=filters,
            fields=fields,
            limit_page_length=0
        )

    alerts = permitted_rows(
        "Smart Alert",
        {"status": ["in", ["Pending", "Sent"]]},
        [
            "name", "alert_type", "priority",
            "due_date", "acknowledged_on",
            "travel_booking"
        ]
    )

    bookings = permitted_rows(
        "Travel Booking",
        {
            "booking_status": [
                "not in", ["Cancelled", "Completed"]
            ]
        },
        [
            "name", "booking_status", "departure_date",
            "payment_status", "payment_due_date",
            "outstanding_amount"
        ]
    )

    result = {}

    if bookings is not None:

        active_bookings = {row.name for row in bookings}

        departures = [
            row for row in bookings
            if row.booking_status in ("Confirmed", "In Progress")
            and row.departure_date
        ]

        result["Today's Departures"] = sum(
            getdate(row.departure_date) == getdate(current_date)
            for row in departures
        )

        result["Departures Through Next 7 Days"] = sum(
            getdate(current_date)
            <= getdate(row.departure_date)
            <= getdate(add_days(current_date, 7))
            for row in departures
        )

        from frappe.utils import flt

        due_bookings = {
            row.name for row in bookings
            if flt(row.outstanding_amount) > 0
            and row.payment_due_date
            and getdate(row.payment_due_date)
                <= getdate(current_date)
        }

        if alerts is not None:

            due_bookings.update(
                row.travel_booking for row in alerts
                if row.alert_type == "Payment Due"
                and row.travel_booking in active_bookings
                and row.due_date
                and getdate(row.due_date)
                    <= getdate(current_date)
            )

        result["Payments Due - Visible Bookings"] = len(
            due_bookings
        )

        visas = permitted_rows(
            "Visa Application",
            {
                "visa_status": [
                    "in",
                    [
                        "Draft",
                        "Documents Pending",
                        "Ready for Submission",
                        "Submitted",
                        "Under Process",
                        "Approved"
                    ]
                ]
            },
            [
                "name", "travel_booking",
                "visa_status", "custom_visa_issued"
            ]
        )

        result["Pending Visa Applications"] = (
            sum(
                row.travel_booking in active_bookings
                and (
                    row.visa_status != "Approved"
                    or not row.custom_visa_issued
                )
                for row in visas
            )
            if visas is not None else "Restricted"
        )

    else:

        for label in (
            "Today's Departures",
            "Departures Through Next 7 Days",
            "Payments Due - Visible Bookings",
            "Pending Visa Applications",
        ):
            result[label] = "Restricted"

    if alerts is not None:

        result["Total Active Alerts"] = len(alerts)

        result["High/Critical Alerts"] = sum(
            row.priority in ("High", "Critical")
            for row in alerts
        )

        result["Critical Passport Alerts"] = sum(
            row.alert_type == "Passport Expiry"
            and row.priority == "Critical"
            for row in alerts
        )

        result["Missing Document Alerts"] = sum(
            row.alert_type == "Missing Document"
            for row in alerts
        )

        result["Unacknowledged Alerts"] = sum(
            not row.acknowledged_on for row in alerts
        )

        result["Overdue Alerts"] = sum(
            bool(row.due_date)
            and getdate(row.due_date) < getdate(current_date)
            for row in alerts
        )

        tasks = permitted_rows(
            "ToDo",
            {
                "reference_type": "Smart Alert",
                "status": "Open",
                "allocated_to": frappe.session.user,
            },
            ["name", "reference_name"]
        )

        visible_alerts = {row.name for row in alerts}

        result["My Open Staff Follow-ups"] = (
            sum(
                row.reference_name in visible_alerts
                for row in tasks
            )
            if tasks is not None else "Restricted"
        )

    else:

        for label in (
            "Total Active Alerts",
            "High/Critical Alerts",
            "Critical Passport Alerts",
            "Missing Document Alerts",
            "Unacknowledged Alerts",
            "Overdue Alerts",
            "My Open Staff Follow-ups",
        ):
            result[label] = "Restricted"

    return result


def send_staff_daily_digest():
    """Deliver a permission-scoped daily operations digest."""

    from frappe.utils import escape_html

    roles = [
        "Travel Staff",
        "Travel Manager",
        "System Manager"
    ]

    users = frappe.get_all(
        "Has Role",
        filters={
            "role": ["in", roles],
            "parenttype": "User"
        },
        pluck="parent"
    )

    if not users:
        return

    recipients = frappe.get_all(
        "User",
        filters={
            "name": ["in", list(set(users))],
            "enabled": 1,
            "user_type": "System User"
        },
        pluck="name"
    )

    original_user = frappe.session.user

    subject = f"Al Wafd Daily Alert Digest - {today()}"

    for user in recipients:

        if frappe.db.exists(
            "Notification Log",
            {"for_user": user, "subject": subject}
        ):
            continue

        try:

            frappe.set_user(user)

            if not set(roles).intersection(frappe.get_roles()):
                continue

            summary = get_staff_digest_summary()

        except Exception:

            frappe.log_error(
                title="Al Wafd Daily Digest Summary"
            )
            continue

        finally:

            frappe.set_user(original_user)

        message = "<h2>Al Wafd Daily Operations Digest</h2>"

        for label, value in summary.items():

            message += (
                f"<p>{escape_html(str(label))}: "
                f"{escape_html(str(value))}</p>"
            )

        message += (
            "<p>Counts reflect your permitted records only.</p>"
            "<p>Please review the Staff Alert Register.</p>"
        )

        frappe.get_doc({
            "doctype": "Notification Log",
            "subject": subject,
            "email_content": message,
            "for_user": user,
            "from_user": "Administrator",
            "type": "Alert"
        }).insert(ignore_permissions=True)


def send_staff_alert_notifications():
    """Deliver actionable alerts to authorized ERPNext staff."""

    from frappe.utils import escape_html

    users = frappe.get_all(
        "Has Role",
        filters={
            "role": ["in", [
                "Travel Staff",
                "Travel Manager",
                "System Manager",
            ]],
            "parenttype": "User",
        },
        pluck="parent",
    )

    if not users:
        return

    recipients = frappe.get_all(
        "User",
        filters={
            "name": ["in", list(set(users))],
            "enabled": 1,
            "user_type": "System User",
        },
        pluck="name",
    )

    alerts = frappe.get_all(
        "Smart Alert",
        filters={
            "status": ["in", ["Pending", "Sent"]],
        },
        fields=[
            "name",
            "alert_type",
            "priority",
            "customer",
            "travel_booking",
            "message",
            "alert_date",
            "due_date",
        ],
    )

    current_date = getdate(today())

    for alert in alerts:

        notify_staff = (
            (
                alert.alert_type == "Passport Expiry"
                and alert.priority == "Critical"
            )
            or alert.alert_type == "Visa Application Pending"
            or alert.alert_type == "Missing Document"
            or alert.alert_type == "Quote Gone Quiet"
            or (
                alert.alert_type == "Payment Due"
                and alert.due_date
                and getdate(alert.due_date) < current_date
            )
        )

        if not notify_staff:
            continue

        subject = (
            f"{alert.priority}: {alert.alert_type} "
            f"- {alert.name} ({alert.alert_date})"
        )

        message = (
            f"<p>{escape_html(alert.message or '')}</p>"
            f"<p>Customer: {escape_html(alert.customer or '')}</p>"
            f"<p>Booking: {escape_html(alert.travel_booking or '-')}</p>"
            f"<p>Due Date: {alert.due_date or '-'}</p>"
        )

        for user in recipients:

            if not frappe.has_permission(
                "Smart Alert",
                ptype="read",
                doc=alert.name,
                user=user,
            ):
                continue

            if frappe.db.exists(
                "Notification Log",
                {
                    "for_user": user,
                    "subject": subject,
                    "document_type": "Smart Alert",
                    "document_name": alert.name,
                },
            ):
                continue

            frappe.get_doc({
                "doctype": "Notification Log",
                "subject": subject,
                "email_content": message,
                "for_user": user,
                "from_user": "Administrator",
                "type": "Alert",
                "document_type": "Smart Alert",
                "document_name": alert.name,
            }).insert(ignore_permissions=True)



def sync_staff_alert_tasks():
    """Synchronize actionable Smart Alerts with native Frappe ToDo."""

    from frappe.utils import escape_html

    users = frappe.get_all(
        "Has Role",
        filters={
            "role": ["in", ["Travel Staff", "Travel Manager", "System Manager"]],
            "parenttype": "User",
        },
        pluck="parent",
    )

    recipients = frappe.get_all(
        "User",
        filters={
            "name": ["in", list(set(users))],
            "enabled": 1,
            "user_type": "System User",
        },
        pluck="name",
    ) if users else []

    current_date = getdate(today())

    alerts = frappe.get_all(
        "Smart Alert",
        filters={
            "status": ["in", ["Pending", "Sent"]],
        },
        fields=[
            "name",
            "alert_type",
            "priority",
            "customer",
            "travel_booking",
            "message",
            "due_date",
        ],
    )

    for alert in alerts:

        actionable = (
            (
                alert.alert_type == "Passport Expiry"
                and alert.priority == "Critical"
            )
            or alert.alert_type == "Visa Application Pending"
            or alert.alert_type == "Missing Document"
            or alert.alert_type == "Quote Gone Quiet"
            or (
                alert.alert_type == "Payment Due"
                and alert.due_date
                and getdate(alert.due_date) < current_date
            )
        )

        if not actionable:
            continue

        priority = (
            "Medium"
            if alert.alert_type == "Quote Gone Quiet"
            else "High"
        )

        description = (
            f"<b>Al Wafd Smart Alert: "
            f"{escape_html(alert.alert_type)}</b><br>"
            f"{escape_html(alert.message or '')}<br>"
            f"Customer: {escape_html(alert.customer or '')}<br>"
            f"Booking: {escape_html(alert.travel_booking or '-')}<br>"
            f"Alert: {escape_html(alert.name)}"
        )

        for user in recipients:

            if not frappe.has_permission(
                "Smart Alert",
                ptype="read",
                doc=alert.name,
                user=user,
            ):
                continue

            existing = frappe.db.exists(
                "ToDo",
                {
                    "reference_type": "Smart Alert",
                    "reference_name": alert.name,
                    "allocated_to": user,
                    "status": "Open",
                    "assigned_by": "Administrator",
                },
            )

            if existing:

                frappe.db.set_value(
                    "ToDo",
                    existing,
                    {
                        "priority": priority,
                        "date": alert.due_date or today(),
                        "description": description,
                    },
                )

                continue

            frappe.get_doc({
                "doctype": "ToDo",
                "description": description,
                "allocated_to": user,
                "assigned_by": "Administrator",
                "reference_type": "Smart Alert",
                "reference_name": alert.name,
                "priority": priority,
                "status": "Open",
                "date": alert.due_date or today(),
            }).insert(ignore_permissions=True)

    # Close tasks linked to resolved or cancelled alerts.

    tasks = frappe.get_all(
        "ToDo",
        filters={
            "reference_type": "Smart Alert",
            "status": "Open",
            "assigned_by": "Administrator",
        },
        fields=["name", "reference_name", "description"],
    )

    for task in tasks:

        if "Al Wafd Smart Alert:" not in (task.description or ""):
            continue

        alert_status = frappe.db.get_value(
            "Smart Alert",
            task.reference_name,
            "status",
        )

        if alert_status in ("Resolved", "Cancelled"):

            todo = frappe.get_doc("ToDo", task.name)
            todo.status = (
                "Closed"
                if alert_status == "Resolved"
                else "Cancelled"
            )
            todo.save(ignore_permissions=True)
