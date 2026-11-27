
import re
import frappe


def safe_color(value, fallback):
    if value and re.fullmatch(r"#[0-9a-fA-F]{6}", value):
        return value
    return fallback


def public_image(value):
    if value and value.startswith("/files/"):
        return value
    return None


@frappe.whitelist(allow_guest=True, methods=["GET"])
def get_portal_config():

    settings = frappe.get_single("Al Wafd Settings")

    return {
        "brand_name": settings.brand_name or "Al Wafd",
        "brand_logo": public_image(settings.brand_logo),
        "primary_color": safe_color(
            settings.primary_color, None
        ),
        "secondary_color": safe_color(
            settings.secondary_color, None
        ),
        "portal_favicon": public_image(
            settings.portal_favicon
        ),
        "currency": settings.currency,
        "support_email": settings.support_email,
        "support_phone": settings.support_phone,
        "support_whatsapp": settings.support_whatsapp,
    }
