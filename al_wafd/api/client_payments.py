import frappe
from al_wafd.api.client_portal import get_logged_in_customer


@frappe.whitelist(methods=["GET"])
def my_payments(booking=None):
    customer = get_logged_in_customer()

    if not customer:
        frappe.throw("Customer account not found.", frappe.PermissionError)

    filters = {
        "customer": customer,
        "docstatus": 1,
    }

    if booking:

        if not frappe.db.exists(
            "Travel Booking",
            {
                "name": booking,
                "customer": customer,
            },
        ):
            frappe.throw(
                "Booking not available.",
                frappe.PermissionError,
            )

        filters["custom_travel_booking"] = booking

    invoices = frappe.get_all(
        "Sales Invoice",
        filters=filters,
        fields=[
            "name",
            "posting_date",
            "due_date",
            "currency",
            "grand_total",
            "outstanding_amount",
            "status",
            "custom_travel_booking",
        ],
        order_by="posting_date desc",
        limit_page_length=100,
    )

    invoice_names = [row.name for row in invoices]

    payments = []

    if invoice_names:
        references = frappe.get_all(
            "Payment Entry Reference",
            filters={
                "reference_doctype": "Sales Invoice",
                "reference_name": ["in", invoice_names],
            },
            fields=[
                "parent",
                "reference_name",
                "allocated_amount",
            ],
        )

        payment_names = list(set(row.parent for row in references))

        if payment_names:
            entries = frappe.get_all(
                "Payment Entry",
                filters={
                    "name": ["in", payment_names],
                    "docstatus": 1,
                    "payment_type": "Receive",
                    "party_type": "Customer",
                    "party": customer,
                },
                fields=[
                    "name",
                    "posting_date",
                    "paid_amount",
                    "received_amount",
                    "paid_to_account_currency",
                    "mode_of_payment",
                ],
            )

            entry_map = {row.name: row for row in entries}

            for ref in references:
                entry = entry_map.get(ref.parent)

                if entry:
                    payments.append({
                        "payment_entry": entry.name,
                        "invoice": ref.reference_name,
                        "posting_date": entry.posting_date,
                        "allocated_amount": ref.allocated_amount,
                        "currency": entry.paid_to_account_currency,
                        "mode_of_payment": entry.mode_of_payment,
                    })

    return {
        "invoices": invoices,
        "payments": payments,
    }



@frappe.whitelist(methods=["GET"])
def download_receipt(payment_name):
    customer = get_logged_in_customer()

    if not customer:
        frappe.throw("Customer account not found.", frappe.PermissionError)

    payment = frappe.db.get_value(
        "Payment Entry",
        {
            "name": payment_name,
            "docstatus": 1,
            "payment_type": "Receive",
            "party_type": "Customer",
            "party": customer,
        },
        ["name"],
        as_dict=True,
    )

    if not payment:
        frappe.throw("Receipt not available.", frappe.PermissionError)

    # Only payments allocated to this customer's submitted invoices
    # should be exposed through the client portal.
    invoice_names = frappe.get_all(
        "Sales Invoice",
        filters={"customer": customer, "docstatus": 1},
        pluck="name",
        limit_page_length=0,
    )

    if not invoice_names:
        frappe.throw("Receipt not available.", frappe.PermissionError)

    linked = frappe.db.exists(
        "Payment Entry Reference",
        {
            "parent": payment_name,
            "parenttype": "Payment Entry",
            "reference_doctype": "Sales Invoice",
            "reference_name": ["in", invoice_names],
        },
    )

    if not linked:
        frappe.throw("Receipt not available.", frappe.PermissionError)

    from frappe.utils.pdf import get_pdf

    from html import escape

    def safe(value):
        return escape(str(value if value is not None else ""))

    payment_doc = frappe.get_doc("Payment Entry", payment_name)

    customer_name = frappe.db.get_value(
        "Customer", customer, "customer_name"
    ) or customer

    currency = payment_doc.paid_to_account_currency or ""
    amount = frappe.utils.fmt_money(
        payment_doc.received_amount,
        currency=currency,
    )

    invoice_rows = ""

    for row in payment_doc.references:
        if (
            row.reference_doctype == "Sales Invoice"
            and row.reference_name in invoice_names
        ):
            invoice_currency = frappe.db.get_value(
                "Sales Invoice", row.reference_name, "currency"
            )

            allocated = frappe.utils.fmt_money(
                row.allocated_amount,
                currency=invoice_currency,
            )

            invoice_rows += f"""
                <tr>
                    <td>{safe(row.reference_name)}</td>
                    <td>{safe(allocated)}</td>
                </tr>
            """

    html = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <style>
            body {{
                font-family: Arial, sans-serif;
                color: #17324d;
                padding: 35px;
                font-size: 13px;
            }}

            .header {{
                border-bottom: 3px solid #c6a46a;
                padding-bottom: 20px;
                margin-bottom: 30px;
            }}

            h1 {{
                font-size: 32px;
                margin: 0;
            }}

            h2 {{
                font-size: 22px;
                margin-bottom: 25px;
            }}

            .amount {{
                background: #f1f5f9;
                padding: 22px;
                margin: 25px 0;
                border-radius: 8px;
            }}

            .amount strong {{
                font-size: 28px;
            }}

            table {{
                width: 100%;
                border-collapse: collapse;
                margin: 20px 0;
            }}

            td, th {{
                padding: 12px;
                border-bottom: 1px solid #e2e8f0;
                text-align: left;
            }}

            th {{
                background: #17324d;
                color: white;
            }}

            .footer {{
                margin-top: 50px;
                border-top: 1px solid #ddd;
                padding-top: 20px;
                color: #64748b;
                text-align: center;
                font-size: 11px;
            }}
        </style>
    </head>
    <body>
        <div class="header">
            <h1>AL WAFD</h1>
            <p>TRAVEL MANAGEMENT</p>
        </div>

        <h2>PAYMENT RECEIPT</h2>

        <table>
            <tr>
                <td>Receipt Number</td>
                <td>{safe(payment_doc.name)}</td>
            </tr>
            <tr>
                <td>Company</td>
                <td>{safe(payment_doc.company)}</td>
            </tr>
            <tr>
                <td>Customer</td>
                <td>{safe(customer_name)}</td>
            </tr>
            <tr>
                <td>Payment Date</td>
                <td>{safe(payment_doc.posting_date)}</td>
            </tr>
            <tr>
                <td>Payment Method</td>
                <td>{safe(payment_doc.mode_of_payment or "Not specified")}</td>
            </tr>
        </table>

        <div class="amount">
            <p>Total Amount Received</p>
            <strong>{safe(amount)}</strong>
        </div>

        <h3>Invoice Allocation</h3>

        <table>
            <thead>
                <tr>
                    <th>Invoice Number</th>
                    <th>Allocated Amount</th>
                </tr>
            </thead>
            <tbody>
                {invoice_rows}
            </tbody>
        </table>

        <div class="footer">
            This is a system-generated payment receipt.
            <br>
            Thank you for choosing Al Wafd.
        </div>
    </body>
    </html>
    """

    pdf = get_pdf(html)

    frappe.local.response.filename = f"{payment_name}.pdf"
    frappe.local.response.filecontent = pdf
    frappe.local.response.type = "download"
