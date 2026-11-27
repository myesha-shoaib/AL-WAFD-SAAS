import frappe

from frappe.utils import cint


SUPPORTED_GATEWAYS = ("Stripe", "Razorpay")


def get_gateway_config(provider, *, allow_disabled=False):
    if provider not in SUPPORTED_GATEWAYS:
        frappe.throw("Unsupported payment gateway.")

    settings = frappe.get_single(
        "Al Wafd Payment Settings"
    )

    prefix = provider.lower()

    if not allow_disabled and not cint(settings.enabled):
        frappe.throw("Online payments are disabled.")

    if not allow_disabled and not cint(settings.get(f"{prefix}_enabled")):
        frappe.throw(f"{provider} is disabled.")

    environment = settings.get(
        f"{prefix}_environment"
    )

    if environment not in ("Sandbox", "Production"):
        frappe.throw("Invalid gateway environment.")

    if not settings.company:
        frappe.throw("Payment company is not configured.")

    account = settings.get(
        f"{prefix}_settlement_account"
    )

    mode = settings.get(
        f"{prefix}_mode_of_payment"
    )

    if not account or not mode:
        frappe.throw(
            f"{provider} accounting configuration is incomplete."
        )

    account_doc = frappe.get_doc("Account", account)

    if (
        account_doc.company != settings.company
        or account_doc.is_group
        or account_doc.disabled
        or account_doc.root_type != "Asset"
    ):
        frappe.throw("Invalid gateway clearing account.")

    config = {
        "provider": provider,
        "environment": environment,
        "company": settings.company,
        "settlement_account": account,
        "mode_of_payment": mode,
    }

    if provider == "Stripe":
        config.update({
            "publishable_key": settings.stripe_publishable_key,
            "secret_key": settings.get_password(
                "stripe_secret_key"
            ),
            "webhook_secret": settings.get_password(
                "stripe_webhook_secret"
            ),
        })

        expected = (
            "test" if environment == "Sandbox" else "live"
        )

        if not config["secret_key"].startswith(
            f"sk_{expected}_"
        ):
            frappe.throw("Stripe key environment mismatch.")

        if not (config["publishable_key"] or "").startswith(
            f"pk_{expected}_"
        ):
            frappe.throw("Stripe publishable key mismatch.")

    elif provider == "Razorpay":
        config.update({
            "key_id": settings.razorpay_key_id,
            "key_secret": settings.get_password(
                "razorpay_key_secret"
            ),
            "webhook_secret": settings.get_password(
                "razorpay_webhook_secret"
            ),
        })

        expected = (
            "test" if environment == "Sandbox" else "live"
        )

        if not (config["key_id"] or "").startswith(
            f"rzp_{expected}_"
        ):
            frappe.throw("Razorpay key environment mismatch.")

    if not config["webhook_secret"]:
        frappe.throw("Webhook secret is not configured.")

    return config
