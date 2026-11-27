import stripe

from al_wafd.api.payment_gateways.amounts import to_minor_units


def create_checkout(transaction, config, success_url, cancel_url):

    client = stripe.StripeClient(
        config["secret_key"],
        max_network_retries=2,
    )

    session = client.v1.checkout.sessions.create(
        {
            "mode": "payment",
            "client_reference_id": transaction.name,
            "success_url": success_url,
            "cancel_url": cancel_url,
            "line_items": [
                {
                    "price_data": {
                        "currency": transaction.currency.lower(),
                        "unit_amount": to_minor_units(
                            transaction.amount,
                            transaction.currency,
                        ),
                        "product_data": {
                            "name": "Al Wafd Travel Payment",
                        },
                    },
                    "quantity": 1,
                }
            ],
            "metadata": {
                "transaction": transaction.name,
            },
            "payment_intent_data": {
                "metadata": {
                    "transaction": transaction.name,
                }
            },
        },
        options={
            "idempotency_key": transaction.idempotency_key,
        },
    )

    return {
        "gateway_reference": session.id,
        "checkout_url": session.url,
        "gateway_provider": "Stripe",
    }


def verify_webhook(payload, signature, config):

    return stripe.Webhook.construct_event(
        payload,
        signature,
        config["webhook_secret"],
        tolerance=300,
    )


def fetch_checkout(reference, config):

    client = stripe.StripeClient(
        config["secret_key"],
        max_network_retries=2,
    )

    return client.v1.checkout.sessions.retrieve(
        reference
    )


def fetch_payment(payment_id, config):

    client = stripe.StripeClient(
        config["secret_key"],
        max_network_retries=2,
    )

    return client.v1.payment_intents.retrieve(
        payment_id
    )
