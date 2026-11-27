import frappe

from frappe.utils import cint, flt, getdate, today
from al_wafd.api.client_portal import get_logged_in_customer
from al_wafd.api.travel_milestones import get_issued_vouchers


def milestone(key, label, status="Pending", detail=None):

    return {
        "key": key,
        "label": label,
        "status": status,
        "detail": detail,
    }


def get_participants(doc, customer):

    names = []

    if doc.get("traveller_profile"):
        names.append(doc.traveller_profile)

    for row in doc.get("additional_travellers") or []:
        if row.traveller_profile:
            names.append(row.traveller_profile)

    names = list(dict.fromkeys(names))

    if not names:
        return []

    return frappe.get_all(
        "Traveller Profile",
        filters={
            "name": ["in", names],
            "customer": customer,
        },
        fields=["name", "traveller_name"],
        limit_page_length=0,
    )


def get_quotation(enquiry, customer):

    if not enquiry or not enquiry.quotation:
        return None

    return frappe.db.get_value(
        "Quotation",
        {
            "name": enquiry.quotation,
            "quotation_to": "Customer",
            "party_name": customer,
            "docstatus": 1,
            "custom_travel_enquiry": enquiry.name,
        },
        ["name", "status"],
        as_dict=True,
    )


def get_deposit_status(booking, customer):

    if not booking:
        return "Pending", "Booking not created yet."

    required = flt(booking.required_deposit_amount)

    if required <= 0:
        return "Pending", "Deposit amount not configured."

    invoices = frappe.get_all(
        "Sales Invoice",
        filters={
            "custom_travel_booking": booking.name,
            "customer": customer,
            "docstatus": 1,
            "is_return": 0,
        },
        fields=[
            "name",
            "currency",
            "grand_total",
            "outstanding_amount",
        ],
        limit_page_length=0,
    )

    if not invoices:
        return "Pending", "Awaiting invoice."

    currencies = {row.currency for row in invoices}

    if len(currencies) != 1 or booking.currency not in currencies:
        return "Pending", "Payment currency requires review."

    paid = sum(
        max(
            flt(row.grand_total) -
            flt(row.outstanding_amount),
            0
        )
        for row in invoices
    )

    detail = (
        f"{booking.currency or ''} "
        f"{paid:.2f} / {required:.2f}"
    )

    if paid >= required:
        return "Completed", detail

    if paid > 0:
        return "In Progress", detail

    return "Pending", detail


def get_visa_progress(booking, customer):

    participants = get_participants(booking, customer)

    expected = cint(booking.number_of_travellers)

    applications = frappe.get_all(
        "Visa Application",
        filters={
            "travel_booking": booking.name,
            "customer": customer,
            "visa_country": booking.destination_country,
            "visa_status": ["!=", "Cancelled"],
        },
        fields=[
            "name",
            "traveller_profile",
            "visa_status",
            "submission_date",
            "visa_expiry_date",
            "custom_visa_issued",
        ],
        order_by="creation desc",
        limit_page_length=0,
    )

    latest = {}

    for application in applications:
        latest.setdefault(
            application.traveller_profile,
            application,
        )

    submitted_count = 0
    issued_count = 0
    travellers = []

    for participant in participants:

        application = latest.get(participant.name)

        submitted = bool(
            application
            and application.submission_date
            and getdate(application.submission_date) <= getdate(today())
            and application.visa_status in (
                "Submitted",
                "Under Process",
                "Approved",
            )
        )

        issued = bool(
            submitted
            and application.visa_status == "Approved"
            and cint(application.custom_visa_issued)
            and application.visa_expiry_date
            and getdate(application.visa_expiry_date) >= getdate(today())
        )

        submitted_count += int(submitted)
        issued_count += int(issued)

        travellers.append({
            "traveller": participant.name,
            "traveller_name": participant.traveller_name,
            "visa_application": application.name if application else None,
            "visa_status": application.visa_status if application else "Pending",
            "submitted": submitted,
            "issued": issued,
        })

    def aggregate(count):

        if (
            expected > 0
            and len(participants) == expected
            and count == expected
        ):
            return "Completed"

        if count > 0:
            return "In Progress"

        return "Pending"

    return {
        "submitted_status": aggregate(submitted_count),
        "issued_status": aggregate(issued_count),
        "submitted_count": submitted_count,
        "issued_count": issued_count,
        "expected_count": expected,
        "travellers": travellers,
    }


def get_hotel_status(booking):

    status = booking.custom_hotel_confirmation_status

    if status == "Not Required":
        return "Not Required"

    if (
        status == "Confirmed"
        and booking.custom_hotel_confirmed_on
        and booking.custom_hotel_confirmed_by
    ):
        return "Completed"

    return "Pending"


def get_voucher_status(booking, customer):

    status = booking.custom_voucher_readiness_status

    if status == "Not Required":
        return "Not Required", 0

    vouchers = get_issued_vouchers(
        booking.name,
        customer,
    )

    if (
        status == "Ready"
        and booking.custom_vouchers_ready_on
        and booking.custom_vouchers_ready_by
        and vouchers
    ):
        return "Completed", len(vouchers)

    if vouchers:
        return "In Progress", len(vouchers)

    return "Pending", 0


def build_journey(enquiry, booking, customer):

    quotation = get_quotation(enquiry, customer)

    milestones = [
        milestone(
            "enquiry",
            "Enquiry Submitted",
            "Completed" if enquiry else "Pending",
        ),
        milestone(
            "quotation",
            "Quotation Received",
            "Completed" if quotation else "Pending",
        ),
        milestone(
            "acceptance",
            "Quotation Accepted",
            "Completed" if (
                quotation
                and enquiry
                and enquiry.enquiry_status == "Quotation Accepted"
                and (
                    not enquiry.get("acceptance_quotation")
                    or (
                        enquiry.quotation_confirmed_by
                        and enquiry.quotation_confirmed_on
                        and enquiry.acceptance_quotation == quotation.name
                    )
                )
            ) else (
                "In Progress" if (
                    enquiry
                    and enquiry.enquiry_status == "Pending Staff Confirmation"
                ) else "Pending"
            ),
            "Awaiting staff confirmation." if (
                enquiry
                and enquiry.enquiry_status == "Pending Staff Confirmation"
            ) else None,
        ),
    ]

    deposit_status, deposit_detail = get_deposit_status(
        booking,
        customer,
    )

    milestones.append(
        milestone(
            "deposit",
            "Deposit Paid",
            deposit_status,
            deposit_detail,
        )
    )

    visa = {
        "submitted_status": "Pending",
        "issued_status": "Pending",
        "submitted_count": 0,
        "issued_count": 0,
        "expected_count": 0,
        "travellers": [],
    }

    hotel_status = "Pending"
    voucher_status = "Pending"
    voucher_count = 0

    if booking:

        visa = get_visa_progress(booking, customer)

        hotel_status = get_hotel_status(booking)

        voucher_status, voucher_count = get_voucher_status(
            booking,
            customer,
        )

    milestones.extend([
        milestone(
            "visa_submitted",
            "Visa Submitted",
            visa["submitted_status"],
            f'{visa["submitted_count"]} / {visa["expected_count"]} travellers'
            if booking else None,
        ),
        milestone(
            "visa_issued",
            "Visa Issued",
            visa["issued_status"],
            f'{visa["issued_count"]} / {visa["expected_count"]} travellers'
            if booking else None,
        ),
        milestone(
            "hotel",
            "Hotels Confirmed",
            hotel_status,
        ),
        milestone(
            "vouchers",
            "Vouchers Ready",
            voucher_status,
            f"{voucher_count} issued voucher(s)",
        ),
    ])

    applicable = [
        row for row in milestones
        if row["status"] != "Not Required"
    ]

    completed = sum(
        row["status"] == "Completed"
        for row in applicable
    )

    progress = round(
        completed / len(applicable) * 100,
        1,
    ) if applicable else 0

    cancelled = bool(
        (booking and booking.booking_status == "Cancelled")
        or (enquiry and enquiry.enquiry_status == "Cancelled")
    )

    return {
        "enquiry": enquiry.name if enquiry else None,
        "booking": booking.name if booking else None,
        "destination": (
            booking.destination_country if booking
            else enquiry.destination_country
        ),
        "departure_date": (
            booking.departure_date if booking
            else enquiry.departure_date
        ),
        "status": (
            "Cancelled" if cancelled
            else booking.booking_status if booking
            else enquiry.enquiry_status
        ),
        "progress": None if cancelled else progress,
        "completed_milestones": completed,
        "total_milestones": len(applicable),
        "milestones": milestones,
        "travellers": visa["travellers"],
    }


@frappe.whitelist(methods=["GET"])
def my_journeys():

    customer = get_logged_in_customer()

    enquiries = frappe.get_all(
        "Travel Enquiry",
        filters={"customer": customer},
        pluck="name",
        order_by="creation desc",
        limit_page_length=100,
    )

    bookings = frappe.get_all(
        "Travel Booking",
        filters={"customer": customer},
        pluck="name",
        order_by="creation desc",
        limit_page_length=100,
    )

    journeys = []
    linked_enquiries = set()

    for booking_name in bookings:

        booking = frappe.get_doc(
            "Travel Booking",
            booking_name,
        )

        enquiry = None

        if booking.travel_enquiry and frappe.db.exists(
            "Travel Enquiry",
            {
                "name": booking.travel_enquiry,
                "customer": customer,
            },
        ):

            enquiry = frappe.get_doc(
                "Travel Enquiry",
                booking.travel_enquiry,
            )

            if booking.booking_status != "Cancelled":
                linked_enquiries.add(enquiry.name)

        journeys.append(
            build_journey(
                enquiry,
                booking,
                customer,
            )
        )

    for enquiry_name in enquiries:

        if enquiry_name in linked_enquiries:
            continue

        enquiry = frappe.get_doc(
            "Travel Enquiry",
            enquiry_name,
        )

        journeys.append(
            build_journey(
                enquiry,
                None,
                customer,
            )
        )

    return journeys
