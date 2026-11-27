
import hashlib
import hmac
import json

from datetime import datetime, timezone

import frappe

from werkzeug.wrappers import Response
from frappe.utils import now_datetime


def get_secret(settings, field):

    return settings.get_password(
        field,
        raise_exception=False,
    ) or ""


def verify_signature(raw_body, signature, secret):

    if not signature or not secret:
        return False

    expected = "sha256=" + hmac.new(
        secret.encode("utf-8"),
        raw_body,
        hashlib.sha256,
    ).hexdigest()

    return hmac.compare_digest(
        expected,
        signature,
    )


def update_delivery_status(event):

    message_id = event.get("id")

    incoming_status = event.get("status")

    status_map = {
        "sent": "Sent",
        "delivered": "Delivered",
        "read": "Read",
        "failed": "Failed",
    }

    new_status = status_map.get(incoming_status)

    if not message_id or not new_status:
        return

    log = frappe.db.get_value(
        "WhatsApp Delivery Log",
        {"message_id": message_id},
        ["name", "status"],
        as_dict=True,
    )

    if not log:
        return

    status_rank = {
        "Pending": 0,
        "Submitted": 1,
        "Sent": 2,
        "Delivered": 3,
        "Read": 4,
    }

    if log.status == new_status:
        return

    if new_status == "Failed":

        if log.status in ("Delivered", "Read"):
            return

    elif status_rank.get(new_status, -1) < status_rank.get(
        log.status, -1
    ):
        return

    try:

        timestamp = datetime.fromtimestamp(
            int(event.get("timestamp")),
            tz=timezone.utc,
        )

        from zoneinfo import ZoneInfo
        from frappe.utils import get_system_timezone

        timestamp = timestamp.astimezone(
            ZoneInfo(get_system_timezone())
        ).replace(tzinfo=None)

    except (TypeError, ValueError, OverflowError, OSError):

        timestamp = now_datetime()

    values = {
        "status": new_status,
    }

    if new_status == "Delivered":

        values["delivered_on"] = timestamp

    elif new_status == "Read":

        values["read_on"] = timestamp

    elif new_status == "Failed":

        errors = event.get("errors") or []

        codes = [
            str(error.get("code", "Unknown"))
            for error in errors
        ]

        values["error_message"] = (
            "WhatsApp delivery failed. Codes: "
            + ", ".join(codes)
        )

    frappe.db.set_value(
        "WhatsApp Delivery Log",
        log.name,
        values,
    )


@frappe.whitelist(
    allow_guest=True,
    methods=["GET", "POST"],
)
def webhook(**kwargs):

    settings = frappe.get_single(
        "Al Wafd WhatsApp Settings"
    )

    request = frappe.request

    if request.method == "GET":

        mode = request.args.get("hub.mode", "")

        supplied_token = request.args.get(
            "hub.verify_token", ""
        )

        challenge = request.args.get(
            "hub.challenge", ""
        )

        expected_token = get_secret(
            settings,
            "webhook_verify_token",
        )

        if (
            mode == "subscribe"
            and expected_token
            and hmac.compare_digest(
                supplied_token.encode("utf-8"),
                expected_token.encode("utf-8"),
            )
        ):

            return Response(
                challenge,
                status=200,
                content_type="text/plain",
            )

        return Response(
            "Forbidden",
            status=403,
        )

    raw_body = request.get_data()

    signature = request.headers.get(
        "X-Hub-Signature-256", ""
    )

    app_secret = get_secret(
        settings,
        "app_secret",
    )

    if not verify_signature(
        raw_body,
        signature,
        app_secret,
    ):

        return Response(
            "Invalid signature",
            status=403,
        )

    try:

        payload = json.loads(raw_body)

    except (ValueError, TypeError):

        return Response(
            "Invalid payload",
            status=400,
        )

    if not isinstance(payload, dict):

        return Response(
            "Invalid payload",
            status=400,
        )

    if payload.get("object") != "whatsapp_business_account":

        return Response("Ignored", status=200)

    if not settings.business_account_id or not settings.phone_number_id:

        return Response("Not configured", status=503)

    for entry in payload.get("entry", []):

        if str(entry.get("id")) != str(
            settings.business_account_id
        ):
            continue

        for change in entry.get("changes", []):

            if change.get("field") != "messages":
                continue

            value = change.get("value") or {}

            metadata = value.get("metadata") or {}

            if str(metadata.get("phone_number_id")) != str(
                settings.phone_number_id
            ):
                continue

            for event in value.get("statuses", []):

                update_delivery_status(event)

    return Response(
        "EVENT_RECEIVED",
        status=200,
        content_type="text/plain",
    )
