import frappe

from frappe.utils import cint, now_datetime, getdate

from erpnext.accounts.doctype.payment_entry.payment_entry import (
    get_payment_entry,
)

from al_wafd.api.payment_gateways.config import (
    get_gateway_config,
)

from al_wafd.api.payment_gateways.verification import (
    verify_gateway_payment,
)

from al_wafd.api.payment_gateways.amounts import (
    to_minor_units,
)


TRANSACTION_DOCTYPE = "Al Wafd Payment Transaction"


def require(condition, message):
    if not condition:
        frappe.throw(message)


def require_accounting_staff():

    user = frappe.get_doc("User", frappe.session.user)

    if (
        not cint(user.enabled)
        or user.user_type != "System User"
        or not set(frappe.get_roles()).intersection(
            {"System Manager", "Accounts Manager"}
        )
    ):
        frappe.throw(
            "Accounting staff access required.",
            frappe.PermissionError,
        )

    frappe.has_permission(
        "Payment Entry",
        ptype="create",
        throw=True,
    )


@frappe.whitelist(methods=["POST"])
def approve_payment(transaction_name):

    require_accounting_staff()

    transaction = frappe.get_doc(
        TRANSACTION_DOCTYPE,
        transaction_name,
    )

    transaction.check_permission("read")

    invoice_name = transaction.sales_invoice

    frappe.db.sql(
        """
        SELECT name FROM `tabSales Invoice`
        WHERE name = %s FOR UPDATE
        """,
        (invoice_name,),
    )

    frappe.db.sql(
        """
        SELECT name
        FROM `tabAl Wafd Payment Transaction`
        WHERE name = %s FOR UPDATE
        """,
        (transaction_name,),
    )

    transaction = frappe.get_doc(
        transaction.doctype,
        transaction.name,
        for_update=True,
    )

    require(
        transaction.sales_invoice == invoice_name,
        "Invoice reference changed.",
    )

    if transaction.status == "Completed":

        require(
            transaction.payment_entry
            and frappe.db.get_value(
                "Payment Entry",
                transaction.payment_entry,
                "docstatus",
            ) == 1,
            "Completed payment requires reconciliation.",
        )

        return {
            "status": "Completed",
            "payment_entry": transaction.payment_entry,
        }

    require(
        transaction.status == "Awaiting Staff Approval",
        "Payment is not awaiting approval.",
    )

    require(
        transaction.environment == "Production",
        "Sandbox payments cannot create accounting entries.",
    )

    require(
        transaction.verified_on
        and transaction.gateway_payment_id
        and transaction.gateway_payment_key,
        "Payment verification is incomplete.",
    )

    require(
        not transaction.payment_entry,
        "Payment Entry already exists.",
    )

    config = get_gateway_config(
        transaction.gateway_provider,
        allow_disabled=True,
    )

    verified = verify_gateway_payment(
        transaction,
        config,
        payment_id=transaction.gateway_payment_id,
    )

    require(
        verified["payment_id"] == transaction.gateway_payment_id
        and verified["gateway_payment_key"]
        == transaction.gateway_payment_key,
        "Verified payment reference mismatch.",
    )

    invoice = frappe.get_doc(
        "Sales Invoice",
        invoice_name,
        for_update=True,
    )

    invoice.check_permission("read")

    require(
        invoice.docstatus == 1
        and not invoice.is_return,
        "Invalid Sales Invoice.",
    )

    require(
        invoice.customer == transaction.customer
        and invoice.company == transaction.company
        and invoice.currency == transaction.currency
        and invoice.custom_travel_booking
        == transaction.travel_booking,
        "Invoice details mismatch.",
    )

    booking = frappe.get_doc(
        "Travel Booking",
        transaction.travel_booking,
    )

    booking.check_permission("read")

    require(
        booking.customer == transaction.customer
        and booking.booking_status != "Cancelled",
        "Booking requires manual reconciliation.",
    )

    amount = to_minor_units(
        transaction.amount,
        transaction.currency,
    )

    require(
        invoice.outstanding_amount > 0
        and to_minor_units(
            invoice.outstanding_amount,
            invoice.currency,
        ) == amount,
        "Invoice outstanding changed. Reconciliation required.",
    )

    for account_name in (
        invoice.debit_to,
        config["settlement_account"],
    ):

        account = frappe.get_doc(
            "Account",
            account_name,
        )

        account.check_permission("read")

        require(
            account.company == invoice.company
            and account.account_currency == invoice.currency
            and not account.is_group
            and not account.disabled,
            "Account or currency configuration mismatch.",
        )

    require(
        invoice.debit_to != config["settlement_account"],
        "Invalid settlement account.",
    )

    payment = get_payment_entry(
        "Sales Invoice",
        invoice.name,
        bank_account=config["settlement_account"],
    )

    payment.mode_of_payment = config["mode_of_payment"]
    payment.reference_no = transaction.gateway_payment_id
    payment.reference_date = getdate(transaction.verified_on)

    require(
        payment.payment_type == "Receive"
        and payment.party_type == "Customer"
        and payment.party == transaction.customer
        and payment.paid_to == config["settlement_account"],
        "Payment Entry details mismatch.",
    )

    require(
        len(payment.references) == 1
        and payment.references[0].reference_doctype
        == "Sales Invoice"
        and payment.references[0].reference_name
        == invoice.name,
        "Invalid payment allocation.",
    )

    for value in (
        payment.paid_amount,
        payment.received_amount,
        payment.references[0].allocated_amount,
    ):
        require(
            to_minor_units(value, invoice.currency) == amount,
            "Payment allocation amount mismatch.",
        )

    payment.insert()

    payment.check_permission("submit")
    payment.submit()

    transaction.approved_by = frappe.session.user
    transaction.approved_on = now_datetime()
    transaction.payment_entry = payment.name
    transaction.completed_on = now_datetime()
    transaction.status = "Completed"

    transaction.save(ignore_permissions=True)

    return {
        "status": "Completed",
        "payment_entry": payment.name,
    }
