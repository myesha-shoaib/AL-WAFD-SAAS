import frappe
from frappe import _
from frappe.utils import getdate, nowdate, cint, flt

from al_wafd.api.client_portal import get_logged_in_customer


ALLOWED_TRAVEL_TYPES = {
    "Umrah",
    "Hajj",
    "Holiday",
    "Business",
    "Family Visit",
    "Other",
}


def validate_travel_dates(departure_date=None, return_date=None):
    if return_date and not departure_date:
        frappe.throw(_("Departure date is required when return date is provided."))

    if departure_date:
        departure = getdate(departure_date)

        if departure < getdate(nowdate()):
            frappe.throw(_("Departure date cannot be in the past."))

        if return_date:
            returning = getdate(return_date)

            if returning < departure:
                frappe.throw(_("Return date cannot be before departure date."))


def validate_traveller(customer, traveller_profile):
    if not traveller_profile:
        return

    owner_customer = frappe.db.get_value(
        "Traveller Profile",
        traveller_profile,
        "customer",
    )

    if owner_customer != customer:
        frappe.throw(
            _("Traveller does not belong to your customer account."),
            frappe.PermissionError,
        )


@frappe.whitelist(methods=["POST"])
def create_enquiry(
    travel_type,
    destination_country,
    number_of_travellers=1,
    departure_date=None,
    return_date=None,
    estimated_budget=None,
    special_requirements=None,
    traveller_profile=None,
    additional_travellers=None,
):
    customer = get_logged_in_customer()

    if travel_type not in ALLOWED_TRAVEL_TYPES:
        frappe.throw(_("Invalid travel type."))

    if not frappe.db.exists("Country", destination_country):
        frappe.throw(_("Invalid destination country."))

    try:
        traveller_count = cint(number_of_travellers)
        if str(number_of_travellers).strip() != str(traveller_count):
            raise ValueError
    except (ValueError, TypeError):
        frappe.throw(_("Invalid number of travellers."))

    if traveller_count < 1 or traveller_count > 100:
        frappe.throw(_("Number of travellers must be between 1 and 100."))

    validate_travel_dates(departure_date, return_date)
    validate_traveller(customer, traveller_profile)


    participants = []

    if additional_travellers is not None:

        participants = frappe.parse_json(additional_travellers)

        if not isinstance(participants, list):
            frappe.throw(_("Additional travellers must be a list."))

        if len(participants) > 99:
            frappe.throw(_("Maximum 100 travellers are allowed."))

        if any(
            not isinstance(name, str) or not name.strip()
            for name in participants
        ):
            frappe.throw(_("Invalid traveller selection."))

        if participants and not traveller_profile:
            frappe.throw(_("Select a primary traveller first."))

        selected = (
            [traveller_profile] if traveller_profile else []
        ) + participants

        if len(selected) != len(set(selected)):
            frappe.throw(_("Duplicate travellers are not allowed."))

        for name in selected:
            validate_traveller(customer, name)

        if participants:
            traveller_count = len(selected)

    budget = None

    if estimated_budget not in (None, ""):
        try:
            budget = flt(estimated_budget)
        except (ValueError, TypeError):
            frappe.throw(_("Invalid estimated budget."))

        if budget < 0:
            frappe.throw(_("Estimated budget cannot be negative."))

    if special_requirements and len(special_requirements) > 2000:
        frappe.throw(_("Special requirements cannot exceed 2000 characters."))

    enquiry = frappe.get_doc({
        "doctype": "Travel Enquiry",
        "enquiry_date": nowdate(),
        "customer": customer,
        "traveller_profile": traveller_profile,
        "travel_type": travel_type,
        "destination_country": destination_country,
        "departure_date": departure_date,
        "return_date": return_date,
        "number_of_travellers": traveller_count,
        "estimated_budget": budget,
        "special_requirements": special_requirements,
        "enquiry_status": "New",
        "enquiry_source": "Client Portal",
    })

    # Customer identity and workflow status are server-controlled.
    for name in participants:
        enquiry.append("additional_travellers", {
            "traveller_profile": name
        })

    enquiry.insert(ignore_permissions=True)

    return {
        "name": enquiry.name,
        "enquiry_status": enquiry.enquiry_status,
        "message": "Your travel enquiry has been submitted successfully.",
    }


@frappe.whitelist(methods=["GET"])
def my_enquiries():
    customer = get_logged_in_customer()

    enquiries = frappe.get_all(
        "Travel Enquiry",
        filters={"customer": customer},
        fields=[
            "name",
            "enquiry_date",
            "travel_type",
            "destination_country",
            "departure_date",
            "return_date",
            "number_of_travellers",
            "enquiry_status",
            "estimated_budget",
        ],
        order_by="creation desc",
        limit_page_length=100,
    )

    return {
        "customer": customer,
        "count": len(enquiries),
        "enquiries": enquiries,
    }


@frappe.whitelist(methods=["GET"])
def get_enquiry_details(enquiry_name):
    customer = get_logged_in_customer()

    enquiry = frappe.db.get_value(
        "Travel Enquiry",
        {
            "name": enquiry_name,
            "customer": customer,
        },
        [
            "name",
            "enquiry_date",
            "travel_type",
            "destination_country",
            "departure_date",
            "return_date",
            "number_of_travellers",
            "enquiry_status",
            "estimated_budget",
            "special_requirements",
            "quotation",
        ],
        as_dict=True,
    )

    if not enquiry:
        frappe.throw(
            _("Enquiry not found or access denied."),
            frappe.PermissionError,
        )

    return enquiry
