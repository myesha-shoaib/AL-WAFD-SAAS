import hashlib
import hmac

import razorpay

from al_wafd.api.payment_gateways.amounts import to_minor_units


def get_client(config):

    return razorpay.Client(
        auth=(
            config["key_id"],
            config["key_secret"],
        )
    )


def create_checkout(transaction, config):

    client = get_client(config)

    amount = to_minor_units(
        transaction.amount,
        transaction.currency,
    )

    order = client.order.create({
        "amount": amount,
        "currency": transaction.currency.upper(),
        "receipt": transaction.name,
        "notes": {
            "transaction": transaction.name,
        },
    })

    return {
        "gateway_reference": order["id"],
        "order_id": order["id"],
        "key_id": config["key_id"],
        "amount": amount,
        "currency": transaction.currency.upper(),
        "gateway_provider": "Razorpay",
    }


def verify_webhook(payload, signature, config):

    expected = hmac.new(
        config["webhook_secret"].encode("utf-8"),
        payload,
        hashlib.sha256,
    ).hexdigest()

    return hmac.compare_digest(
        expected,
        signature or "",
    )


def verify_checkout_signature(
    order_id,
    payment_id,
    signature,
    config,
):

    client = get_client(config)

    client.utility.verify_payment_signature({
        "razorpay_order_id": order_id,
        "razorpay_payment_id": payment_id,
        "razorpay_signature": signature,
    })

    return True


def fetch_payment(payment_id, config):

    client = get_client(config)

    return client.payment.fetch(payment_id)


def fetch_order(order_id, config):

    client = get_client(config)

    return client.order.fetch(order_id)
