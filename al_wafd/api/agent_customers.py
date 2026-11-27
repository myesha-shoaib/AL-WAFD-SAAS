import frappe

from frappe.utils import cint
from al_wafd.api.agent_auth import get_logged_in_agent


def require_assigned_customer(customer, lock=False):

    agent = get_logged_in_agent()

    if not isinstance(customer, str) or not customer.strip():
        frappe.throw(
            "Invalid customer.",
            frappe.PermissionError
        )

    assignment = frappe.db.get_value(
        "Agent Customer Assignment",
        {
            "travel_agent": agent.name,
            "customer": customer,
            "status": "Active",
        },
        "name",
        cache=False,
        for_update=lock,
    )

    if not assignment:
        frappe.throw(
            "Customer access denied.",
            frappe.PermissionError
        )

    return agent


@frappe.whitelist(methods=["GET"])
def my_customers(start=0, page_length=50):

    agent = get_logged_in_agent()

    start = max(0, cint(start))
    page_length = max(1, min(cint(page_length) or 50, 100))

    filters = {
        "travel_agent": agent.name,
        "status": "Active",
    }

    assignments = frappe.get_all(
        "Agent Customer Assignment",
        filters=filters,
        fields=["customer", "assignment_date"],
        order_by="assignment_date desc, name asc",
        limit_start=start,
        limit_page_length=page_length,
    )

    customer_names = [
        row.customer for row in assignments
    ]

    customers = {}

    if customer_names:

        records = frappe.get_all(
            "Customer",
            filters={
                "name": ["in", customer_names]
            },
            fields=["name", "customer_name"],
            limit_page_length=page_length,
        )

        customers = {
            row.name: row for row in records
        }

    result = []

    for assignment in assignments:

        customer = customers.get(assignment.customer)

        if not customer:
            continue

        result.append({
            "customer": customer.name,
            "customer_name": customer.customer_name,
            "assignment_date": assignment.assignment_date,
        })

    return {
        "customers": result,
        "total": frappe.db.count(
            "Agent Customer Assignment",
            filters
        ),
        "start": start,
        "page_length": page_length,
    }


@frappe.whitelist(methods=["GET"])
def customer_summary(customer):

    require_assigned_customer(customer)

    record = frappe.db.get_value(
        "Customer",
        customer,
        ["name", "customer_name"],
        as_dict=True
    )

    if not record:
        frappe.throw("Customer unavailable.")

    return {
        "customer": record.name,
        "customer_name": record.customer_name,
    }
