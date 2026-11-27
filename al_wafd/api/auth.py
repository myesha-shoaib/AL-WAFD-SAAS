import frappe
from frappe import _


@frappe.whitelist()
def get_current_user_roles():
    """Return roles for the authenticated session user."""

    user = frappe.session.user

    if not user or user == "Guest":
        frappe.throw(
            _("Login required."),
            frappe.PermissionError,
        )

    roles = frappe.get_roles(user)

    return {
        "user": user,
        "roles": roles,
        "can_verify_documents": (
            user == "Administrator"
            or "System Manager" in roles
            or "Travel Manager" in roles
        ),
    }


def enforce_client_otp_login(login_manager):

    from frappe.utils import cint

    if not cint(
        frappe.db.get_single_value(
            "Al Wafd WhatsApp Settings",
            "otp_enabled",
        )
    ):
        return

    user = login_manager.user

    if not user or user in ("Guest", "Administrator"):
        return

    user_type = frappe.db.get_value(
        "User",
        user,
        "user_type",
    )

    if user_type != "Website User":
        return

    customer_mapping = frappe.db.exists(
        "Portal User",
        {
            "user": user,
            "parenttype": "Customer",
            "parentfield": "portal_users",
        },
    )

    if not customer_mapping:
        return

    if frappe.flags.get("al_wafd_otp_verified_user") == user:
        return

    frappe.throw(
        _("Please sign in using WhatsApp verification."),
        frappe.AuthenticationError,
    )
