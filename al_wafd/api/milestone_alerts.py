
import hashlib

import frappe

from frappe.utils import today


def notify_milestone(
    customer,
    milestone,
    event_id,
    message,
    travel_booking=None,
    travel_enquiry=None,
    traveller_profile=None,
    priority="Medium",
):
    if not customer or not event_id:
        return

    if travel_booking:
        owner = frappe.db.get_value(
            "Travel Booking",
            travel_booking,
            "customer",
        )

        if owner != customer:
            frappe.throw("Milestone booking customer mismatch.")

    if travel_enquiry:
        owner = frappe.db.get_value(
            "Travel Enquiry",
            travel_enquiry,
            "customer",
        )

        if owner != customer:
            frappe.throw("Milestone enquiry customer mismatch.")

    if traveller_profile:
        owner = frappe.db.get_value(
            "Traveller Profile",
            traveller_profile,
            "customer",
        )

        if owner != customer:
            frappe.throw("Milestone traveller customer mismatch.")

    # AL WAFD QUOTATION ALERT AUTO RESOLUTION
    if milestone == "quotation_accepted":
        from al_wafd.api.alert_response import resolve_alert

        previous_hash = hashlib.sha256(
            f"{customer}:quotation_sent:{event_id}".encode()
        ).hexdigest()

        previous_alert = frappe.db.get_value(
            "Smart Alert",
            {
                "alert_key": f"milestone:{previous_hash}",
                "customer": customer,
                "status": ["in", ["Pending", "Sent"]],
            },
            "name",
        )

        if previous_alert:
            resolve_alert(
                previous_alert,
                "Quotation acceptance confirmed by travel staff."
            )

    event_hash = hashlib.sha256(
        f"{customer}:{milestone}:{event_id}".encode()
    ).hexdigest()

    alert_key = f"milestone:{event_hash}"

    if frappe.db.exists(
        "Smart Alert",
        {"alert_key": alert_key},
    ):
        return

    alert = frappe.get_doc({
        "doctype": "Smart Alert",
        "alert_type": "Booking Status Change",
        "alert_key": alert_key,
        "customer": customer,
        "travel_booking": travel_booking,
        "travel_enquiry": travel_enquiry,
        "traveller_profile": traveller_profile,
        "alert_date": today(),
        "due_date": today(),
        "priority": priority,
        "status": "Pending",
        "notification_channel": "Portal",
        "message": message,
    })

    savepoint = "milestone_" + event_hash[:24]

    frappe.db.savepoint(savepoint)

    try:
        alert.insert(ignore_permissions=True)

    except (
        frappe.DuplicateEntryError,
        frappe.UniqueValidationError,
    ):
        frappe.db.rollback(save_point=savepoint)

        existing = frappe.db.sql(
            """
            SELECT name
            FROM `tabSmart Alert`
            WHERE alert_key = %s
            FOR UPDATE
            """,
            (alert_key,)
        )

        if existing:
            return existing[0][0]

        raise

    frappe.enqueue(
        "al_wafd.api.booking_alerts.dispatch_booking_alert",
        queue="short",
        timeout=300,
        enqueue_after_commit=True,
        alert_name=alert.name,
    )

    return alert.name


def enquiry_received(doc, method=None):
    notify_milestone(
        customer=doc.customer,
        milestone="enquiry_received",
        event_id=doc.name,
        travel_enquiry=doc.name,
        traveller_profile=doc.traveller_profile,
        message=(
            f"Your travel enquiry {doc.name} has been received. "
            "Our travel team will review your requirements."
        ),
    )


def quotation_sent(doc, method=None):
    enquiry_name = doc.get("custom_travel_enquiry")

    if not enquiry_name or doc.docstatus != 1:
        return

    enquiry = frappe.get_doc(
        "Travel Enquiry", enquiry_name
    )

    if enquiry.quotation != doc.name:
        return

    if enquiry.customer != doc.party_name:
        return

    notify_milestone(
        customer=enquiry.customer,
        milestone="quotation_sent",
        event_id=doc.name,
        travel_enquiry=enquiry.name,
        traveller_profile=enquiry.traveller_profile,
        message=(
            f"Quotation {doc.name} is available. "
            "Please review it in your client portal."
        ),
        priority="High",
    )


def visa_milestone_changed(doc, method=None):
    previous = doc.get_doc_before_save()

    if not doc.travel_booking:
        return

    booking = frappe.get_doc(
        "Travel Booking", doc.travel_booking
    )

    if booking.booking_status in ("Cancelled", "Completed"):
        return

    old_status = previous.visa_status if previous else None

    if (
        doc.visa_status in (
            "Submitted", "Under Process", "Approved"
        )
        and doc.submission_date
        and (
            old_status not in (
                "Submitted", "Under Process", "Approved"
            )
            or not previous
            or not previous.submission_date
        )
    ):
        notify_milestone(
            customer=doc.customer,
            milestone="visa_submitted",
            event_id=doc.name,
            travel_booking=doc.travel_booking,
            traveller_profile=doc.traveller_profile,
            message=(
                f"Visa application {doc.name} "
                "has been submitted."
            ),
        )

    old_issued = previous.get("custom_visa_issued") if previous else 0

    if (
        doc.visa_status == "Approved"
        and doc.get("custom_visa_issued")
        and not old_issued
    ):
        notify_milestone(
            customer=doc.customer,
            milestone="visa_issued",
            event_id=doc.name,
            travel_booking=doc.travel_booking,
            traveller_profile=doc.traveller_profile,
            message=(
                f"Your visa application {doc.name} "
                "has been marked as issued by our travel team."
            ),
            priority="High",
        )


def booking_milestones_changed(doc, method=None):
    previous = doc.get_doc_before_save()

    if doc.booking_status in ("Cancelled", "Completed"):
        return

    milestones = (
        (
            "custom_hotel_confirmation_status",
            "Confirmed",
            "hotel_confirmed",
            "Your hotel arrangements have been confirmed.",
        ),
        (
            "custom_voucher_readiness_status",
            "Ready",
            "vouchers_ready",
            "Your travel vouchers are ready. Please check your portal.",
        ),
    )

    for field, target, milestone, message in milestones:
        if doc.get(field) != target:
            continue

        if previous and previous.get(field) == target:
            continue

        notify_milestone(
            customer=doc.customer,
            milestone=milestone,
            event_id=doc.name,
            travel_booking=doc.name,
            traveller_profile=doc.traveller_profile,
            message=f"Booking {doc.name}: {message}",
            priority="High",
        )


def payment_milestones_changed(
    booking,
    previous_paid,
    previous_status,
    total,
    paid,
    outstanding,
    status,
):
    from frappe.utils import flt

    if booking.booking_status in ("Cancelled", "Completed"):
        return

    if total <= 0 or paid <= 0:
        return

    # Only notify when the recorded paid amount increases.
    if flt(paid) <= flt(previous_paid):
        return

    required_deposit = flt(
        booking.get("required_deposit_amount")
    )

    if (
        required_deposit > 0
        and flt(previous_paid) < required_deposit
        and flt(paid) >= required_deposit
    ):
        notify_milestone(
            customer=booking.customer,
            milestone="deposit_received",
            event_id=booking.name,
            travel_booking=booking.name,
            traveller_profile=booking.traveller_profile,
            message=(
                f"Booking {booking.name}: "
                "Your required deposit threshold has been met "
                "according to our accounting records."
            ),
        )

    if (
        status == "Paid"
        and previous_status != "Paid"
        and flt(outstanding) <= 0
    ):
        notify_milestone(
            customer=booking.customer,
            milestone="full_payment_received",
            event_id=booking.name,
            travel_booking=booking.name,
            traveller_profile=booking.traveller_profile,
            message=(
                f"Booking {booking.name}: "
                "Your linked invoices are fully settled "
                "according to our accounting records."
            ),
        )
