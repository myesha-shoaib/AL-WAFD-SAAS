
import frappe
from frappe.utils import flt


def execute(filters=None):

    filters = frappe._dict(filters or {})

    allowed_roles = {
        "System Manager",
        "Accounts Manager",
    }

    if not allowed_roles.intersection(frappe.get_roles()):
        frappe.throw("Access denied.", frappe.PermissionError)

    for dt in (
        "Travel Booking",
        "Sales Invoice",
        "Purchase Invoice",
        "Company",
    ):
        if not frappe.has_permission(dt, "read"):
            frappe.throw(
                f"Read permission required for {dt}.",
                frappe.PermissionError
            )

    if not filters.company:
        frappe.throw("Please select a company.")

    company = frappe.get_doc("Company", filters.company)
    company.check_permission("read")

    currency = company.default_currency

    from frappe.model import get_permitted_fields

    required_fields = {
        "Travel Booking": {
            "name", "customer", "destination_country",
            "departure_date", "booking_status", "quotation"
        },
        "Sales Invoice": {
            "name", "company", "docstatus",
            "custom_travel_booking", "base_net_total"
        },
        "Purchase Invoice": {
            "name", "company", "docstatus",
            "custom_travel_booking", "base_net_total"
        },
        "Quotation": {"name", "company"},
        "Company": {"name", "default_currency"},
    }

    for dt, required in required_fields.items():

        if not frappe.has_permission(dt, "read"):
            frappe.throw(
                f"Read permission required for {dt}.",
                frappe.PermissionError
            )

        allowed = set(get_permitted_fields(
            dt,
            user=frappe.session.user,
            permission_type="read"
        ))

        if not required.issubset(allowed):
            frappe.throw(
                f"Required field access missing for {dt}.",
                frappe.PermissionError
            )

    booking_filters = {}

    if filters.travel_booking:
        booking_filters["name"] = filters.travel_booking

    if filters.customer:
        booking_filters["customer"] = filters.customer

    bookings = frappe.get_list(
        "Travel Booking",
        filters=booking_filters,
        fields=[
            "name",
            "customer",
            "destination_country",
            "departure_date",
            "booking_status",
            "quotation",
        ],
        order_by="departure_date desc",
        limit_page_length=0,
    )

    quotation_names = list({
        row.quotation for row in bookings
        if row.quotation
    })

    quotation_companies = {}

    for start in range(0, len(quotation_names), 200):

        rows = frappe.get_list(
            "Quotation",
            filters={
                "name": [
                    "in", quotation_names[start:start + 200]
                ]
            },
            fields=["name", "company"],
            limit_page_length=0
        )

        quotation_companies.update({
            row.name: row.company for row in rows
        })

    bookings = [
        row for row in bookings
        if quotation_companies.get(row.quotation)
        == filters.company
    ]

    booking_names = [row.name for row in bookings]

    revenue = {}
    costs = {}
    sales_count = {}
    purchase_count = {}

    for start in range(0, len(booking_names), 200):

        batch = booking_names[start:start + 200]

        for dt, totals, counts in (
            ("Sales Invoice", revenue, sales_count),
            ("Purchase Invoice", costs, purchase_count),
        ):

            rows = frappe.get_list(
                dt,
                filters={
                    "docstatus": 1,
                    "company": filters.company,
                    "custom_travel_booking": ["in", batch],
                },
                fields=[
                    "name",
                    "custom_travel_booking",
                    "base_net_total",
                ],
                limit_page_length=0,
            )

            for row in rows:

                key = row.custom_travel_booking

                totals[key] = (
                    totals.get(key, 0)
                    + flt(row.base_net_total)
                )

                counts[key] = counts.get(key, 0) + 1

    data = []

    for booking in bookings:

        key = booking.name

        si_count = sales_count.get(key, 0)
        pi_count = purchase_count.get(key, 0)

        net_revenue = (
            flt(revenue.get(key)) if si_count else None
        )

        direct_cost = (
            flt(costs.get(key)) if pi_count else None
        )

        margin = (
            net_revenue - direct_cost
            if si_count and pi_count else None
        )

        margin_percent = (
            margin / net_revenue * 100
            if margin is not None
            and net_revenue > 0
            else None
        )

        if not si_count and not pi_count:
            coverage = "No Linked Invoices"

        elif not si_count:
            coverage = "Revenue Not Recorded"

        elif not pi_count:
            coverage = "Cost Not Recorded"

        else:
            coverage = "Recorded - Provisional"

        data.append({
            "travel_booking": key,
            "customer": booking.customer,
            "destination_country": booking.destination_country,
            "departure_date": booking.departure_date,
            "booking_status": booking.booking_status,
            "currency": currency,
            "revenue": net_revenue,
            "direct_cost": direct_cost,
            "margin": margin,
            "margin_percent": margin_percent,
            "sales_invoices": si_count,
            "purchase_invoices": pi_count,
            "costing_status": coverage,
        })

    columns = get_columns()

    revenue_values = [
        row["revenue"] for row in data
        if row["revenue"] is not None
    ]

    cost_values = [
        row["direct_cost"] for row in data
        if row["direct_cost"] is not None
    ]

    total_revenue = sum(revenue_values) if revenue_values else None

    total_cost = sum(cost_values) if cost_values else None

    margin_rows = [
        row for row in data
        if row["margin"] is not None
    ]

    total_margin = sum(
        row["margin"] for row in margin_rows
    ) if margin_rows else None

    summary = [
        {
            "label": "Recorded Revenue",
            "value": total_revenue if total_revenue is not None else "N/A",
            "datatype": "Currency" if total_revenue is not None else "Data",
            "currency": currency,
            "indicator": "Blue",
        },
        {
            "label": "Recorded Direct Cost",
            "value": total_cost if total_cost is not None else "N/A",
            "datatype": "Currency" if total_cost is not None else "Data",
            "currency": currency,
            "indicator": "Orange",
        },
        {
            "label": "Comparable Bookings Margin",
            "value": total_margin if total_margin is not None else "N/A",
            "datatype": "Currency" if total_margin is not None else "Data",
            "currency": currency,
            "indicator": (
                "Orange" if total_margin is None
                else "Green" if total_margin >= 0
                else "Red"
            ),
        },
        {
            "label": "Bookings Without Recorded Cost",
            "value": sum(
                1 for row in data
                if not row["purchase_invoices"]
            ),
            "datatype": "Int",
            "indicator": "Orange",
        },
    ]

    message = (
        "Invoice-based provisional margin. Only submitted, "
        "linked and permitted invoices are included. "
        "Unallocated costs, overheads and other accounting "
        "entries are excluded. Recorded costs do not guarantee "
        "complete costing. Margin is unavailable where either "
        "revenue or cost invoices are missing. Summary margin "
        "includes only bookings with both invoice types. "
        "Company is determined from the linked quotation. "
        "Results reflect records visible to the current user."
    )

    return columns, data, message, None, summary


def get_columns():

    return [
        {
            "label": "Travel Booking",
            "fieldname": "travel_booking",
            "fieldtype": "Link",
            "options": "Travel Booking",
            "width": 170,
        },
        {
            "label": "Customer",
            "fieldname": "customer",
            "fieldtype": "Link",
            "options": "Customer",
            "width": 180,
        },
        {
            "label": "Destination",
            "fieldname": "destination_country",
            "fieldtype": "Link",
            "options": "Country",
            "width": 130,
        },
        {
            "label": "Departure",
            "fieldname": "departure_date",
            "fieldtype": "Date",
            "width": 110,
        },
        {
            "label": "Booking Status",
            "fieldname": "booking_status",
            "fieldtype": "Data",
            "width": 130,
        },
        {
            "label": "Currency",
            "fieldname": "currency",
            "fieldtype": "Link",
            "options": "Currency",
            "width": 90,
        },
        *[
            {
                "label": label,
                "fieldname": field,
                "fieldtype": "Currency",
                "options": "currency",
                "width": 150,
            }
            for label, field in (
                ("Net Revenue", "revenue"),
                ("Direct Cost", "direct_cost"),
                ("Recorded Invoice Margin", "margin"),
            )
        ],
        {
            "label": "Margin %",
            "fieldname": "margin_percent",
            "fieldtype": "Percent",
            "width": 100,
        },
        {
            "label": "Sales Invoices",
            "fieldname": "sales_invoices",
            "fieldtype": "Int",
            "width": 110,
        },
        {
            "label": "Purchase Invoices",
            "fieldname": "purchase_invoices",
            "fieldtype": "Int",
            "width": 120,
        },
        {
            "label": "Costing Status",
            "fieldname": "costing_status",
            "fieldtype": "Data",
            "width": 240,
        },
    ]
