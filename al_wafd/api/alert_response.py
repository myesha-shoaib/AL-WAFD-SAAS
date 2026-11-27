import frappe
from frappe import _
from frappe.utils import now_datetime


def resolve_alert(alert_name, remarks=None):
    """Internal automatic resolution helper."""

    alert = frappe.get_doc("Smart Alert", alert_name)

    if alert.status not in ("Pending", "Sent"):
        return

    frappe.db.set_value(
        "Smart Alert",
        alert.name,
        {
            "status": "Resolved",
            "resolved_by": frappe.session.user,
            "resolved_on": now_datetime(),
            "resolution_source": "Automatic",
            "resolution_remarks": (
                remarks or "Resolved automatically by system."
            ),
        },
    )


@frappe.whitelist(methods=["POST"])
def acknowledge_alert(alert_name):

    allowed_roles = {
        "Travel Staff",
        "Travel Manager",
        "System Manager",
    }

    if (
        frappe.session.user != "Administrator"
        and not allowed_roles.intersection(frappe.get_roles())
    ):
        frappe.throw(
            _("Not permitted to acknowledge alerts."),
            frappe.PermissionError,
        )

    alert = frappe.get_doc("Smart Alert", alert_name)

    alert.check_permission("read")

    account = frappe.db.get_value(
        "User",
        frappe.session.user,
        ["enabled", "user_type"],
        as_dict=True
    )

    if (
        not account
        or not account.enabled
        or account.user_type != "System User"
    ):
        frappe.throw(
            _("Staff access required."),
            frappe.PermissionError
        )

    frappe.db.sql(
        "SELECT name FROM `tabSmart Alert` "
        "WHERE name = %s FOR UPDATE",
        (alert_name,)
    )

    alert.reload()
    alert.check_permission("read")

    if alert.status not in ("Pending", "Sent"):
        frappe.throw(_("Only active alerts can be acknowledged."))

    if alert.acknowledged_on:
        return {
            "acknowledged_by": alert.acknowledged_by,
            "acknowledged_on": alert.acknowledged_on,
            "message": "Alert already acknowledged.",
        }

    timestamp = now_datetime()

    frappe.db.set_value(
        "Smart Alert",
        alert.name,
        {
            "acknowledged_by": frappe.session.user,
            "acknowledged_on": timestamp,
        },
    )

    return {
        "acknowledged_by": frappe.session.user,
        "acknowledged_on": timestamp,
        "message": "Alert acknowledged successfully.",
    }
