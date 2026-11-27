import frappe
from al_wafd.api.client_portal import get_logged_in_customer


@frappe.whitelist(methods=["GET"])
def my_alerts():
    customer = get_logged_in_customer()

    if not customer:
        frappe.throw("Customer account not found.", frappe.PermissionError)

    alerts = frappe.get_all(
        "Smart Alert",
        filters={
            "customer": customer,
            "status": ["in", ["Pending", "Sent"]],
            "alert_type": ["!=", "Quote Gone Quiet"],
            "alert_key": ["not like", "visa_pending:%:staff:%"],
        },
        fields=[
            "name",
            "alert_type",
            "travel_booking",
            "traveller_profile",
            "alert_date",
            "due_date",
            "priority",
            "status",
            "message",
        ],
        order_by="creation desc",
        limit_page_length=0,
    )

    priority_order = {
        "Critical": 0,
        "High": 1,
        "Medium": 2,
        "Low": 3,
    }

    alerts.sort(
        key=lambda alert: (
            0 if (
                alert.alert_type == "Passport Expiry"
                and alert.priority == "Critical"
            ) else 1,
            priority_order.get(alert.priority, 9),
            str(alert.due_date or "9999-12-31"),
        )
    )

    return alerts[:100]
