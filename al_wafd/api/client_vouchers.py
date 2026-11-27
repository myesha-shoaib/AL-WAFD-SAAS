import frappe
from al_wafd.api.client_portal import get_logged_in_customer


@frappe.whitelist(methods=["GET"])
def my_vouchers():
    customer = get_logged_in_customer()

    if not customer:
        frappe.throw("Customer account not found.", frappe.PermissionError)

    return frappe.get_all(
        "Travel Voucher",
        filters={
            "customer": customer,
            "status": "Issued",
        },
        fields=[
            "name",
            "travel_booking",
            "voucher_type",
            "voucher_number",
            "service_date",
            "provider",
            "description",
        ],
        order_by="creation desc",
        limit_page_length=100,
    )


@frappe.whitelist(methods=["GET"])
def download_voucher(voucher_name):
    customer = get_logged_in_customer()

    if not customer:
        frappe.throw("Customer account not found.", frappe.PermissionError)

    voucher = frappe.db.get_value(
        "Travel Voucher",
        {
            "name": voucher_name,
            "customer": customer,
            "status": "Issued",
        },
        ["voucher_file"],
        as_dict=True,
    )

    if not voucher or not voucher.voucher_file:
        frappe.throw("Voucher not available.", frappe.PermissionError)

    file = frappe.db.get_value(
        "File",
        {
            "file_url": voucher.voucher_file,
            "is_private": 1,
        },
        ["name"],
        as_dict=True,
    )

    if not file:
        frappe.throw("Private voucher file not found.")

    from frappe.utils.file_manager import get_file

    filename, content = get_file(voucher.voucher_file)

    frappe.local.response.filename = filename
    frappe.local.response.filecontent = content
    frappe.local.response.type = "download"
