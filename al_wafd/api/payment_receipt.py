import frappe

from html import escape
from frappe.utils import fmt_money, formatdate, money_in_words
from frappe.utils.pdf import get_pdf


def safe(value):
    return escape(str(value if value is not None else ""))


def validate_receipt_payment(payment):

    if payment.docstatus != 1:
        frappe.throw(
            "Receipts are available only for submitted payments."
        )

    if payment.payment_type != "Receive":
        frappe.throw("Only received payments are supported.")

    if payment.party_type != "Customer":
        frappe.throw("Payment must belong to a Customer.")


def get_receipt_allocations(payment):

    allocations = []

    for row in payment.references:

        if row.reference_doctype != "Sales Invoice":
            continue

        invoice = frappe.get_doc(
            "Sales Invoice",
            row.reference_name
        )

        invoice.check_permission("read")

        if (
            invoice.docstatus != 1
            or invoice.customer != payment.party
            or invoice.company != payment.company
        ):
            frappe.throw(
                "Invalid invoice allocation.",
                frappe.PermissionError
            )

        booking_name = invoice.get("custom_travel_booking")

        if booking_name:
            booking = frappe.get_doc(
                "Travel Booking", booking_name
            )
            booking.check_permission("read")

            if booking.customer != payment.party:
                frappe.throw(
                    "Invalid booking customer.",
                    frappe.PermissionError
                )

        allocations.append({
            "invoice": invoice.name,
            "booking": booking_name or "",
            "amount": fmt_money(
                row.allocated_amount,
                currency=payment.paid_from_account_currency
            )
        })

    if not allocations:
        frappe.throw("No eligible invoice allocations found.")

    return allocations


def render_receipt(payment, allocations):

    currency = payment.paid_to_account_currency

    amount = fmt_money(
        payment.received_amount,
        currency=currency
    )

    amount_words = money_in_words(
        payment.received_amount,
        currency
    )

    customer = frappe.db.get_value(
        "Customer",
        payment.party,
        "customer_name"
    ) or payment.party

    rows = ""

    for row in allocations:
        rows += f"""
        <tr>
            <td>{safe(row["invoice"])}</td>
            <td>{safe(row["booking"] or "-")}</td>
            <td class="right">{safe(row["amount"])}</td>
        </tr>
        """

    return f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <style>

            body {{
                font-family: Arial, sans-serif;
                color: #17324d;
                font-size: 12px;
                line-height: 1.6;
            }}

            .header {{
                background: #10243b;
                color: white;
                padding: 30px;
                border-bottom: 5px solid #c6a46a;
            }}

            .header h1 {{
                font-size: 30px;
                margin: 0;
                letter-spacing: 2px;
            }}

            .header p {{
                margin: 4px 0 0;
                color: #e2c48c;
                letter-spacing: 2px;
                font-size: 10px;
            }}

            .content {{
                padding: 28px;
            }}

            h2 {{
                font-size: 25px;
                margin-bottom: 8px;
            }}

            .muted {{
                color: #64748b;
            }}

            .badge {{
                display: inline-block;
                background: #dcfce7;
                color: #166534;
                padding: 6px 14px;
                font-weight: bold;
                border-radius: 5px;
            }}

            table {{
                width: 100%;
                border-collapse: collapse;
                margin: 22px 0;
            }}

            td, th {{
                padding: 12px 8px;
                border-bottom: 1px solid #e2e8f0;
                text-align: left;
            }}

            th {{
                background: #17324d;
                color: white;
            }}

            .right {{
                text-align: right;
            }}

            .amount {{
                padding: 24px;
                background: #f0fdf4;
                border: 1px solid #bbf7d0;
                margin: 24px 0;
            }}

            .amount strong {{
                color: #047857;
                font-size: 30px;
            }}

            .words {{
                font-size: 12px;
                margin-top: 10px;
            }}

            .footer {{
                border-top: 2px solid #c6a46a;
                margin-top: 40px;
                padding-top: 20px;
                text-align: center;
                color: #64748b;
                font-size: 10px;
            }}

        </style>
    </head>

    <body>

        <div class="header">
            <h1>{safe(payment.company)}</h1>
            <p>TRAVEL MANAGEMENT</p>
        </div>

        <div class="content">

            <h2>PAYMENT RECEIPT</h2>

            <p class="muted">
                Receipt No: {safe(payment.name)}
            </p>

            <span class="badge">PAYMENT RECEIVED</span>

            <table>
                <tr>
                    <td>Received From</td>
                    <td><strong>{safe(customer)}</strong></td>
                </tr>
                <tr>
                    <td>Payment Date</td>
                    <td>{safe(formatdate(payment.posting_date))}</td>
                </tr>
                <tr>
                    <td>Payment Method</td>
                    <td>{safe(payment.mode_of_payment or "-")}</td>
                </tr>
                <tr>
                    <td>Reference Number</td>
                    <td>{safe(payment.reference_no or "-")}</td>
                </tr>
            </table>

            <div class="amount">
                <div>Total Amount Received</div>
                <strong>{safe(amount)}</strong>

                <div class="words">
                    {safe(amount_words)}
                </div>
            </div>

            <h3>Invoice Allocation</h3>

            <table>
                <thead>
                    <tr>
                        <th>Invoice Number</th>
                        <th>Booking Reference</th>
                        <th class="right">Allocated Amount</th>
                    </tr>
                </thead>
                <tbody>
                    {rows}
                </tbody>
            </table>

            <div class="footer">
                This is a system-generated payment receipt.
                <br>
                Thank you for choosing {safe(payment.company)}.
            </div>

        </div>

    </body>
    </html>
    """


@frappe.whitelist(methods=["GET"])
def download_staff_receipt(payment_name):

    user = frappe.session.user

    if (
        user == "Guest"
        or frappe.db.get_value(
            "User", user, "user_type"
        ) != "System User"
    ):
        frappe.throw(
            "Staff access required.",
            frappe.PermissionError
        )

    payment = frappe.get_doc(
        "Payment Entry",
        payment_name
    )

    payment.check_permission("read")

    validate_receipt_payment(payment)

    allocations = get_receipt_allocations(payment)

    html = render_receipt(payment, allocations)

    pdf = get_pdf(
        html,
        options={
            "page-size": "A4",
            "margin-top": "10mm",
            "margin-bottom": "10mm",
            "margin-left": "10mm",
            "margin-right": "10mm",
        }
    )

    frappe.local.response.filename = (
        f"Receipt-{payment.name}.pdf"
    )

    frappe.local.response.filecontent = pdf
    frappe.local.response.type = "download"
