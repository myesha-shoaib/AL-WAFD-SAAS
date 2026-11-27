import hashlib

import frappe

from frappe.utils import now_datetime

from al_wafd.api.client_portal import (
    get_logged_in_customer,
)

from al_wafd.api.online_payment import (
    get_eligible_invoice,
)

from al_wafd.api.payment_gateways.config import (
    get_gateway_config,
)

from al_wafd.api.payment_gateways.accounting import (
    require_accounting_staff,
)

from al_wafd.api.payment_gateways.amounts import (
    to_minor_units,
)


DT = "Al Wafd Payment Transaction"

ACTIVE_STATUSES = [
    "Initiated",
    "Checkout Created",
    "Pending",
    "Verified",
    "Awaiting Staff Approval",
    "Requires Review",
]


@frappe.whitelist(methods=["POST"])
def request_payment(invoice_name, provider, request_id):

    customer = get_logged_in_customer()
    config = get_gateway_config(provider)

    request_id = str(request_id or "").strip()

    if not request_id or len(request_id) > 140:
        frappe.throw("Invalid request identifier.")

    invoice = get_eligible_invoice(
        invoice_name,
        customer,
        lock=True,
    )

    if invoice.company != config["company"]:
        frappe.throw("Payment company mismatch.")

    to_minor_units(
        invoice.outstanding_amount,
        invoice.currency,
    )

    key = hashlib.sha256(
        f"{customer}:{invoice.name}:{provider}:{request_id}".encode()
    ).hexdigest()

    existing = frappe.db.sql(
        """
        SELECT name, status
        FROM `tabAl Wafd Payment Transaction`
        WHERE customer = %s
        AND idempotency_key = %s
        FOR UPDATE
        """,
        (customer, key),
        as_dict=True,
    )

    if existing:
        return {
            "transaction": existing[0].name,
            "status": existing[0].status,
        }

    placeholders = ", ".join(
        ["%s"] * len(ACTIVE_STATUSES)
    )

    active = frappe.db.sql(
        f"""
        SELECT name
        FROM `tabAl Wafd Payment Transaction`
        WHERE sales_invoice = %s
        AND status IN ({placeholders})
        FOR UPDATE
        """,
        (invoice.name, *ACTIVE_STATUSES),
    )

    if active:
        frappe.throw(
            "An active payment request already exists."
        )

    transaction = frappe.get_doc({
        "doctype": DT,
        "customer": customer,
        "travel_booking": invoice.custom_travel_booking,
        "sales_invoice": invoice.name,
        "company": invoice.company,
        "currency": invoice.currency,
        "amount": invoice.outstanding_amount,
        "status": "Initiated",
        "requested_by": frappe.session.user,
        "requested_on": now_datetime(),
        "gateway_provider": provider,
        "environment": config["environment"],
        "idempotency_key": key,
    })

    transaction.insert(ignore_permissions=True)

    return {
        "transaction": transaction.name,
        "status": transaction.status,
        "message": "Payment request submitted for staff authorization.",
    }


@frappe.whitelist(methods=["POST"])
def authorize_checkout(transaction_name):

    require_accounting_staff()

    transaction = frappe.get_doc(
        DT,
        transaction_name,
    )

    transaction.check_permission("read")

    invoice = get_eligible_invoice(
        transaction.sales_invoice,
        transaction.customer,
        lock=True,
    )

    frappe.get_doc(
        "Sales Invoice",
        invoice.name,
    ).check_permission("read")

    frappe.db.sql(
        """
        SELECT name
        FROM `tabAl Wafd Payment Transaction`
        WHERE name = %s
        FOR UPDATE
        """,
        (transaction_name,),
    )

    transaction = frappe.get_doc(
        transaction.doctype,
        transaction.name,
        for_update=True,
    )

    if transaction.status != "Initiated":
        frappe.throw("Payment cannot be authorized.")

    config = get_gateway_config(
        transaction.gateway_provider
    )

    if (
        transaction.sales_invoice != invoice.name
        or transaction.customer != invoice.customer
        or transaction.company != invoice.company
        or transaction.company != config["company"]
        or transaction.currency != invoice.currency
        or transaction.travel_booking
        != invoice.custom_travel_booking
        or transaction.environment != config["environment"]
    ):
        frappe.throw("Payment details mismatch.")

    if to_minor_units(
        transaction.amount,
        transaction.currency,
    ) != to_minor_units(
        invoice.outstanding_amount,
        invoice.currency,
    ):
        frappe.throw("Invoice outstanding has changed.")

    if not transaction.checkout_authorized_by:
        transaction.checkout_authorized_by = frappe.session.user
        transaction.checkout_authorized_on = now_datetime()

        transaction.save(ignore_permissions=True)

    return {
        "transaction": transaction.name,
        "authorized": True,
    }


@frappe.whitelist(methods=["POST"])
def start_checkout(transaction_name):

    from al_wafd.api.payment_gateways import (
        stripe_gateway,
        razorpay_gateway,
    )

    customer = get_logged_in_customer()

    transaction = frappe.get_doc(DT, transaction_name)

    if transaction.customer != customer:
        frappe.throw("Access denied.", frappe.PermissionError)

    invoice = get_eligible_invoice(
        transaction.sales_invoice,
        customer,
        lock=True,
    )

    frappe.db.sql(
        """
        SELECT name
        FROM `tabAl Wafd Payment Transaction`
        WHERE name = %s
        FOR UPDATE
        """,
        (transaction_name,),
    )

    transaction = frappe.get_doc(
        transaction.doctype,
        transaction.name,
        for_update=True,
    )

    config = get_gateway_config(
        transaction.gateway_provider
    )

    if (
        transaction.customer != customer
        or transaction.sales_invoice != invoice.name
        or transaction.company != config["company"]
        or transaction.company != invoice.company
        or transaction.currency != invoice.currency
        or transaction.travel_booking != invoice.custom_travel_booking
        or transaction.environment != config["environment"]
    ):
        frappe.throw("Payment details mismatch.")

    if (
        not transaction.checkout_authorized_by
        or not transaction.checkout_authorized_on
    ):
        frappe.throw("Staff authorization is required.")

    if to_minor_units(
        transaction.amount,
        transaction.currency,
    ) != to_minor_units(
        invoice.outstanding_amount,
        invoice.currency,
    ):
        frappe.throw("Invoice outstanding has changed.")

    if transaction.status == "Checkout Created":

        if not transaction.gateway_reference:
            frappe.throw("Checkout requires reconciliation.")

        if transaction.gateway_provider == "Stripe":

            session = stripe_gateway.fetch_checkout(
                transaction.gateway_reference,
                config,
            )

            if session.status != "open":
                frappe.throw("Checkout is no longer available.")

            return {
                "provider": "Stripe",
                "transaction": transaction.name,
                "checkout_url": session.url,
            }

        if transaction.gateway_provider == "Razorpay":

            order = razorpay_gateway.fetch_order(
                transaction.gateway_reference,
                config,
            )

            if order.get("status") != "created":
                frappe.throw("Order requires payment verification.")

            return {
                "provider": "Razorpay",
                "transaction": transaction.name,
                "order_id": order["id"],
                "key_id": config["key_id"],
                "amount": to_minor_units(
                    transaction.amount,
                    transaction.currency,
                ),
                "currency": transaction.currency,
            }

    if transaction.status != "Initiated":
        frappe.throw("Payment cannot be initiated.")

    if transaction.gateway_reference:
        frappe.throw("Existing checkout requires review.")

    base_url = frappe.conf.get("al_wafd_portal_url")

    if transaction.gateway_provider == "Stripe":
        if not base_url or not base_url.startswith("https://"):
            frappe.throw("Secure portal URL is not configured.")

    # Persist an in-progress state before the external request.
    # An ambiguous gateway failure must never create another order.
    transaction.status = "Requires Review"
    transaction.save(ignore_permissions=True)
    frappe.db.commit()

    try:

        if transaction.gateway_provider == "Stripe":

            result = stripe_gateway.create_checkout(
                transaction,
                config,
                success_url=base_url.rstrip("/") + "/client/payments",
                cancel_url=base_url.rstrip("/") + "/client/payments",
            )

        elif transaction.gateway_provider == "Razorpay":

            result = razorpay_gateway.create_checkout(
                transaction,
                config,
            )

        else:
            frappe.throw("Unsupported gateway.")

        transaction.gateway_reference = result["gateway_reference"]
        transaction.checkout_url = result.get("checkout_url")
        transaction.status = "Checkout Created"

        transaction.save(ignore_permissions=True)

    except Exception:
        frappe.db.rollback()
        frappe.throw(
            "Checkout could not be confirmed. "
            "Please contact staff for reconciliation."
        )

    return {
        **result,
        "provider": transaction.gateway_provider,
        "transaction": transaction.name,
    }
