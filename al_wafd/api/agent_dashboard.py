import frappe
from al_wafd.api.agent_alerts import get_scoped_alerts

from al_wafd.api.agent_auth import get_logged_in_agent


@frappe.whitelist(methods=["GET"])
def get_dashboard():

    agent = get_logged_in_agent()

    assignments = frappe.get_all(
        "Agent Customer Assignment",
        filters={
            "travel_agent": agent.name,
            "status": "Active",
        },
        pluck="customer",
        limit_page_length=0,
    )

    customers = list(set(assignments))

    result = {
        "agent_name": agent.agent_name,
        "company_name": agent.company_name,
        "total_clients": len(customers),
        "active_clients": 0,
        "pending_quotes": 0,
        "active_bookings": 0,
        "client_alerts": 0,
        "recent_enquiries": [],
        "recent_bookings": [],
        "alerts": [],
    }

    if not customers:
        return result

    filters = {
        "travel_agent": agent.name,
        "customer": ["in", customers],
    }

    result["pending_quotes"] = frappe.db.count(
        "Travel Enquiry",
        {
            **filters,
            "enquiry_status": [
                "in", ["New", "Under Review", "Quotation Sent"]
            ],
        },
    )

    active_bookings = frappe.get_all(
        "Travel Booking",
        filters={
            **filters,
            "booking_status": [
                "in",
                ["Pending", "Awaiting Payment", "Confirmed", "In Progress"]
            ],
        },
        fields=["name", "customer"],
        limit_page_length=0,
    )

    result["active_bookings"] = len(active_bookings)

    result["active_clients"] = len({
        row.customer for row in active_bookings
    })

    result["recent_enquiries"] = frappe.get_all(
        "Travel Enquiry",
        filters=filters,
        fields=[
            "name",
            "customer",
            "destination_country",
            "enquiry_date",
            "enquiry_status",
        ],
        order_by="creation desc",
        limit_page_length=10,
    )

    result["recent_bookings"] = frappe.get_all(
        "Travel Booking",
        filters=filters,
        fields=[
            "name",
            "customer",
            "destination_country",
            "departure_date",
            "booking_status",
            "payment_status",
        ],
        order_by="creation desc",
        limit_page_length=10,
    )

    alert_data = get_scoped_alerts(
        agent,
        page_length=10,
    )

    result["client_alerts"] = alert_data["total"]
    result["critical_alerts"] = alert_data["critical"]
    result["alerts"] = alert_data["alerts"]

    return result


# AL WAFD DASHBOARD DRILLDOWN

@frappe.whitelist(methods=["GET"])
def get_dashboard_records(category):

    agent = get_logged_in_agent()

    allowed = {
        "assigned_clients",
        "active_clients",
        "pending_quotes",
        "active_bookings",
    }

    if category not in allowed:
        frappe.throw("Invalid dashboard category.")

    customers = list(set(frappe.get_all(
        "Agent Customer Assignment",
        filters={
            "travel_agent": agent.name,
            "status": "Active",
        },
        pluck="customer",
        limit_page_length=0,
    )))

    if not customers:
        return []

    filters = {
        "travel_agent": agent.name,
        "customer": ["in", customers],
    }

    active_filters = {
        **filters,
        "booking_status": [
            "in",
            ["Pending", "Awaiting Payment", "Confirmed", "In Progress"]
        ],
    }

    if category == "active_clients":
        customers = list(set(frappe.get_all(
            "Travel Booking",
            filters=active_filters,
            pluck="customer",
            limit_page_length=0,
        )))

    if category in ("assigned_clients", "active_clients"):
        if not customers:
            return []

        return frappe.get_all(
            "Customer",
            filters={"name": ["in", customers]},
            fields=["name", "customer_name"],
            order_by="customer_name asc",
            limit_page_length=0,
        )

    if category == "pending_quotes":
        return frappe.get_all(
            "Travel Enquiry",
            filters={
                **filters,
                "enquiry_status": [
                    "in",
                    ["New", "Under Review", "Quotation Sent"]
                ],
            },
            fields=[
                "name",
                "customer",
                "destination_country",
                "enquiry_date",
                "enquiry_status",
            ],
            order_by="creation desc",
            limit_page_length=0,
        )

    if category == "active_bookings":
        return frappe.get_all(
            "Travel Booking",
            filters=active_filters,
            fields=[
                "name",
                "customer",
                "destination_country",
                "departure_date",
                "booking_status",
                "payment_status",
            ],
            order_by="creation desc",
            limit_page_length=0,
        )
