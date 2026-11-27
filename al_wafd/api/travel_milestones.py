import frappe

from frappe.utils import cint, getdate, now_datetime, today


AUTHORIZED_ROLES = {
    "System Manager",
    "Travel Manager",
    "Travel Staff",
}


def require_staff():

    user = frappe.session.user

    if user == "Administrator":
        return

    roles = set(frappe.get_roles(user))

    if not roles.intersection(AUTHORIZED_ROLES):
        frappe.throw(
            "Only authorized travel staff can update milestones.",
            frappe.PermissionError,
        )


def update_confirmation(
    doc,
    status_field,
    date_field,
    user_field,
    confirmed_value,
):

    previous = doc.get_doc_before_save()

    old_status = previous.get(status_field) if previous else None
    new_status = doc.get(status_field)

    if (old_status or "") != (new_status or ""):

        require_staff()

        if new_status == confirmed_value:
            doc.set(date_field, now_datetime())
            doc.set(user_field, frappe.session.user)
        else:
            doc.set(date_field, None)
            doc.set(user_field, None)

    else:

        doc.set(
            date_field,
            previous.get(date_field) if previous else None,
        )

        doc.set(
            user_field,
            previous.get(user_field) if previous else None,
        )


def get_issued_vouchers(booking, customer):

    vouchers = frappe.get_all(
        "Travel Voucher",
        filters={
            "travel_booking": booking,
            "customer": customer,
            "status": "Issued",
        },
        fields=[
            "name",
            "voucher_type",
            "voucher_file",
        ],
    )

    valid = []

    for voucher in vouchers:

        if not voucher.voucher_file:
            continue

        if frappe.db.exists(
            "File",
            {
                "file_url": voucher.voucher_file,
                "is_private": 1,
            },
        ):
            valid.append(voucher)

    return valid


def validate_booking_milestones(doc, method=None):

    hotel_status = doc.custom_hotel_confirmation_status
    voucher_status = doc.custom_voucher_readiness_status

    if hotel_status not in (
        None, "", "Pending", "Confirmed", "Not Required"
    ):
        frappe.throw("Invalid hotel confirmation status.")

    if voucher_status not in (
        None, "", "Pending", "Ready", "Not Required"
    ):
        frappe.throw("Invalid voucher readiness status.")

    previous = doc.get_doc_before_save()

    if doc.booking_status == "Cancelled":

        for fieldname in (
            "custom_hotel_confirmation_status",
            "custom_voucher_readiness_status",
        ):
            old_value = previous.get(fieldname) if previous else None

            if (doc.get(fieldname) or "") != (old_value or ""):
                frappe.throw(
                    "Cannot update milestones on a cancelled booking."
                )

    if voucher_status == "Ready":

        if not get_issued_vouchers(doc.name, doc.customer):
            frappe.throw(
                "At least one issued voucher with a private file "
                "is required before confirming voucher readiness."
            )

    update_confirmation(
        doc,
        "custom_hotel_confirmation_status",
        "custom_hotel_confirmed_on",
        "custom_hotel_confirmed_by",
        "Confirmed",
    )

    update_confirmation(
        doc,
        "custom_voucher_readiness_status",
        "custom_vouchers_ready_on",
        "custom_vouchers_ready_by",
        "Ready",
    )


def validate_visa_issuance(doc, method=None):

    previous = doc.get_doc_before_save()

    old_issued = cint(
        previous.custom_visa_issued if previous else 0
    )

    issued = cint(doc.custom_visa_issued)

    if issued:

        if doc.visa_status != "Approved":
            frappe.throw(
                "Visa must be approved before confirming issuance."
            )

        if not doc.visa_reference_number:
            frappe.throw("Visa reference number is required.")

        if not doc.submission_date:
            frappe.throw("Visa submission date is required.")

        if not doc.visa_expiry_date:
            frappe.throw("Visa expiry date is required.")

        if getdate(doc.visa_expiry_date) < getdate(doc.submission_date):
            frappe.throw(
                "Visa expiry cannot precede submission."
            )

        if not old_issued:
            if getdate(doc.visa_expiry_date) < getdate(today()):
                frappe.throw(
                    "Cannot confirm issuance of an expired visa."
                )

        owner = frappe.db.get_value(
            "Traveller Profile",
            doc.traveller_profile,
            "customer",
        )

        if owner != doc.customer:
            frappe.throw("Traveller customer does not match.")

    if issued != old_issued:

        require_staff()

        if issued:
            doc.custom_visa_issued_on = now_datetime()
            doc.custom_visa_issued_by = frappe.session.user
        else:
            doc.custom_visa_issued_on = None
            doc.custom_visa_issued_by = None

    else:

        doc.custom_visa_issued_on = (
            previous.custom_visa_issued_on if previous else None
        )

        doc.custom_visa_issued_by = (
            previous.custom_visa_issued_by if previous else None
        )
