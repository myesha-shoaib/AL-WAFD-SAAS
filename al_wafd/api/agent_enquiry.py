import math

import frappe

from frappe.utils import nowdate, now_datetime
from al_wafd.api.agent_auth import get_logged_in_agent
from al_wafd.api.agent_customers import require_assigned_customer
from al_wafd.api.client_enquiry import (
    ALLOWED_TRAVEL_TYPES,
    validate_travel_dates,
    validate_traveller,
)
from al_wafd.api.family import validate_participants


def get_owned_draft(draft_name, lock=False):

    agent = get_logged_in_agent()

    if not isinstance(draft_name, str) or not draft_name.strip():
        frappe.throw("Invalid draft.")

    record = frappe.db.get_value(
        "Agent Enquiry Draft",
        {
            "name": draft_name,
            "travel_agent": agent.name,
        },
        ["name", "customer"],
        as_dict=True,
        for_update=lock,
    )

    if not record:
        frappe.throw(
            "Draft access denied.",
            frappe.PermissionError
        )

    doc = frappe.get_doc(
        "Agent Enquiry Draft",
        record.name,
        for_update=lock,
    )

    if doc.travel_agent != agent.name:
        frappe.throw(
            "Draft access denied.",
            frappe.PermissionError
        )

    require_assigned_customer(doc.customer, lock=lock)

    return doc


def validate_draft(doc, final=False):

    require_assigned_customer(doc.customer)

    if doc.travel_type:
        if doc.travel_type not in ALLOWED_TRAVEL_TYPES:
            frappe.throw("Invalid travel type.")

    if doc.destination_country:
        if not frappe.db.exists(
            "Country", doc.destination_country
        ):
            frappe.throw("Invalid destination country.")

    if final:
        if not doc.travel_type:
            frappe.throw("Travel type is required.")

        if not doc.destination_country:
            frappe.throw("Destination country is required.")

    validate_travel_dates(
        doc.departure_date,
        doc.return_date
    )

    validate_participants(doc)

    budget = float(doc.estimated_budget or 0)

    if not math.isfinite(budget) or budget < 0:
        frappe.throw("Invalid estimated budget.")

    for field in [
        "hotel_requirements",
        "special_requirements",
    ]:
        if len(doc.get(field) or "") > 2000:
            frappe.throw(
                "Requirements cannot exceed 2000 characters."
            )


@frappe.whitelist(methods=["GET"])
def get_form_options(customer):

    require_assigned_customer(customer)

    return {
        "travellers": frappe.get_all(
            "Traveller Profile",
            filters={"customer": customer},
            fields=[
                "name",
                "traveller_name",
                "family_relationship",
            ],
            order_by="traveller_name asc",
            limit_page_length=100,
        ),
        "countries": frappe.get_all(
            "Country",
            fields=["name"],
            order_by="name asc",
            limit_page_length=500,
        ),
        "travel_types": sorted(ALLOWED_TRAVEL_TYPES),
    }


@frappe.whitelist(methods=["POST"])
def save_draft(
    customer,
    draft_name=None,
    travel_type=None,
    destination_country=None,
    departure_date=None,
    return_date=None,
    estimated_budget=None,
    hotel_requirements=None,
    special_requirements=None,
    traveller_profile=None,
    additional_travellers=None,
    number_of_travellers=1,
):

    agent = require_assigned_customer(
        customer,
        lock=not bool(draft_name),
    )

    if draft_name:

        doc = get_owned_draft(
            draft_name,
            lock=True
        )

        if doc.status != "Draft":
            frappe.throw(
                "Submitted drafts cannot be edited."
            )

        if doc.customer != customer:
            frappe.throw(
                "Draft customer cannot be changed."
            )

    else:

        doc = frappe.new_doc(
            "Agent Enquiry Draft"
        )

        doc.travel_agent = agent.name
        doc.customer = customer
        doc.status = "Draft"

    participants = (
        frappe.parse_json(additional_travellers)
        if additional_travellers is not None
        else []
    )

    if not isinstance(participants, list):
        frappe.throw("Invalid traveller selection.")

    if len(participants) > 99:
        frappe.throw("Maximum 100 travellers allowed.")

    if any(
        not isinstance(name, str) or not name.strip()
        for name in participants
    ):
        frappe.throw("Invalid traveller selection.")

    if participants and not traveller_profile:
        frappe.throw("Select a primary traveller.")

    selected = (
        [traveller_profile] if traveller_profile else []
    ) + participants

    if len(selected) != len(set(selected)):
        frappe.throw("Duplicate travellers are not allowed.")

    for name in selected:
        validate_traveller(customer, name)

    try:
        count = int(str(number_of_travellers))
        budget = float(estimated_budget or 0)
    except (ValueError, TypeError, OverflowError):
        frappe.throw("Invalid traveller count or budget.")

    if not math.isfinite(budget) or budget < 0:
        frappe.throw("Invalid estimated budget.")

    doc.travel_type = travel_type or ""
    doc.destination_country = destination_country or None
    doc.departure_date = departure_date or None
    doc.return_date = return_date or None
    doc.estimated_budget = budget
    doc.hotel_requirements = hotel_requirements or ""
    doc.special_requirements = special_requirements or ""
    doc.traveller_profile = traveller_profile or None

    doc.number_of_travellers = (
        len(selected) if selected else count
    )

    doc.set("additional_travellers", [])

    for name in participants:
        doc.append(
            "additional_travellers",
            {"traveller_profile": name}
        )

    validate_draft(doc)

    doc.save(ignore_permissions=True)

    return {
        "name": doc.name,
        "status": doc.status,
        "message": "Draft saved successfully.",
    }


@frappe.whitelist(methods=["GET"])
def my_drafts():

    agent = get_logged_in_agent()

    customers = frappe.get_all(
        "Agent Customer Assignment",
        filters={
            "travel_agent": agent.name,
            "status": "Active",
        },
        pluck="customer",
        limit_page_length=0,
    )

    if not customers:
        return []

    return frappe.get_all(
        "Agent Enquiry Draft",
        filters={
            "travel_agent": agent.name,
            "customer": ["in", customers],
        },
        fields=[
            "name",
            "customer",
            "travel_type",
            "destination_country",
            "departure_date",
            "status",
            "travel_enquiry",
            "modified",
        ],
        order_by="modified desc",
        limit_page_length=100,
    )


@frappe.whitelist(methods=["GET"])
def get_draft(draft_name):

    doc = get_owned_draft(draft_name)

    return {
        field: doc.get(field)
        for field in [
            "name",
            "customer",
            "status",
            "travel_type",
            "destination_country",
            "departure_date",
            "return_date",
            "estimated_budget",
            "hotel_requirements",
            "special_requirements",
            "traveller_profile",
            "number_of_travellers",
            "travel_enquiry",
        ]
    } | {
        "additional_travellers": [
            row.traveller_profile
            for row in doc.additional_travellers
        ]
    }


@frappe.whitelist(methods=["POST"])
def submit_draft(draft_name):

    doc = get_owned_draft(
        draft_name,
        lock=True
    )

    if doc.status == "Submitted":

        if not doc.travel_enquiry:
            frappe.throw(
                "Submission requires administrator review."
            )

        return {
            "name": doc.name,
            "travel_enquiry": doc.travel_enquiry,
            "status": "Submitted",
        }

    if doc.status != "Draft" or doc.travel_enquiry:
        frappe.throw("Invalid draft state.")

    validate_draft(doc, final=True)

    requirements = []

    if doc.hotel_requirements:
        requirements.append(
            "Hotel Requirements:\n" +
            doc.hotel_requirements
        )

    if doc.special_requirements:
        requirements.append(
            "Special Requirements:\n" +
            doc.special_requirements
        )

    enquiry = frappe.get_doc({
        "doctype": "Travel Enquiry",
        "enquiry_date": nowdate(),
        "customer": doc.customer,
        "travel_agent": doc.travel_agent,
        "traveller_profile": doc.traveller_profile,
        "travel_type": doc.travel_type,
        "destination_country": doc.destination_country,
        "departure_date": doc.departure_date,
        "return_date": doc.return_date,
        "number_of_travellers": doc.number_of_travellers,
        "estimated_budget": doc.estimated_budget,
        "special_requirements": "\n\n".join(requirements),
        "enquiry_status": "New",
        "enquiry_source": "Agent Portal",
    })

    for row in doc.additional_travellers:

        enquiry.append(
            "additional_travellers",
            {
                "traveller_profile": row.traveller_profile
            }
        )

    enquiry.insert(ignore_permissions=True)

    doc.status = "Submitted"
    doc.travel_enquiry = enquiry.name
    doc.submitted_on = now_datetime()
    doc.submitted_by = frappe.session.user

    doc.save(ignore_permissions=True)

    return {
        "name": doc.name,
        "travel_enquiry": enquiry.name,
        "status": "Submitted",
        "message": "Enquiry submitted to Al Wafd staff.",
    }
