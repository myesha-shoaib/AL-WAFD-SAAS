
import frappe
from al_wafd.api.alert_response import resolve_alert
from frappe.utils import flt, getdate, today


def sync_booking_payment(booking_name):
    if not booking_name or not frappe.db.exists("Travel Booking", booking_name):
        return

    booking = frappe.get_doc("Travel Booking", booking_name)

    previous_paid = flt(booking.paid_amount)
    previous_status = booking.payment_status

    invoices = frappe.get_all(
        "Sales Invoice",
        filters={
            "custom_travel_booking": booking_name,
            "docstatus": 1,
        },
        fields=[
            "name",
            "customer",
            "currency",
            "grand_total",
            "outstanding_amount",
            "due_date",
        ],
    )

    if not invoices:
        booking.db_set({
            "paid_amount": 0,
            "outstanding_amount": 0,
            "payment_status": "Not Invoiced",
        }, update_modified=False)
        resolve_payment_alerts(booking_name)
        return

    currencies = {row.currency for row in invoices}

    if len(currencies) != 1:
        frappe.throw("Linked invoices must use the same currency.")

    if any(row.customer != booking.customer for row in invoices):
        frappe.throw("Invoice Customer must match Travel Booking Customer.")

    total = sum(flt(row.grand_total) for row in invoices)
    outstanding = sum(flt(row.outstanding_amount) for row in invoices)
    paid = total - outstanding

    due_dates = [
        getdate(row.due_date)
        for row in invoices
        if row.due_date and flt(row.outstanding_amount) > 0
    ]

    historical_due_dates = [
        getdate(row.due_date)
        for row in invoices
        if row.due_date
    ]

    if due_dates:
        due_date = min(due_dates)
    elif historical_due_dates:
        due_date = max(historical_due_dates)
    else:
        due_date = booking.payment_due_date

    if outstanding <= 0:
        status = "Paid"
    elif due_date and due_date < getdate(today()):
        status = "Overdue"
    elif paid > 0:
        status = "Partially Paid"
    else:
        status = "Unpaid"

    if status == "Paid":
        resolve_payment_alerts(booking_name)

    booking.db_set({
        "currency": invoices[0].currency,
        "package_amount": total,
        "paid_amount": paid,
        "outstanding_amount": outstanding,
        "payment_due_date": due_date,
        "payment_status": status,
    }, update_modified=False)

    from al_wafd.api.milestone_alerts import payment_milestones_changed

    payment_milestones_changed(
        booking=booking,
        previous_paid=previous_paid,
        previous_status=previous_status,
        total=total,
        paid=paid,
        outstanding=outstanding,
        status=status,
    )


def sync_from_sales_invoice(doc, method=None):
    booking_name = doc.get("custom_travel_booking")
    if booking_name:
        sync_booking_payment(booking_name)


def sync_from_payment_entry(doc, method=None):
    invoices = {
        row.reference_name
        for row in doc.references
        if row.reference_doctype == "Sales Invoice"
    }

    for invoice_name in invoices:
        booking_name = frappe.db.get_value(
            "Sales Invoice",
            invoice_name,
            "custom_travel_booking",
        )
        if booking_name:
            sync_booking_payment(booking_name)



def check_prebooking_deposit_alerts():
    from al_wafd.tasks import create_alert
    from frappe.utils import (
        add_to_date, get_datetime, now_datetime, getdate
    )

    enquiries = frappe.get_all(
        "Travel Enquiry",
        filters={
            "enquiry_status": "Quotation Accepted",
            "client_quotation_response": "Accepted",
        },
        fields=[
            "name", "customer", "traveller_profile",
            "quotation", "acceptance_quotation",
            "quotation_confirmed_by",
            "quotation_confirmed_on",
            "client_quotation_response_date",
        ],
    )

    active_keys = set()

    for enquiry in enquiries:

        if frappe.db.exists(
            "Travel Booking",
            {"travel_enquiry": enquiry.name}
        ):
            continue

        if not enquiry.quotation:
            continue

        if enquiry.acceptance_quotation:
            if (
                enquiry.acceptance_quotation != enquiry.quotation
                or not enquiry.quotation_confirmed_by
                or not enquiry.quotation_confirmed_on
            ):
                continue

        accepted_on = enquiry.client_quotation_response_date

        if not accepted_on:
            continue

        quotation = frappe.db.get_value(
            "Quotation",
            enquiry.quotation,
            [
                "docstatus", "party_name", "quotation_to",
                "custom_travel_enquiry", "status", "valid_till"
            ],
            as_dict=True,
        )

        if (
            not quotation
            or quotation.docstatus != 1
            or quotation.quotation_to != "Customer"
            or quotation.party_name != enquiry.customer
            or quotation.custom_travel_enquiry != enquiry.name
            or quotation.status in (
                "Cancelled", "Lost", "Expired", "Ordered"
            )
            or (
                quotation.valid_till
                and getdate(quotation.valid_till) < getdate()
            )
        ):
            continue

        due = add_to_date(
            get_datetime(accepted_on),
            hours=48,
            as_datetime=True,
        )

        if now_datetime() < due:
            continue

        key = f"payment_prebooking:{enquiry.name}"
        active_keys.add(key)

        create_alert(
            alert_type="Payment Due",
            customer=enquiry.customer,
            traveller_profile=enquiry.traveller_profile,
            travel_enquiry=enquiry.name,
            due_date=getdate(due),
            priority="High",
            alert_key=key,
            message=(
                "Your quotation has been accepted. "
                "Please contact the Al Wafd team to confirm "
                "your deposit requirements and payment arrangements."
            ),
        )

    existing = frappe.get_all(
        "Smart Alert",
        filters={
            "alert_type": "Payment Due",
            "alert_key": ["like", "payment_prebooking:%"],
            "status": ["in", ["Pending", "Sent"]],
        },
        fields=["name", "alert_key"],
    )

    for alert in existing:
        if alert.alert_key not in active_keys:
            resolve_alert(
                alert.name,
                "Pre-booking reminder condition cleared."
            )


def daily_payment_alerts():
    check_prebooking_deposit_alerts()
    from al_wafd.tasks import create_alert
    from frappe.utils import add_days, add_to_date, get_datetime, now_datetime

    current_date = getdate(today())
    current_time = now_datetime()

    linked_bookings = frappe.get_all(
        "Sales Invoice",
        filters={
            "docstatus": 1,
            "custom_travel_booking": ["is", "set"],
        },
        pluck="custom_travel_booking",
        distinct=True,
    )

    for booking_name in linked_bookings:
        sync_booking_payment(booking_name)

    bookings = frappe.get_all(
        "Travel Booking",
        fields=[
            "name", "customer", "traveller_profile",
            "travel_enquiry", "booking_status",
            "departure_date", "currency",
            "package_amount", "paid_amount",
            "required_deposit_amount",
            "outstanding_amount", "payment_due_date",
            "payment_status",
        ],
    )

    def resolve_payment_alert_by_key(key):
        names = frappe.get_all(
            "Smart Alert",
            filters={
                "alert_key": key,
                "status": ["in", ["Pending", "Sent"]],
            },
            pluck="name",
        )

        for name in names:
            resolve_alert(
                name,
                "Payment reminder condition cleared."
            )

    for booking in bookings:

        if booking.booking_status in ("Cancelled", "Completed"):
            resolve_payment_alerts(booking.name)
            continue

        if booking.payment_status == "Paid":
            resolve_payment_alerts(booking.name)
            continue

        deposit_key = f"payment_deposit:{booking.name}"
        balance_key = f"payment_balance:{booking.name}"

        accepted_on = None

        if booking.travel_enquiry:

            enquiry = frappe.db.get_value(
                "Travel Enquiry",
                booking.travel_enquiry,
                [
                    "client_quotation_response",
                    "client_quotation_response_date",
                    "enquiry_status",
                    "acceptance_quotation",
                    "quotation_confirmed_by",
                    "quotation_confirmed_on",
                ],
                as_dict=True,
            )

            if (
                enquiry
                and enquiry.client_quotation_response == "Accepted"
                and enquiry.enquiry_status == "Quotation Accepted"
            ):
                if enquiry.acceptance_quotation:
                    if (
                        enquiry.quotation_confirmed_by
                        and enquiry.quotation_confirmed_on
                    ):
                        accepted_on = enquiry.client_quotation_response_date
                else:
                    # Preserve historical accepted enquiries.
                    accepted_on = enquiry.client_quotation_response_date

        required_deposit = flt(
            booking.required_deposit_amount
        )

        paid = flt(booking.paid_amount)

        remaining_deposit = max(
            required_deposit - paid, 0
        )

        if required_deposit <= 0 or not accepted_on:

            resolve_payment_alert_by_key(deposit_key)

        elif remaining_deposit <= 0:

            resolve_payment_alert_by_key(deposit_key)

        elif accepted_on and booking.payment_status in (
            "Unpaid", "Partially Paid", "Overdue", "Not Invoiced"
        ):

            deposit_due = add_to_date(
                get_datetime(accepted_on),
                hours=48,
                as_datetime=True,
            )

            if current_time >= deposit_due:

                create_alert(
                    alert_type="Payment Due",
                    customer=booking.customer,
                    traveller_profile=booking.traveller_profile,
                    travel_booking=booking.name,
                    due_date=getdate(deposit_due),
                    priority="Critical",
                    alert_key=deposit_key,
                    message=(
                        f"Deposit payment overdue for "
                        f"booking {booking.name}. "
                        f"Required deposit: {booking.currency or ''} "
                        f"{required_deposit:.2f}. "
                        f"Paid: {paid:.2f}. "
                        f"Remaining deposit: {remaining_deposit:.2f}. "
                        + (
                            "Your invoice is not available yet. "
                            "Please contact our travel team for payment arrangements."
                            if booking.payment_status == "Not Invoiced"
                            else "Please visit your payment portal."
                        )
                    ),
                )

            else:
                resolve_payment_alert_by_key(deposit_key)

        else:
            resolve_payment_alert_by_key(deposit_key)

        # Balance reminder seven days before departure
        if flt(booking.outstanding_amount) <= 0:
            resolve_payment_alert_by_key(balance_key)

        elif booking.departure_date:
            balance_due = getdate(
                add_days(booking.departure_date, -7)
            )

            if current_date >= balance_due:
                create_alert(
                    alert_type="Payment Due",
                    customer=booking.customer,
                    traveller_profile=booking.traveller_profile,
                    travel_booking=booking.name,
                    due_date=balance_due,
                    priority="Critical" if current_date > balance_due else "High",
                    alert_key=balance_key,
                    message=(
                        f"Balance payment is due for booking "
                        f"{booking.name}. Outstanding: "
                        f"{booking.currency or ''} "
                        f"{booking.outstanding_amount}. "
                        "Please visit your payment portal."
                    ),
                )

            else:
                resolve_payment_alert_by_key(balance_key)

        else:
            resolve_payment_alert_by_key(balance_key)

        # Resolve obsolete invoice due-date reminders.
        current_invoice_key = None

        if (
            flt(booking.outstanding_amount) > 0
            and booking.payment_due_date
            and getdate(booking.payment_due_date) <= current_date
        ):
            current_invoice_key = (
                f"payment_due:{booking.name}:"
                f"{booking.payment_due_date}"
            )

        existing_invoice_alerts = frappe.get_all(
            "Smart Alert",
            filters={
                "travel_booking": booking.name,
                "alert_type": "Payment Due",
                "alert_key": [
                    "like",
                    f"payment_due:{booking.name}:%"
                ],
                "status": ["in", ["Pending", "Sent"]],
            },
            fields=["name", "alert_key"],
        )

        for alert in existing_invoice_alerts:
            if alert.alert_key != current_invoice_key:
                resolve_alert(
                    alert.name,
                    "Invoice payment due-date reminder condition cleared."
                )

        # Preserve existing invoice due-date reminders
        if (
            flt(booking.outstanding_amount) > 0
            and booking.payment_due_date
            and getdate(booking.payment_due_date) <= current_date
        ):
            create_alert(
                alert_type="Payment Due",
                customer=booking.customer,
                traveller_profile=booking.traveller_profile,
                travel_booking=booking.name,
                due_date=booking.payment_due_date,
                priority="Critical" if current_date > getdate(
                    booking.payment_due_date
                ) else "High",
                message=(
                    f"Payment outstanding for booking "
                    f"{booking.name}: "
                    f"{booking.currency or ''} "
                    f"{booking.outstanding_amount}"
                ),
                alert_key=(
                    f"payment_due:{booking.name}:"
                    f"{booking.payment_due_date}"
                ),
            )


@frappe.whitelist()
def get_existing_booking_invoice(booking_name):
    booking = frappe.get_doc("Travel Booking", booking_name)
    booking.check_permission("read")

    invoices = frappe.get_list(
        "Sales Invoice",
        filters={
            "custom_travel_booking": booking_name,
            "docstatus": ["<", 2],
            "is_return": 0,
        },
        fields=[
            "name",
            "docstatus",
            "status",
            "currency",
            "grand_total",
            "outstanding_amount",
            "due_date",
        ],
        order_by="creation desc",
        limit_page_length=1,
    )

    return invoices[0] if invoices else None


@frappe.whitelist()
def make_sales_invoice_from_booking(booking_name):
    if not frappe.has_permission("Sales Invoice", "create"):
        frappe.throw("Not permitted to create Sales Invoice", frappe.PermissionError)

    booking = frappe.get_doc("Travel Booking", booking_name)
    booking.check_permission("read")

    if booking.booking_status == "Cancelled":
        frappe.throw("Cannot invoice a cancelled booking.")

    quotation = frappe.get_doc("Quotation", booking.quotation)

    if quotation.docstatus != 1:
        frappe.throw("Quotation must be submitted.")

    if quotation.party_name != booking.customer:
        frappe.throw("Quotation customer does not match booking customer.")

    invoice = frappe.new_doc("Sales Invoice")

    invoice.customer = booking.customer
    invoice.company = quotation.company
    invoice.currency = quotation.currency
    invoice.custom_travel_booking = booking.name

    invoice.set("items", [])

    for row in quotation.items:
        invoice.append("items", {
            "item_code": row.item_code,
            "item_name": row.item_name,
            "description": row.description,
            "qty": row.qty,
            "uom": row.uom,
            "rate": row.rate,
            "income_account": frappe.db.get_value(
                "Company",
                quotation.company,
                "default_income_account",
            ),
        })

    invoice.set("taxes", [])

    for tax in quotation.taxes:
        invoice.append("taxes", {
            "charge_type": tax.charge_type,
            "account_head": tax.account_head,
            "description": tax.description,
            "rate": tax.rate,
            "tax_amount": tax.tax_amount,
        })

    invoice.set_missing_values()

    if booking.payment_due_date:
        invoice.due_date = booking.payment_due_date

        schedule = invoice.get("payment_schedule") or []

        if (
            len(schedule) == 1
            and not invoice.get("payment_terms_template")
            and not schedule[0].get("payment_term")
            and flt(schedule[0].invoice_portion) == 100
        ):
            schedule[0].due_date = booking.payment_due_date

    invoice.calculate_taxes_and_totals()

    result = invoice.as_dict()
    result["booking_required_deposit"] = flt(
        booking.required_deposit_amount
    )
    result["booking_payment_due_date"] = booking.payment_due_date

    return result


def resolve_payment_alerts(booking_name):
    alerts = frappe.get_all(
        "Smart Alert",
        filters={
            "travel_booking": booking_name,
            "alert_type": "Payment Due",
            "status": ["in", ["Pending", "Sent"]],
        },
        pluck="name",
    )

    for alert_name in alerts:
        resolve_alert(
            alert_name,
            "Payment alert condition cleared."
        )


@frappe.whitelist()
def prepare_payment_from_invoice(invoice_name):
    """Prepare an ERPNext Payment Entry without saving it."""
    from erpnext.accounts.doctype.payment_entry.payment_entry import get_payment_entry

    if not frappe.has_permission("Payment Entry", "create"):
        frappe.throw("Not permitted to create Payment Entry", frappe.PermissionError)

    invoice = frappe.get_doc("Sales Invoice", invoice_name)
    invoice.check_permission("read")

    if invoice.docstatus != 1:
        frappe.throw("Sales Invoice must be submitted.")

    if flt(invoice.outstanding_amount) <= 0:
        frappe.throw("Invoice is already fully paid.")

    if not invoice.get("custom_travel_booking"):
        frappe.throw("Sales Invoice is not linked to a Travel Booking.")

    payment = get_payment_entry("Sales Invoice", invoice.name)

    return payment.as_dict()


# AL WAFD STAFF PAYMENT MANAGEMENT

def _get_staff_payment_invoice(invoice_name):
    frappe.has_permission(
        "Payment Entry",
        ptype="create",
        throw=True
    )

    invoice = frappe.get_doc("Sales Invoice", invoice_name)
    invoice.check_permission("read")

    if invoice.docstatus != 1:
        frappe.throw("Sales Invoice must be submitted.")

    if invoice.get("is_return") or invoice.get("is_pos"):
        frappe.throw("This invoice is not eligible for staff payment.")

    if flt(invoice.outstanding_amount) <= 0:
        frappe.throw("Invoice has no outstanding amount.")

    booking_name = invoice.get("custom_travel_booking")

    if not booking_name:
        frappe.throw("Invoice is not linked to a Travel Booking.")

    booking = frappe.get_doc("Travel Booking", booking_name)
    booking.check_permission("read")

    if booking.customer != invoice.customer:
        frappe.throw("Booking and invoice customer mismatch.")

    if booking.currency != invoice.currency:
        frappe.throw("Booking and invoice currency mismatch.")

    return invoice, booking


def _get_staff_payment_methods(invoice):
    methods = frappe.get_all(
        "Mode of Payment",
        filters={"enabled": 1},
        fields=["name", "type"],
        order_by="name asc"
    )

    result = []

    for method in methods:
        account = frappe.db.get_value(
            "Mode of Payment Account",
            {
                "parent": method.name,
                "company": invoice.company
            },
            "default_account"
        )

        if not account:
            continue

        details = frappe.db.get_value(
            "Account",
            account,
            [
                "name",
                "company",
                "account_type",
                "account_currency",
                "is_group",
                "disabled"
            ],
            as_dict=True
        )

        if not details:
            continue

        if details.company != invoice.company:
            continue

        if details.is_group or details.disabled:
            continue

        if details.account_type not in ("Bank", "Cash"):
            continue

        if details.account_currency != invoice.currency:
            continue

        result.append({
            "name": method.name,
            "type": method.type,
            "account": details.name,
            "account_currency": details.account_currency,
            "account_type": details.account_type
        })

    return result


# AL WAFD STAFF DRAFT RECOVERY

def _get_existing_staff_payment_draft(invoice):
    rows = frappe.db.sql(
        """
        SELECT DISTINCT pe.name
        FROM `tabPayment Entry` pe
        INNER JOIN `tabPayment Entry Reference` ref
            ON ref.parent = pe.name
        WHERE pe.docstatus = 0
            AND pe.payment_type = 'Receive'
            AND ref.reference_doctype = 'Sales Invoice'
            AND ref.reference_name = %s
        ORDER BY pe.name
        LIMIT 2
        """,
        (invoice.name,),
        as_dict=True
    )

    if not rows:
        return None

    if len(rows) > 1:
        frappe.throw(
            "Multiple draft payments exist for this invoice. "
            "Contact your accounts administrator."
        )

    payment = frappe.get_doc(
        "Payment Entry", rows[0].name
    )

    payment.check_permission("read")

    if (
        payment.docstatus != 0
        or payment.payment_type != "Receive"
        or payment.party_type != "Customer"
        or payment.party != invoice.customer
        or payment.company != invoice.company
        or len(payment.references) != 1
    ):
        frappe.throw(
            "Existing draft payment requires accounts review."
        )

    reference = payment.references[0]

    if (
        reference.reference_doctype != "Sales Invoice"
        or reference.reference_name != invoice.name
    ):
        frappe.throw("Existing draft reference mismatch.")

    return {
        "name": payment.name,
        "docstatus": payment.docstatus,
        "received_amount": flt(payment.received_amount),
        "allocated_amount": flt(reference.allocated_amount),
        "mode_of_payment": payment.mode_of_payment,
        "paid_to": payment.paid_to,
        "posting_date": str(payment.posting_date),
        "reference_no": payment.reference_no or "",
        "reference_date": (
            str(payment.reference_date)
            if payment.reference_date else ""
        ),
        "remarks": payment.remarks or "",
        "can_submit": bool(
            frappe.has_permission(
                "Payment Entry",
                ptype="submit",
                doc=payment
            )
        )
    }


@frappe.whitelist()
def get_staff_payment_options(invoice_name):
    invoice, booking = _get_staff_payment_invoice(invoice_name)

    return {
        "invoice": invoice.name,
        "booking": booking.name,
        "customer": invoice.customer,
        "customer_name": invoice.customer_name,
        "company": invoice.company,
        "currency": invoice.currency,
        "grand_total": flt(invoice.grand_total),
        "outstanding_amount": flt(invoice.outstanding_amount),
        "required_deposit": flt(booking.required_deposit_amount),
        "booking_paid_amount": flt(booking.paid_amount),
        "posting_date": today(),
        "existing_draft": _get_existing_staff_payment_draft(invoice),
        "payment_methods": _get_staff_payment_methods(invoice)
    }


# AL WAFD STAFF PAYMENT TRANSACTIONS

def _lock_staff_payment_invoice(invoice_name):
    rows = frappe.db.sql(
        """
        SELECT name
        FROM `tabSales Invoice`
        WHERE name = %s
        FOR UPDATE
        """,
        (invoice_name,)
    )

    if not rows:
        frappe.throw("Sales Invoice does not exist.")


def _get_staff_receiving_account(invoice, mode_of_payment):
    methods = _get_staff_payment_methods(invoice)

    selected = next(
        (
            method for method in methods
            if method["name"] == mode_of_payment
        ),
        None
    )

    if not selected:
        frappe.throw(
            "Payment method has no eligible receiving account."
        )

    return selected


def _validate_staff_payment_amount(invoice, amount):
    from math import isfinite

    try:
        amount = float(amount)
    except (TypeError, ValueError):
        frappe.throw("Enter a valid payment amount.")

    if not isfinite(amount) or amount <= 0:
        frappe.throw("Payment amount must be greater than zero.")

    precision = invoice.precision("outstanding_amount")

    if amount != flt(amount, precision):
        frappe.throw("Payment amount exceeds currency precision.")

    if amount > flt(invoice.outstanding_amount, precision):
        frappe.throw("Payment amount cannot exceed outstanding amount.")

    return amount


def _validate_staff_payment_currency(invoice):
    party_currency = frappe.db.get_value(
        "Account",
        invoice.debit_to,
        "account_currency"
    )

    company_currency = frappe.get_cached_value(
        "Company",
        invoice.company,
        "default_currency"
    )

    if (
        party_currency != invoice.currency
        or company_currency != invoice.currency
    ):
        frappe.throw(
            "Multi-currency payments are not supported "
            "by this staff payment form yet."
        )

    if invoice.payment_terms_template:
        frappe.throw(
            "Invoices with custom payment terms require "
            "the standard ERPNext payment workflow."
        )


@frappe.whitelist(methods=["POST"])
def save_staff_payment(
    invoice_name,
    mode_of_payment,
    amount,
    posting_date=None,
    reference_no=None,
    reference_date=None,
    remarks=None
):
    from erpnext.accounts.doctype.payment_entry.payment_entry import (
        get_payment_entry
    )

    _get_staff_payment_invoice(invoice_name)
    _lock_staff_payment_invoice(invoice_name)

    invoice, booking = _get_staff_payment_invoice(invoice_name)

    _validate_staff_payment_currency(invoice)

    amount = _validate_staff_payment_amount(invoice, amount)

    method = _get_staff_receiving_account(
        invoice,
        mode_of_payment
    )

    posting_date = getdate(posting_date or today())

    if posting_date < getdate(invoice.posting_date):
        frappe.throw(
            "Payment date cannot be before invoice posting date."
        )

    if posting_date > getdate(today()):
        frappe.throw("Payment date cannot be in the future.")

    existing = frappe.db.sql(
        """
        SELECT pe.name
        FROM `tabPayment Entry` pe
        INNER JOIN `tabPayment Entry Reference` ref
            ON ref.parent = pe.name
        WHERE pe.docstatus = 0
            AND pe.payment_type = 'Receive'
            AND ref.reference_doctype = 'Sales Invoice'
            AND ref.reference_name = %s
        LIMIT 1
        FOR UPDATE
        """,
        (invoice.name,)
    )

    if existing:
        frappe.throw(
            "A draft Payment Entry already exists: "
            + existing[0][0]
        )

    if method["account_type"] == "Bank":
        if not reference_no or not reference_date:
            frappe.throw(
                "Bank payments require reference number "
                "and reference date."
            )

    payment = get_payment_entry(
        "Sales Invoice",
        invoice.name,
        bank_account=method["account"],
        reference_date=reference_date or posting_date
    )

    if (
        payment.payment_type != "Receive"
        or payment.party_type != "Customer"
        or payment.party != invoice.customer
        or payment.company != invoice.company
        or payment.paid_to != method["account"]
        or payment.paid_from != invoice.debit_to
    ):
        frappe.throw("Generated Payment Entry mapping is invalid.")

    if (
        payment.paid_from_account_currency != invoice.currency
        or payment.paid_to_account_currency != invoice.currency
    ):
        frappe.throw("Payment account currency mismatch.")

    if len(payment.references) != 1:
        frappe.throw("Unexpected payment reference allocation.")

    row = payment.references[0]

    if (
        row.reference_doctype != "Sales Invoice"
        or row.reference_name != invoice.name
        or row.get("payment_term")
    ):
        frappe.throw("Invalid Sales Invoice reference.")

    if payment.get("deductions") or payment.get("taxes"):
        frappe.throw(
            "Payments with deductions or taxes require "
            "the standard ERPNext payment workflow."
        )

    payment.posting_date = posting_date
    payment.mode_of_payment = mode_of_payment

    payment.paid_amount = amount
    payment.received_amount = amount

    payment.source_exchange_rate = 1
    payment.target_exchange_rate = 1

    row.allocated_amount = amount

    if reference_no:
        payment.reference_no = reference_no

    if reference_date:
        payment.reference_date = getdate(reference_date)

    if remarks:
        payment.custom_remarks = 1
        payment.remarks = remarks

    payment.set_amounts()

    payment.insert()

    if (
        payment.docstatus != 0
        or flt(payment.paid_amount) != amount
        or flt(payment.received_amount) != amount
        or len(payment.references) != 1
        or flt(payment.references[0].allocated_amount) != amount
        or flt(payment.unallocated_amount)
        or flt(payment.difference_amount)
    ):
        frappe.throw("Saved Payment Entry failed verification.")

    return {
        "name": payment.name,
        "docstatus": payment.docstatus,
        "invoice": invoice.name,
        "booking": booking.name,
        "currency": invoice.currency,
        "paid_amount": flt(payment.paid_amount),
        "received_amount": flt(payment.received_amount),
        "allocated_amount": flt(
            payment.references[0].allocated_amount
        ),
        "mode_of_payment": payment.mode_of_payment,
        "paid_to": payment.paid_to
    }


# AL WAFD STAFF PAYMENT SUBMISSION

@frappe.whitelist(methods=["POST"])
def submit_staff_payment(payment_name):

    payment = frappe.get_doc("Payment Entry", payment_name)
    payment.check_permission("submit")

    if payment.docstatus != 0:
        frappe.throw("Only Draft Payment Entries can be submitted.")

    if payment.payment_type != "Receive":
        frappe.throw("Only Receive payments are supported.")

    if payment.party_type != "Customer":
        frappe.throw("Payment must belong to a Customer.")

    if len(payment.references) != 1:
        frappe.throw("Exactly one invoice reference is required.")

    reference = payment.references[0]

    if reference.reference_doctype != "Sales Invoice":
        frappe.throw("Invalid payment reference.")

    invoice_name = reference.reference_name

    _lock_staff_payment_invoice(invoice_name)

    frappe.db.sql(
        """
        SELECT name
        FROM `tabPayment Entry`
        WHERE name = %s
        FOR UPDATE
        """,
        (payment_name,)
    )

    payment.reload()
    payment.check_permission("submit")

    if payment.docstatus != 0:
        frappe.throw("Payment is no longer in Draft status.")

    if (
        payment.payment_type != "Receive"
        or payment.party_type != "Customer"
        or len(payment.references) != 1
    ):
        frappe.throw("Payment details have changed.")

    reference = payment.references[0]

    if (
        reference.reference_doctype != "Sales Invoice"
        or reference.reference_name != invoice_name
        or reference.get("payment_term")
    ):
        frappe.throw("Payment reference has changed.")

    invoice, booking = _get_staff_payment_invoice(invoice_name)

    _validate_staff_payment_currency(invoice)

    amount = _validate_staff_payment_amount(
        invoice,
        reference.allocated_amount
    )

    method = _get_staff_receiving_account(
        invoice,
        payment.mode_of_payment
    )

    if (
        payment.party != invoice.customer
        or payment.company != invoice.company
        or payment.paid_from != invoice.debit_to
        or payment.paid_to != method["account"]
    ):
        frappe.throw("Payment account or customer mapping mismatch.")

    if (
        payment.paid_from_account_currency != invoice.currency
        or payment.paid_to_account_currency != invoice.currency
    ):
        frappe.throw("Payment currency mismatch.")

    if (
        flt(payment.source_exchange_rate) != 1
        or flt(payment.target_exchange_rate) != 1
    ):
        frappe.throw("Invalid exchange rate for same-currency payment.")

    if (
        flt(payment.paid_amount) != amount
        or flt(payment.received_amount) != amount
        or flt(payment.total_allocated_amount) != amount
    ):
        frappe.throw("Payment amounts do not match allocation.")

    if (
        flt(payment.unallocated_amount)
        or flt(payment.difference_amount)
        or payment.get("deductions")
        or payment.get("taxes")
    ):
        frappe.throw("Payment contains unsupported adjustments.")

    if getdate(payment.posting_date) < getdate(invoice.posting_date):
        frappe.throw("Payment date cannot precede invoice date.")

    if getdate(payment.posting_date) > getdate(today()):
        frappe.throw("Payment date cannot be in the future.")

    if method["account_type"] == "Bank":
        if not payment.reference_no or not payment.reference_date:
            frappe.throw("Bank payment reference details are required.")

    payment.submit()

    invoice.reload()
    booking.reload()

    return {
        "name": payment.name,
        "docstatus": payment.docstatus,
        "invoice": invoice.name,
        "booking": booking.name,
        "currency": invoice.currency,
        "received_amount": flt(payment.received_amount),
        "invoice_status": invoice.status,
        "invoice_outstanding": flt(invoice.outstanding_amount),
        "booking_payment_status": booking.payment_status,
        "booking_paid_amount": flt(booking.paid_amount),
        "booking_outstanding": flt(booking.outstanding_amount)
    }


# AL WAFD PAYMENT HISTORY

@frappe.whitelist()
def get_invoice_payment_history(invoice_name):

    invoice = frappe.get_doc(
        "Sales Invoice", invoice_name
    )

    invoice.check_permission("read")

    if not frappe.has_permission("Payment Entry", "read"):
        frappe.throw(
            "Not permitted to view Payment Entries.",
            frappe.PermissionError
        )

    if not invoice.get("custom_travel_booking"):
        frappe.throw(
            "Invoice is not linked to a Travel Booking."
        )

    booking = frappe.get_doc(
        "Travel Booking",
        invoice.custom_travel_booking
    )

    booking.check_permission("read")

    rows = frappe.db.sql(
        """
        SELECT DISTINCT pe.name
        FROM `tabPayment Entry` pe
        INNER JOIN `tabPayment Entry Reference` ref
            ON ref.parent = pe.name
        WHERE ref.reference_doctype = 'Sales Invoice'
            AND ref.reference_name = %s
            AND pe.payment_type = 'Receive'
            AND pe.party_type = 'Customer'
            AND pe.party = %s
            AND pe.company = %s
        ORDER BY pe.name DESC
        """,
        (
            invoice.name,
            invoice.customer,
            invoice.company
        ),
        as_dict=True
    )

    payments = []
    total_received = 0
    total_draft = 0

    for row in rows:

        payment = frappe.get_doc(
            "Payment Entry", row.name
        )

        if not frappe.has_permission(
            "Payment Entry",
            ptype="read",
            doc=payment
        ):
            continue

        allocated = sum(
            flt(ref.allocated_amount)
            for ref in payment.references
            if ref.reference_doctype == "Sales Invoice"
            and ref.reference_name == invoice.name
        )

        status = {
            0: "Draft",
            1: "Submitted",
            2: "Cancelled"
        }.get(payment.docstatus, "Unknown")

        if payment.docstatus == 1:
            total_received += allocated

        elif payment.docstatus == 0:
            total_draft += allocated

        payments.append({
            "name": payment.name,
            "posting_date": str(payment.posting_date),
            "mode_of_payment": payment.mode_of_payment,
            "receiving_account": payment.paid_to,
            "allocated_amount": allocated,
            "currency": invoice.party_account_currency or invoice.currency,
            "docstatus": payment.docstatus,
            "status": status,
            "reference_no": payment.reference_no or "",
            "can_cancel": (
                payment.docstatus == 1
                and bool(frappe.has_permission(
                    "Payment Entry",
                    ptype="cancel",
                    doc=payment
                ))
            )
        })

    payments.sort(
        key=lambda row: (
            row["posting_date"],
            row["name"]
        ),
        reverse=True
    )

    return {
        "invoice": invoice.name,
        "booking": booking.name,
        "customer": invoice.customer,
        "currency": invoice.currency,
        "allocation_currency": (
            invoice.party_account_currency or invoice.currency
        ),
        "invoice_total": flt(invoice.grand_total),
        "outstanding_amount": flt(invoice.outstanding_amount),
        "total_received": total_received,
        "total_draft": total_draft,
        "payment_count": len(payments),
        "payments": payments
    }


# AL WAFD STAFF PAYMENT CANCELLATION

@frappe.whitelist(methods=["POST"])
def cancel_staff_payment(payment_name, reason):

    reason = (reason or "").strip()

    if not reason:
        frappe.throw("Cancellation reason is mandatory.")

    if len(reason) < 5:
        frappe.throw("Please provide a meaningful cancellation reason.")

    payment = frappe.get_doc("Payment Entry", payment_name)

    payment.check_permission("cancel")

    if payment.docstatus != 1:
        frappe.throw("Only Submitted Payment Entries can be cancelled.")

    if payment.payment_type != "Receive":
        frappe.throw("Only Receive Payment Entries can be cancelled.")

    if payment.party_type != "Customer":
        frappe.throw("Only Customer payments can be cancelled.")

    invoice_names = sorted({
        row.reference_name
        for row in payment.references
        if row.reference_doctype == "Sales Invoice"
    })

    if not invoice_names:
        frappe.throw(
            "Payment is not allocated against a Sales Invoice."
        )

    booking_names = set()

    for invoice_name in invoice_names:

        invoice = frappe.get_doc("Sales Invoice", invoice_name)

        if invoice.customer != payment.party:
            frappe.throw(
                f"Customer mismatch for invoice {invoice_name}."
            )

        if invoice.company != payment.company:
            frappe.throw(
                f"Company mismatch for invoice {invoice_name}."
            )

        booking_name = invoice.get("custom_travel_booking")

        if booking_name:
            booking_names.add(booking_name)

    # Native ERPNext cancellation.
    # Existing on_cancel hooks remain active.
    payment.cancel()

    # Preserve cancellation reason in the audit trail.
    payment.add_comment(
        "Comment",
        text=(
            "Payment cancelled by "
            f"{frappe.session.user}.<br>"
            "Cancellation reason: "
            f"{frappe.utils.escape_html(reason)}"
        )
    )


    return {
        "success": True,
        "payment": payment.name,
        "docstatus": payment.docstatus,
        "status": "Cancelled",
        "reason": reason,
        "cancelled_by": frappe.session.user,
        "affected_invoices": invoice_names,
        "affected_bookings": sorted(booking_names),
    }
