import frappe


def get_logged_in_agent():

    user = frappe.session.user

    if not user or user in ("Guest", "Administrator"):
        frappe.throw(
            "Agent authentication required.",
            frappe.PermissionError
        )

    user_record = frappe.db.get_value(
        "User",
        user,
        ["enabled", "user_type"],
        as_dict=True
    )

    if (
        not user_record
        or not user_record.enabled
        or user_record.user_type != "Website User"
    ):
        frappe.throw(
            "Invalid agent account.",
            frappe.PermissionError
        )

    roles = set(frappe.get_roles(user))

    if "Agent Portal" not in roles:
        frappe.throw(
            "Agent Portal access denied.",
            frappe.PermissionError
        )

    restricted_roles = {
        "System Manager",
        "Travel Manager",
        "Travel Staff",
    }

    if roles.intersection(restricted_roles):
        frappe.throw(
            "Staff accounts cannot use Agent Portal.",
            frappe.PermissionError
        )

    if frappe.db.exists(
        "Portal User",
        {
            "user": user,
            "parenttype": "Customer",
            "parentfield": "portal_users",
        },
    ):
        frappe.throw(
            "Agent and customer accounts must be separate.",
            frappe.PermissionError
        )

    agents = frappe.get_all(
        "Travel Agent",
        filters={"user": user},
        fields=[
            "name",
            "agent_name",
            "company_name",
            "status",
        ],
        limit_page_length=2
    )

    if len(agents) != 1 or agents[0].status != "Active":
        frappe.throw(
            "No valid active agent account found.",
            frappe.PermissionError
        )

    return agents[0]


@frappe.whitelist(methods=["GET"])
def my_agent_profile():

    agent = get_logged_in_agent()

    return {
        "agent": agent.name,
        "agent_name": agent.agent_name,
        "company_name": agent.company_name,
        "status": agent.status,
        "portal_type": "agent",
    }
