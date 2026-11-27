import frappe

from frappe.utils import now_datetime

from al_wafd.api.payment_gateways.config import (
    get_gateway_config,
)

from al_wafd.api.payment_gateways.verification import (
    verify_gateway_payment,
)


TRANSACTION_DOCTYPE = "Al Wafd Payment Transaction"


def process_verified_payment(
    provider,
    gateway_reference,
    payment_id=None,
):

    config = get_gateway_config(provider, allow_disabled=True)

    matches = frappe.get_all(
        TRANSACTION_DOCTYPE,
        filters={
            "gateway_provider": provider,
            "gateway_reference": gateway_reference,
            "environment": config["environment"],
        },
        pluck="name",
        limit_page_length=2,
    )

    if len(matches) != 1:
        frappe.throw("Payment transaction reference is invalid.")

    transaction_name = matches[0]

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
        TRANSACTION_DOCTYPE,
        transaction_name,
        for_update=True,
    )

    if (
        transaction.gateway_provider != provider
        or transaction.gateway_reference != gateway_reference
        or transaction.environment != config["environment"]
        or transaction.company != config["company"]
    ):
        frappe.throw("Payment transaction details mismatch.")

    if transaction.status == "Completed":

        if payment_id and payment_id != transaction.gateway_payment_id:
            frappe.throw("Completed payment reference mismatch.")

        return {
            "transaction": transaction.name,
            "status": transaction.status,
        }

    if transaction.status not in (
        "Checkout Created",
        "Pending",
        "Verified",
        "Awaiting Staff Approval",
    ):
        frappe.throw(
            "Transaction requires manual review."
        )

    verified = verify_gateway_payment(
        transaction,
        config,
        payment_id=payment_id,
    )

    if transaction.gateway_payment_id:
        if transaction.gateway_payment_id != verified["payment_id"]:
            frappe.throw("Existing payment reference mismatch.")

    duplicate = frappe.db.exists(
        TRANSACTION_DOCTYPE,
        {
            "gateway_payment_key": verified["gateway_payment_key"],
            "name": ["!=", transaction.name],
        },
    )

    if duplicate:
        frappe.throw(
            "Gateway payment is already registered."
        )

    if transaction.status == "Awaiting Staff Approval":
        return {
            "transaction": transaction.name,
            "status": transaction.status,
        }

    transaction.gateway_payment_id = verified["payment_id"]
    transaction.gateway_payment_key = verified["gateway_payment_key"]
    transaction.verified_on = now_datetime()
    transaction.status = "Awaiting Staff Approval"

    transaction.save(ignore_permissions=True)

    return {
        "transaction": transaction.name,
        "status": transaction.status,
    }
