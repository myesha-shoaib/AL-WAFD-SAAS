import frappe
from frappe import _
from frappe.utils import getdate, today

from .delivery_tracking import enrich_delivery_details


def execute(filters=None):

    filters = frappe._dict(filters or {})

    roles = {
        "System Manager",
        "Travel Manager",
        "Travel Staff",
    }

    if (
        frappe.session.user != "Administrator"
        and not roles.intersection(frappe.get_roles())
    ):
        frappe.throw(_("Not permitted."), frappe.PermissionError)

    if not frappe.has_permission("Smart Alert", "read"):
        frappe.throw(_("Not permitted."), frappe.PermissionError)

    conditions = {}

    if filters.from_date and filters.to_date:
        if getdate(filters.from_date) > getdate(filters.to_date):
            frappe.throw(_("From Date cannot be after To Date."))

    if filters.from_date and filters.to_date:
        conditions["alert_date"] = [
            "between",
            [filters.from_date, filters.to_date],
        ]
    elif filters.from_date:
        conditions["alert_date"] = [">=", filters.from_date]
    elif filters.to_date:
        conditions["alert_date"] = ["<=", filters.to_date]

    for field in (
        "customer",
        "alert_type",
        "priority",
        "travel_booking",
    ):
        if filters.get(field):
            conditions[field] = filters.get(field)

    if filters.status == "Active":
        conditions["status"] = ["in", ["Pending", "Sent"]]
    elif filters.status:
        conditions["status"] = filters.status

    data = frappe.get_list(
        "Smart Alert",
        filters=conditions,
        fields=[
            "name",
            "alert_type",
            "customer",
            "traveller_profile",
            "travel_booking",
            "alert_date",
            "due_date",
            "priority",
            "status",
            "acknowledged_by",
            "acknowledged_on",
            "resolved_by",
            "resolved_on",
            "resolution_source",
            "message",
        ],
        limit_page_length=0,
        order_by="alert_date desc",
    )

    priority_order = {
        "Critical": 0,
        "High": 1,
        "Medium": 2,
        "Low": 3,
    }

    data.sort(
        key=lambda row: (
            priority_order.get(row.priority, 9),
            str(row.due_date or "9999-12-31"),
        )
    )

    current_date = getdate(today())

    for row in data:

        active = row.status in ("Pending", "Sent")

        row.response_status = (
            "Resolved" if row.status == "Resolved"
            else "Cancelled" if row.status == "Cancelled"
            else "Acknowledged" if row.acknowledged_on
            else "Awaiting Response"
        )

        row.overdue_days = (
            max(0, (current_date - getdate(row.due_date)).days)
            if active and row.due_date
            else 0
        )

    active = [
        row for row in data
        if row.status in ("Pending", "Sent")
    ]

    summary = [
        {
            "label": _("Total Alerts"),
            "value": len(data),
            "datatype": "Int",
            "indicator": "Blue",
        },
        {
            "label": _("Active Alerts"),
            "value": len(active),
            "datatype": "Int",
            "indicator": "Orange",
        },
        {
            "label": _("Critical Alerts"),
            "value": sum(
                row.priority == "Critical" for row in active
            ),
            "datatype": "Int",
            "indicator": "Red",
        },
        {
            "label": _("Awaiting Response"),
            "value": sum(
                not row.acknowledged_on for row in active
            ),
            "datatype": "Int",
            "indicator": "Orange",
        },
        {
            "label": _("Resolved Alerts"),
            "value": sum(
                row.status == "Resolved" for row in data
            ),
            "datatype": "Int",
            "indicator": "Green",
        },
    ]

    enrich_delivery_details(data)

    return get_columns(), data, None, None, summary


def get_columns():

    definitions = [
        ("Alert", "name", "Link", "Smart Alert", 170),
        ("Alert Type", "alert_type", "Data", None, 200),
        ("Customer", "customer", "Link", "Customer", 180),
        ("Traveller", "traveller_profile", "Link", "Traveller Profile", 160),
        ("Booking", "travel_booking", "Link", "Travel Booking", 160),
        ("Priority", "priority", "Data", None, 100),
        ("Status", "status", "Data", None, 100),
        ("Response", "response_status", "Data", None, 160),
        ("Alert Date", "alert_date", "Date", None, 110),
        ("Due Date", "due_date", "Date", None, 110),
        ("Overdue Days", "overdue_days", "Int", None, 110),
        ("Acknowledged By", "acknowledged_by", "Link", "User", 180),
        ("Acknowledged On", "acknowledged_on", "Datetime", None, 170),
        ("Resolved By", "resolved_by", "Link", "User", 180),
        ("Resolved On", "resolved_on", "Datetime", None, 170),
        ("Resolution Source", "resolution_source", "Data", None, 130),
        ("Travel Agent", "travel_agent", "Link", "Travel Agent", 170),
        ("Email Recipients", "email_recipients", "Data", None, 240),
        ("Email Status", "email_status", "Data", None, 300),
        ("WhatsApp Recipients", "whatsapp_recipients", "Data", None, 220),
        ("WhatsApp Status", "whatsapp_status", "Data", None, 300),
        ("WhatsApp Submitted", "whatsapp_sent_on", "Datetime", None, 170),
        ("WhatsApp Delivered", "whatsapp_delivered_on", "Datetime", None, 170),
        ("WhatsApp Read", "whatsapp_read_on", "Datetime", None, 170),
        ("Message", "message", "Data", None, 350),
    ]

    return [
        {
            "label": _(label),
            "fieldname": fieldname,
            "fieldtype": fieldtype,
            "options": options,
            "width": width,
        }
        for label, fieldname, fieldtype, options, width
        in definitions
    ]
