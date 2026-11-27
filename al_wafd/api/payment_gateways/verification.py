import frappe

from al_wafd.api.payment_gateways import (
    stripe_gateway,
    razorpay_gateway,
)

from al_wafd.api.payment_gateways.amounts import (
    to_minor_units,
)


def require(condition, message):
    if not condition:
        frappe.throw(message)


def verify_stripe_payment(transaction, config):

    session = stripe_gateway.fetch_checkout(
        transaction.gateway_reference,
        config,
    )

    expected_amount = to_minor_units(
        transaction.amount,
        transaction.currency,
    )

    require(
        session.id == transaction.gateway_reference,
        "Stripe session mismatch.",
    )

    require(
        session.client_reference_id == transaction.name,
        "Stripe transaction reference mismatch.",
    )

    require(
        session.payment_status == "paid",
        "Stripe payment is not paid.",
    )

    require(
        session.status == "complete",
        "Stripe checkout is incomplete.",
    )

    require(
        session.amount_total == expected_amount,
        "Stripe payment amount mismatch.",
    )

    require(
        session.currency.upper() == transaction.currency.upper(),
        "Stripe currency mismatch.",
    )

    require(
        bool(session.livemode) ==
        (transaction.environment == "Production"),
        "Stripe environment mismatch.",
    )

    require(
        bool(session.payment_intent),
        "Stripe payment intent is missing.",
    )

    payment = stripe_gateway.fetch_payment(
        session.payment_intent,
        config,
    )

    require(
        payment.status == "succeeded",
        "Stripe payment has not succeeded.",
    )

    require(
        payment.amount_received == expected_amount,
        "Stripe received amount mismatch.",
    )

    require(
        payment.currency.upper() == transaction.currency.upper(),
        "Stripe payment currency mismatch.",
    )

    require(
        payment.metadata.get("transaction") == transaction.name,
        "Stripe payment metadata mismatch.",
    )

    require(
        bool(payment.livemode) ==
        (transaction.environment == "Production"),
        "Stripe payment environment mismatch.",
    )

    require(
        payment.amount == expected_amount,
        "Stripe authorized amount mismatch.",
    )

    require(
        bool(payment.latest_charge),
        "Stripe charge reference is missing.",
    )

    import stripe

    client = stripe.StripeClient(
        config["secret_key"],
        max_network_retries=2,
    )

    charge = client.v1.charges.retrieve(
        payment.latest_charge
    )

    require(
        charge.payment_intent == payment.id,
        "Stripe charge reference mismatch.",
    )

    require(
        charge.paid and charge.captured,
        "Stripe charge is not captured.",
    )

    require(
        not charge.refunded
        and charge.amount_refunded == 0,
        "Stripe charge has been refunded.",
    )

    require(
        not charge.disputed,
        "Stripe charge is disputed.",
    )

    require(
        charge.amount == expected_amount
        and charge.amount_captured == expected_amount,
        "Stripe captured amount mismatch.",
    )

    require(
        charge.currency.upper() == transaction.currency.upper(),
        "Stripe charge currency mismatch.",
    )

    return {
        "payment_id": payment.id,
        "gateway_payment_key": f"Stripe:{payment.id}",
        "amount": transaction.amount,
        "currency": transaction.currency,
    }


def verify_razorpay_payment(
    transaction,
    payment_id,
    config,
):

    expected_amount = to_minor_units(
        transaction.amount,
        transaction.currency,
    )

    order = razorpay_gateway.fetch_order(
        transaction.gateway_reference,
        config,
    )

    payment = razorpay_gateway.fetch_payment(
        payment_id,
        config,
    )

    require(
        order.get("id") == transaction.gateway_reference,
        "Razorpay order mismatch.",
    )

    require(
        order.get("receipt") == transaction.name,
        "Razorpay transaction reference mismatch.",
    )

    require(
        order.get("status") == "paid",
        "Razorpay order is not paid.",
    )

    require(
        order.get("amount") == expected_amount,
        "Razorpay order amount mismatch.",
    )

    require(
        order.get("currency", "").upper() ==
        transaction.currency.upper(),
        "Razorpay order currency mismatch.",
    )

    require(
        payment.get("id") == payment_id,
        "Razorpay payment ID mismatch.",
    )

    require(
        payment.get("order_id") == transaction.gateway_reference,
        "Razorpay payment order mismatch.",
    )

    require(
        payment.get("status") == "captured",
        "Razorpay payment is not captured.",
    )

    require(
        payment.get("amount") == expected_amount,
        "Razorpay payment amount mismatch.",
    )

    require(
        payment.get("currency", "").upper() ==
        transaction.currency.upper(),
        "Razorpay payment currency mismatch.",
    )

    require(
        not payment.get("amount_refunded"),
        "Razorpay payment has been refunded.",
    )

    require(
        payment.get("captured") is True,
        "Razorpay capture confirmation missing.",
    )

    require(
        order.get("amount_paid") == expected_amount
        and order.get("amount_due") == 0,
        "Razorpay paid amount mismatch.",
    )

    require(
        (order.get("notes") or {}).get("transaction")
        == transaction.name,
        "Razorpay transaction metadata mismatch.",
    )

    return {
        "payment_id": payment["id"],
        "gateway_payment_key": f"Razorpay:{payment['id']}",
        "amount": transaction.amount,
        "currency": transaction.currency,
    }


def verify_gateway_payment(
    transaction,
    config,
    payment_id=None,
):

    require(
        transaction.gateway_provider == config["provider"],
        "Payment gateway mismatch.",
    )

    require(
        transaction.environment == config["environment"],
        "Payment environment mismatch.",
    )

    require(
        transaction.company == config["company"],
        "Payment company mismatch.",
    )

    require(
        bool(transaction.gateway_reference),
        "Gateway reference is missing.",
    )

    if transaction.gateway_provider == "Stripe":
        return verify_stripe_payment(
            transaction,
            config,
        )

    if transaction.gateway_provider == "Razorpay":
        require(
            bool(payment_id),
            "Razorpay payment ID is required.",
        )

        return verify_razorpay_payment(
            transaction,
            payment_id,
            config,
        )

    frappe.throw("Unsupported payment gateway.")
