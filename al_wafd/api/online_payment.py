import frappe
import hashlib

from frappe.utils import cint, flt, now_datetime
from al_wafd.api.client_portal import get_logged_in_customer


TRANSACTION_DOCTYPE = "Al Wafd Payment Transaction"


def get_payment_settings():

    settings = frappe.get_single(
        "Al Wafd Payment Settings"
    )

    if not cint(settings.enabled):
        frappe.throw("Online payments are currently unavailable.")

    if not settings.gateway_provider:
        frappe.throw("Payment gateway is not configured.")

    if not settings.company:
        frappe.throw("Payment company is not configured.")

    return settings


def get_eligible_invoice(invoice_name, customer, lock=False):

    if not invoice_name:
        frappe.throw("Invoice is required.")

    if lock:

        rows = frappe.db.sql(
            """
            SELECT
                name,
                customer,
                company,
                currency,
                outstanding_amount,
                custom_travel_booking,
                is_return
            FROM `tabSales Invoice`
            WHERE name = %s
            AND customer = %s
            AND docstatus = 1
            FOR UPDATE
            """,
            (invoice_name, customer),
            as_dict=True,
        )

        invoice = rows[0] if rows else None

    else:

        invoice = frappe.db.get_value(
            "Sales Invoice",
            {
                "name": invoice_name,
                "customer": customer,
                "docstatus": 1,
            },
            [
                "name",
                "customer",
                "company",
                "currency",
                "outstanding_amount",
                "custom_travel_booking",
                "is_return",
            ],
            as_dict=True,
        )

    if not invoice:
        frappe.throw(
            "Invoice not available.",
            frappe.PermissionError,
        )

    if cint(invoice.is_return):
        frappe.throw("Return invoices are not eligible.")

    if flt(invoice.outstanding_amount) <= 0:
        frappe.throw("Invoice is already fully paid.")

    if not invoice.custom_travel_booking:
        frappe.throw("Invoice is not linked to a travel booking.")

    booking = frappe.db.get_value(
        "Travel Booking",
        {
            "name": invoice.custom_travel_booking,
            "customer": customer,
        },
        ["name", "booking_status"],
        as_dict=True,
    )

    if not booking:
        frappe.throw(
            "Booking not available.",
            frappe.PermissionError,
        )

    if booking.booking_status in (
        "Cancelled",
        "Completed",
    ):
        frappe.throw("Booking is not eligible for online payment.")

    return invoice



def available_providers(company=None):

    from al_wafd.api.payment_gateways.config import (
        get_gateway_config,
    )

    settings = frappe.get_single("Al Wafd Payment Settings")

    if not cint(settings.enabled):
        return []

    providers = []

    for provider in ("Stripe", "Razorpay"):

        if not cint(settings.get(provider.lower() + "_enabled")):
            continue

        try:
            config = get_gateway_config(provider)
        except Exception:
            frappe.clear_messages()
            continue

        if company and config["company"] != company:
            continue

        providers.append(provider)

    return providers


@frappe.whitelist(methods=["GET"])
def get_payment_availability():

    get_logged_in_customer()

    providers = available_providers()

    return {
        "available": bool(providers),
        "providers": providers,
        "message": (
            "Request a secure payment. Staff authorization is required."
            if providers else
            "Online payments are currently unavailable."
        ),
    }


@frappe.whitelist(methods=["GET"])
def get_invoice_payment_details(invoice_name):

    customer = get_logged_in_customer()
    invoice = get_eligible_invoice(invoice_name, customer)

    providers = available_providers(invoice.company)

    return {
        "invoice": invoice.name,
        "booking": invoice.custom_travel_booking,
        "currency": invoice.currency,
        "amount": invoice.outstanding_amount,
        "providers": providers,
        "online_payment_available": bool(providers),
    }


@frappe.whitelist(methods=["GET"])
def get_my_payment_transactions():

    customer = get_logged_in_customer()

    rows = frappe.get_all(
        TRANSACTION_DOCTYPE,
        filters={"customer": customer},
        fields=[
            "name",
            "sales_invoice",
            "gateway_provider",
            "environment",
            "amount",
            "currency",
            "status",
            "checkout_authorized_on",
            "payment_entry",
            "requested_on",
        ],
        order_by="requested_on desc",
        limit_page_length=500,
    )

    return rows


def build_idempotency_key(customer, invoice_name, request_id):

    value = f"{customer}:{invoice_name}:{request_id}"

    return hashlib.sha256(
        value.encode("utf-8")
    ).hexdigest()


def prepare_payment_transaction(invoice_name, request_id):

    customer = get_logged_in_customer()

    settings = get_payment_settings()

    request_id = str(request_id or "").strip()

    if not request_id or len(request_id) > 140:
        frappe.throw("Invalid payment request identifier.")

    invoice = get_eligible_invoice(
        invoice_name,
        customer,
        lock=True,
    )

    if invoice.company != settings.company:
        frappe.throw("Invoice company is not configured for online payments.")

    idempotency_key = build_idempotency_key(
        customer,
        invoice.name,
        request_id,
    )

    existing = frappe.db.get_value(
        TRANSACTION_DOCTYPE,
        {
            "idempotency_key": idempotency_key,
            "customer": customer,
        },
        "name",
    )

    if existing:
        return frappe.get_doc(
            TRANSACTION_DOCTYPE,
            existing,
        )

    active = frappe.db.get_value(
        TRANSACTION_DOCTYPE,
        {
            "sales_invoice": invoice.name,
            "status": [
                "in",
                [
                    "Initiated",
                    "Checkout Created",
                    "Pending",
                    "Verified",
                    "Awaiting Staff Approval",
                    "Requires Review",
                ],
            ],
        },
        "name",
    )

    if active:
        frappe.throw(
            "A payment transaction already exists for this invoice."
        )

    transaction = frappe.get_doc({
        "doctype": TRANSACTION_DOCTYPE,
        "customer": customer,
        "travel_booking": invoice.custom_travel_booking,
        "sales_invoice": invoice.name,
        "company": invoice.company,
        "currency": invoice.currency,
        "amount": invoice.outstanding_amount,
        "status": "Initiated",
        "requested_by": frappe.session.user,
        "requested_on": now_datetime(),
        "gateway_provider": settings.gateway_provider,
        "environment": settings.environment,
        "idempotency_key": idempotency_key,
    })

    transaction.insert(ignore_permissions=True)

    return transaction


@frappe.whitelist(methods=["POST"])
def initiate_payment(invoice_name, request_id=None):

    get_logged_in_customer()

    # Fail closed until the selected gateway,
    # checkout and verification logic are implemented.
    frappe.throw(
        "Online payment checkout is not configured yet."
    )
