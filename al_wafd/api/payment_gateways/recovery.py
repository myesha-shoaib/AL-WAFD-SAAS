import frappe

from frappe.utils import now_datetime

from al_wafd.api.payment_gateways.accounting import (
    require_accounting_staff,
)

from al_wafd.api.payment_gateways.config import (
    get_gateway_config,
)

from al_wafd.api.payment_gateways.verification import (
    verify_gateway_payment,
)

from al_wafd.api.payment_gateways import (
    stripe_gateway,
    razorpay_gateway,
)

from al_wafd.api.payment_gateways.amounts import (
    to_minor_units,
)


DT = "Al Wafd Payment Transaction"


def require(condition, message):
    if not condition:
        frappe.throw(message)


def get_locked_transaction(transaction_name):

    require_accounting_staff()

    transaction = frappe.get_doc(
        DT,
        transaction_name,
        for_update=True,
    )

    transaction.check_permission("read")

    frappe.get_doc(
        "Sales Invoice",
        transaction.sales_invoice,
    ).check_permission("read")

    return transaction


def recovery_config(transaction):

    config = get_gateway_config(
        transaction.gateway_provider,
        allow_disabled=True,
    )

    require(
        config["environment"] == transaction.environment,
        "Gateway environment mismatch.",
    )

    require(
        config["company"] == transaction.company,
        "Gateway company mismatch.",
    )

    return config


@frappe.whitelist(methods=["POST"])
def recover_gateway_payment(
    transaction_name,
    gateway_reference=None,
    payment_id=None,
):

    transaction = get_locked_transaction(transaction_name)

    require(
        transaction.status in (
            "Requires Review",
            "Checkout Created",
            "Pending",
            "Verified",
            "Awaiting Staff Approval",
        ),
        "Transaction is not eligible for recovery.",
    )

    require(
        not transaction.payment_entry,
        "Existing Payment Entry requires manual accounting review.",
    )

    require(
        transaction.checkout_authorized_by
        and transaction.checkout_authorized_on,
        "Staff checkout authorization is missing.",
    )

    reference = str(
        gateway_reference
        or transaction.gateway_reference
        or ""
    ).strip()

    require(
        reference and len(reference) <= 200,
        "Valid gateway reference is required.",
    )

    require(
        not transaction.gateway_reference
        or transaction.gateway_reference == reference,
        "Existing gateway reference cannot be replaced.",
    )

    config = recovery_config(transaction)

    transaction.gateway_reference = reference

    verified = verify_gateway_payment(
        transaction,
        config,
        payment_id=payment_id or transaction.gateway_payment_id,
    )

    require(
        not transaction.gateway_payment_id
        or transaction.gateway_payment_id == verified["payment_id"],
        "Existing payment reference mismatch.",
    )

    require(
        not frappe.db.exists(
            DT,
            {
                "gateway_payment_key": verified["gateway_payment_key"],
                "name": ["!=", transaction.name],
            },
        ),
        "Gateway payment is already registered.",
    )

    transaction.gateway_payment_id = verified["payment_id"]
    transaction.gateway_payment_key = verified["gateway_payment_key"]
    transaction.verified_on = now_datetime()
    transaction.status = "Awaiting Staff Approval"
    transaction.error_message = None

    transaction.save(ignore_permissions=True)

    transaction.add_comment(
        "Info",
        text="Gateway payment recovered and verified by accounting staff.",
    )

    return {
        "transaction": transaction.name,
        "status": transaction.status,
    }


@frappe.whitelist(methods=["POST"])
def cancel_unstarted_request(transaction_name):

    transaction = get_locked_transaction(transaction_name)

    require(
        transaction.status == "Initiated",
        "Only unstarted requests can be cancelled.",
    )

    require(
        not transaction.gateway_reference
        and not transaction.gateway_payment_id
        and not transaction.gateway_payment_key
        and not transaction.payment_entry,
        "Gateway activity exists. Reconciliation is required.",
    )

    transaction.status = "Cancelled"
    transaction.save(ignore_permissions=True)

    transaction.add_comment(
        "Info",
        text="Unstarted payment request cancelled by accounting staff.",
    )

    return {
        "transaction": transaction.name,
        "status": transaction.status,
    }


@frappe.whitelist(methods=["POST"])
def complete_sandbox_payment(transaction_name):

    transaction = get_locked_transaction(transaction_name)

    require(
        transaction.environment == "Sandbox",
        "Only sandbox transactions can use this action.",
    )

    require(
        transaction.status == "Awaiting Staff Approval",
        "Verified sandbox payment is required.",
    )

    require(
        not transaction.payment_entry,
        "Sandbox payment must not have a Payment Entry.",
    )

    config = recovery_config(transaction)

    verified = verify_gateway_payment(
        transaction,
        config,
        payment_id=transaction.gateway_payment_id,
    )

    require(
        verified["gateway_payment_key"]
        == transaction.gateway_payment_key,
        "Payment verification mismatch.",
    )

    transaction.status = "Completed"
    transaction.approved_by = frappe.session.user
    transaction.approved_on = now_datetime()
    transaction.completed_on = now_datetime()

    transaction.save(ignore_permissions=True)

    transaction.add_comment(
        "Info",
        text="Sandbox payment completed without accounting entries.",
    )

    return {
        "transaction": transaction.name,
        "status": transaction.status,
        "accounting_entry_created": False,
    }


@frappe.whitelist(methods=["POST"])
def close_expired_checkout(transaction_name):

    transaction = get_locked_transaction(transaction_name)

    require(
        transaction.gateway_provider == "Stripe",
        "Automatic expiry verification is supported for Stripe only.",
    )

    require(
        transaction.status in (
            "Checkout Created",
            "Pending",
            "Requires Review",
        ),
        "Checkout is not eligible for expiry.",
    )

    require(
        transaction.gateway_reference
        and not transaction.gateway_payment_id
        and not transaction.gateway_payment_key
        and not transaction.payment_entry,
        "Transaction requires manual reconciliation.",
    )

    config = recovery_config(transaction)

    session = stripe_gateway.fetch_checkout(
        transaction.gateway_reference,
        config,
    )

    require(
        session.id == transaction.gateway_reference
        and session.client_reference_id == transaction.name,
        "Stripe reference mismatch.",
    )

    require(
        session.amount_total == to_minor_units(
            transaction.amount,
            transaction.currency,
        )
        and session.currency.upper() == transaction.currency.upper(),
        "Checkout amount or currency mismatch.",
    )

    require(
        bool(session.livemode)
        == (transaction.environment == "Production"),
        "Checkout environment mismatch.",
    )

    require(
        session.status == "expired"
        and session.payment_status == "unpaid"
        and not session.payment_intent,
        "Checkout is not confirmed expired without payment activity.",
    )

    transaction.status = "Expired"
    transaction.save(ignore_permissions=True)

    transaction.add_comment(
        "Info",
        text="Stripe checkout expiry verified by accounting staff.",
    )

    return {
        "transaction": transaction.name,
        "status": transaction.status,
    }
