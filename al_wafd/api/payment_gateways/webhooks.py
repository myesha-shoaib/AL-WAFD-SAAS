import json

import frappe

from al_wafd.api.payment_gateways import (
    stripe_gateway,
    razorpay_gateway,
)

from al_wafd.api.payment_gateways.config import (
    get_gateway_config,
)

from al_wafd.api.payment_gateways.processing import (
    process_verified_payment,
)


def get_payload():
    payload = frappe.request.get_data()

    if not payload or len(payload) > 1024 * 1024:
        frappe.throw("Invalid webhook payload.")

    return payload


def reject_webhook():
    frappe.local.response["http_status_code"] = 400
    return {"received": False}


@frappe.whitelist(allow_guest=True, methods=["POST"])
def stripe_webhook():

    config = get_gateway_config("Stripe", allow_disabled=True)

    payload = get_payload()

    signature = frappe.request.headers.get(
        "Stripe-Signature", ""
    )

    try:
        event = stripe_gateway.verify_webhook(
            payload,
            signature,
            config,
        )
    except Exception:
        return reject_webhook()

    if bool(event.livemode) != (
        config["environment"] == "Production"
    ):
        return reject_webhook()

    if event.type not in (
        "checkout.session.completed",
        "checkout.session.async_payment_succeeded",
    ):
        return {"received": True, "ignored": True}

    session = event.data.object

    if session.payment_status != "paid":
        return {"received": True, "pending": True}

    process_verified_payment(
        "Stripe",
        session.id,
    )

    return {"received": True}


@frappe.whitelist(allow_guest=True, methods=["POST"])
def razorpay_webhook():

    config = get_gateway_config("Razorpay", allow_disabled=True)

    payload = get_payload()

    signature = frappe.request.headers.get(
        "X-Razorpay-Signature", ""
    )

    if not razorpay_gateway.verify_webhook(
        payload,
        signature,
        config,
    ):
        return reject_webhook()

    try:
        event = json.loads(payload)
    except (ValueError, TypeError):
        return reject_webhook()

    if event.get("event") != "payment.captured":
        return {"received": True, "ignored": True}

    payment = (
        event.get("payload", {})
        .get("payment", {})
        .get("entity", {})
    )

    order_id = payment.get("order_id")
    payment_id = payment.get("id")

    if not order_id or not payment_id:
        return reject_webhook()

    process_verified_payment(
        "Razorpay",
        order_id,
        payment_id,
    )

    return {"received": True}
