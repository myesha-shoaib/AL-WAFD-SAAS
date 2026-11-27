import frappe
from al_wafd.api.agent_alerts import get_scoped_alerts

from al_wafd.api.agent_customers import require_assigned_customer


@frappe.whitelist(methods=["GET"])
def get_customer_file(customer):

    agent = require_assigned_customer(customer)

    customer_record = frappe.db.get_value(
        "Customer",
        customer,
        ["name", "customer_name"],
        as_dict=True,
    )

    if not customer_record:
        frappe.throw("Customer unavailable.")

    filters = {
        "customer": customer,
        "travel_agent": agent.name,
    }

    enquiries = frappe.get_all(
        "Travel Enquiry",
        filters=filters,
        fields=[
            "name",
            "enquiry_date",
            "destination_country",
            "departure_date",
            "return_date",
            "number_of_travellers",
            "enquiry_status",
            "quotation",
        ],
        order_by="creation desc",
        limit_page_length=100,
    )

    bookings = frappe.get_all(
        "Travel Booking",
        filters=filters,
        fields=[
            "name",
            "booking_date",
            "destination_country",
            "departure_date",
            "return_date",
            "number_of_travellers",
            "booking_status",
            "currency",
            "package_amount",
            "paid_amount",
            "outstanding_amount",
            "payment_status",
        ],
        order_by="creation desc",
        limit_page_length=100,
    )

    enquiry_names = [row.name for row in enquiries]
    booking_names = [row.name for row in bookings]

    quotations = []
    visas = []
    invoices = []
    alerts = []
    documents = []
    travellers = []

    if enquiry_names:

        quotations = frappe.get_all(
            "Quotation",
            filters={
                "quotation_to": "Customer",
                "party_name": customer,
                "custom_travel_enquiry": ["in", enquiry_names],
                "docstatus": 1,
            },
            fields=[
                "name",
                "custom_travel_enquiry",
                "transaction_date",
                "valid_till",
                "currency",
                "grand_total",
                "status",
            ],
            order_by="creation desc",
            limit_page_length=100,
        )

    if booking_names:

        visas = frappe.get_all(
            "Visa Application",
            filters={
                "customer": customer,
                "travel_booking": ["in", booking_names],
            },
            fields=[
                "name",
                "travel_booking",
                "visa_country",
                "visa_type",
                "submission_date",
                "expected_decision_date",
                "visa_status",
                "custom_visa_issued",
            ],
            order_by="creation desc",
            limit_page_length=100,
        )

        invoices = frappe.get_all(
            "Sales Invoice",
            filters={
                "customer": customer,
                "custom_travel_booking": ["in", booking_names],
                "docstatus": 1,
                "is_return": 0,
            },
            fields=[
                "name",
                "custom_travel_booking",
                "posting_date",
                "due_date",
                "currency",
                "grand_total",
                "outstanding_amount",
                "status",
            ],
            order_by="creation desc",
            limit_page_length=100,
        )

    alerts = get_scoped_alerts(
        agent,
        customer=customer,
        page_length=100,
    )["alerts"]

    participant_names = set()

    for doctype, names in [
        ("Travel Enquiry", enquiry_names),
        ("Travel Booking", booking_names),
    ]:

        for name in names:

            doc = frappe.get_doc(doctype, name)

            if (
                doc.customer != customer
                or doc.travel_agent != agent.name
            ):
                continue

            if doc.traveller_profile:
                participant_names.add(doc.traveller_profile)

            for row in doc.get("additional_travellers") or []:
                if row.traveller_profile:
                    participant_names.add(row.traveller_profile)

    if participant_names:

        travellers = frappe.get_all(
            "Traveller Profile",
            filters={
                "customer": customer,
                "name": ["in", list(participant_names)],
            },
            fields=[
                "name",
                "traveller_name",
                "family_relationship",
                "passport_expiry_date",
            ],
            limit_page_length=100,
        )

        traveller_names = [row.name for row in travellers]

        if traveller_names:

            documents = frappe.get_all(
                "Traveller Document",
                filters={
                    "customer": customer,
                    "traveller_profile": ["in", traveller_names],
                },
                fields=[
                    "name",
                    "traveller_profile",
                    "document_type",
                    "verification_status",
                    "expiry_date",
                ],
                order_by="creation desc",
                limit_page_length=100,
            )

    return {
        "customer": customer_record.name,
        "customer_name": customer_record.customer_name,
        "enquiries": enquiries,
        "quotations": quotations,
        "bookings": bookings,
        "visas": visas,
        "invoices": invoices,
        "travellers": travellers,
        "documents": documents,
        "alerts": alerts,
        "record_limit_per_section": 100,
    }
