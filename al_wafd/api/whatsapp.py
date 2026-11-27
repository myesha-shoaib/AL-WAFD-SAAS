
import hashlib
import re

import frappe
import requests

from frappe.utils import cint, today, now_datetime


def get_settings():

    settings = frappe.get_single(
        "Al Wafd WhatsApp Settings"
    )

    if not cint(settings.enabled):
        return None

    required = (
        "api_version",
        "phone_number_id",
        "alert_template",
        "template_language",
    )

    if not all(settings.get(field) for field in required):
        return None

    if not re.fullmatch(
        r"v[0-9]+[.][0-9]+",
        settings.api_version,
    ):
        return None

    if not str(settings.phone_number_id).isdigit():
        return None

    token = settings.get_password(
        "access_token",
        raise_exception=False,
    )

    if not token:
        return None

    return settings, token


def normalize_number(number):

    number = re.sub(
        r"[\s()+-]",
        "",
        str(number or ""),
    )

    if not re.fullmatch(r"[1-9][0-9]{7,14}", number):
        return None

    return number


def get_customer_recipient(customer):

    if not customer:
        return None

    contact = frappe.db.get_value(
        "Customer",
        customer,
        [
            "custom_whatsapp_number",
            "custom_whatsapp_opt_in",
        ],
        as_dict=True,
    )

    if not contact:
        return None

    if not cint(contact.custom_whatsapp_opt_in):
        return None

    return normalize_number(
        contact.custom_whatsapp_number
    )


def get_delivery_key(alert, recipient):

    recurring = alert.alert_type in (
        "Visa Application Pending",
        "Missing Document",
        "Payment Due",
    )

    delivery_date = (
        today() if recurring else alert.alert_date
    )

    value = (
        f"{alert.name}:{recipient}:{delivery_date}"
    )

    return hashlib.sha256(
        value.encode()
    ).hexdigest()


def send_alert(alert, settings, token, recipient=None):

    if recipient is None:

        recipient = get_customer_recipient(
            alert.customer
        )

    if not recipient:
        return

    delivery_key = get_delivery_key(
        alert,
        recipient,
    )

    if frappe.db.exists(
        "WhatsApp Delivery Log",
        {"delivery_key": delivery_key},
    ):
        return

    log = frappe.get_doc({
        "doctype": "WhatsApp Delivery Log",
        "smart_alert": alert.name,
        "customer": alert.customer,
        "recipient": recipient,
        "delivery_key": delivery_key,
        "template_name": settings.alert_template,
        "status": "Pending",
    })

    try:
        log.insert(ignore_permissions=True)

    except (frappe.DuplicateEntryError,
            frappe.UniqueValidationError):
        return

    # Persist the delivery reservation before the
    # external request to prevent duplicate submissions.
    frappe.db.commit()

    url = (
        "https://graph.facebook.com/"
        f"{settings.api_version}/"
        f"{settings.phone_number_id}/messages"
    )

    payload = {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": recipient,
        "type": "template",
        "template": {
            "name": settings.alert_template,
            "language": {
                "code": settings.template_language,
            },
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {
                            "type": "text",
                            "text": alert.alert_type,
                        },
                        {
                            "type": "text",
                            "text": "Please sign in to your Al Wafd portal for details.",
                        },
                    ],
                }
            ],
        },
    }

    try:

        response = requests.post(
            url,
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=30,
        )

        result = response.json()

        messages = result.get("messages") or []

        if response.ok and messages and messages[0].get("id"):

            frappe.db.set_value(
                "WhatsApp Delivery Log",
                log.name,
                {
                    "message_id": messages[0]["id"],
                    "status": "Submitted",
                    "sent_on": now_datetime(),
                },
            )

        else:

            error = result.get("error") or {}

            frappe.db.set_value(
                "WhatsApp Delivery Log",
                log.name,
                {
                    "status": "Failed",
                    "error_message": (
                        f"HTTP {response.status_code}; "
                        f"API error code: {error.get('code', 'Unknown')}"
                    ),
                },
            )

    except (requests.RequestException, ValueError):

        frappe.db.set_value(
            "WhatsApp Delivery Log",
            log.name,
            {
                "error_message": (
                    "Submission outcome uncertain. "
                    "Review before retrying."
                ),
            },
        )

    frappe.db.commit()


def dispatch_smart_alerts(alert_name=None):

    configuration = get_settings()

    if not configuration:
        return

    settings, token = configuration

    alerts = frappe.get_all(
        "Smart Alert",
        filters={
            "status": ["in", ["Pending", "Sent"]],
            "alert_type": ["in", [
                "Passport Expiry",
                "Visa Application Pending",
                "Missing Document",
                "Payment Due",
                "Booking Status Change",
                "Travel Departure",
            ]],
        },
        fields=[
            "name",
            "customer",
            "traveller_profile",
            "alert_type",
            "alert_key",
            "alert_date",
        ],
    )

    for alert in alerts:
        if alert_name and alert.name != alert_name:
            continue


        key = alert.alert_key or ""

        # Staff-only visa alerts must not reach clients.
        if key.startswith("visa_pending:") and ":staff:" in key:
            continue

        # Only the three-day pre-travel checklist.
        if alert.alert_type == "Travel Departure":
            if ":3:" not in key:
                continue

        # Older daily visa alerts must not generate
        # multiple notifications for the same application.
        if alert.alert_type == "Visa Application Pending":
            if str(alert.alert_date) != today():
                continue

        send_alert(alert, settings, token)

        if alert.alert_type == "Passport Expiry":

            from al_wafd.api.agent_notifications import (
                get_passport_alert_agents,
            )

            for agent in get_passport_alert_agents(alert):

                if not cint(agent.whatsapp_opt_in):
                    continue

                recipient = normalize_number(
                    agent.whatsapp_number
                )

                if recipient:

                    send_alert(
                        alert,
                        settings,
                        token,
                        recipient=recipient,
                    )
