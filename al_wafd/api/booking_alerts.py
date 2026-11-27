
import hashlib

import frappe

from frappe.utils import today


def booking_status_changed(doc, method=None):

    previous = doc.get_doc_before_save()

    if not previous:
        return

    old_status = previous.booking_status
    new_status = doc.booking_status

    if old_status == new_status:
        return

    if not doc.customer:
        return

    event = (
        f"{doc.name}:{old_status}:"
        f"{new_status}:{doc.modified}"
    )

    event_hash = hashlib.sha256(
        event.encode()
    ).hexdigest()[:24]

    alert_key = (
        f"booking_status:{doc.name}:{event_hash}"
    )

    if frappe.db.exists(
        "Smart Alert",
        {"alert_key": alert_key},
    ):
        return

    priority = {
        "Cancelled": "Critical",
        "Awaiting Payment": "High",
        "Confirmed": "Medium",
        "In Progress": "Medium",
        "Completed": "Low",
    }.get(new_status, "Medium")

    alert = frappe.get_doc({
        "doctype": "Smart Alert",
        "alert_type": "Booking Status Change",
        "customer": doc.customer,
        "traveller_profile": doc.traveller_profile,
        "travel_booking": doc.name,
        "alert_date": today(),
        "due_date": today(),
        "priority": priority,
        "status": "Pending",
        "notification_channel": "Portal",
        "alert_key": alert_key,
        "message": (
            f"Your travel booking {doc.name} status "
            f"has changed from {old_status} to {new_status}."
        ),
    })

    alert.insert(ignore_permissions=True)

    frappe.enqueue(
        "al_wafd.api.booking_alerts.dispatch_booking_alert",
        queue="short",
        timeout=300,
        enqueue_after_commit=True,
        alert_name=alert.name,
    )


def dispatch_booking_alert(alert_name):

    alert = frappe.db.get_value(
        "Smart Alert",
        alert_name,
        ["alert_type", "status"],
        as_dict=True,
    )

    if not alert:
        return

    if alert.alert_type != "Booking Status Change":
        return

    if alert.status not in ("Pending", "Sent"):
        return

    from al_wafd.tasks import send_smart_alert_emails
    from al_wafd.api.whatsapp import dispatch_smart_alerts

    try:

        send_smart_alert_emails(
            alert_name=alert_name
        )

        frappe.db.commit()

    except Exception:

        frappe.db.rollback()

        frappe.log_error(
            title=f"Booking Alert Email: {alert_name}"
        )

    try:

        dispatch_smart_alerts(
            alert_name=alert_name
        )

    except Exception:

        frappe.db.rollback()

        frappe.log_error(
            title=f"Booking Alert WhatsApp: {alert_name}"
        )
