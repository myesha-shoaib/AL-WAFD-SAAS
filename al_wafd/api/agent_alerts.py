import frappe

from frappe.utils import cint
from al_wafd.api.agent_auth import get_logged_in_agent
from al_wafd.api.agent_customers import require_assigned_customer


def get_alert_scope(agent, customer=None):

    conditions = """
        EXISTS (
            SELECT 1
            FROM `tabAgent Customer Assignment` aca
            WHERE aca.travel_agent = %(agent)s
              AND aca.customer = a.customer
              AND aca.status = 'Active'
        )

        AND a.status IN ('Pending', 'Sent')

        AND (
            a.alert_type IN (
                'Passport Expiry',
                'Visa Expiry',
                'Document Expiry',
                'Missing Document',
                'Payment Due',
                'Travel Departure',
                'Booking Status Change'
            )
            OR (
                a.alert_type = 'Visa Application Pending'
                AND a.alert_key LIKE 'visa_pending:%%:client:%%'
            )
        )

        AND (
            EXISTS (
                SELECT 1
                FROM `tabTravel Booking` b
                WHERE b.name = a.travel_booking
                  AND b.customer = a.customer
                  AND b.travel_agent = %(agent)s
                  AND b.booking_status NOT IN (
                      'Cancelled', 'Completed'
                  )
            )

            OR (
                COALESCE(a.travel_booking, '') = ''
                AND a.alert_type IN (
                    'Passport Expiry',
                    'Document Expiry'
                )
                AND EXISTS (
                    SELECT 1
                    FROM `tabTraveller Profile` tp
                    INNER JOIN `tabTravel Booking` b
                        ON b.customer = tp.customer
                    WHERE tp.name = a.traveller_profile
                      AND tp.customer = a.customer
                      AND b.travel_agent = %(agent)s
                      AND b.booking_status NOT IN (
                          'Cancelled', 'Completed'
                      )
                      AND (
                          b.traveller_profile = tp.name
                          OR EXISTS (
                              SELECT 1
                              FROM `tabTravel Participant` p
                              WHERE p.parent = b.name
                                AND p.parenttype = 'Travel Booking'
                                AND p.parentfield = 'additional_travellers'
                                AND p.traveller_profile = tp.name
                          )
                      )
                )
            )
        )
    """

    params = {"agent": agent.name}

    if customer:
        conditions += " AND a.customer = %(customer)s"
        params["customer"] = customer

    return conditions, params


def get_scoped_alerts(
    agent,
    customer=None,
    start=0,
    page_length=50,
    priority=None,
    alert_type=None,
):

    start = max(0, cint(start))
    page_length = max(1, min(cint(page_length) or 50, 100))

    conditions, params = get_alert_scope(agent, customer)

    if priority:
        if priority not in ("Critical", "High", "Medium", "Low"):
            frappe.throw("Invalid alert priority.")

        conditions += " AND a.priority = %(priority)s"
        params["priority"] = priority

    if alert_type:
        conditions += " AND a.alert_type = %(alert_type)s"
        params["alert_type"] = alert_type

    counts = frappe.db.sql(
        f"""
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN a.priority = 'Critical'
                THEN 1 ELSE 0 END) AS critical,
            SUM(CASE WHEN a.priority = 'High'
                THEN 1 ELSE 0 END) AS high
        FROM `tabSmart Alert` a
        WHERE {conditions}
        """,
        params,
        as_dict=True,
    )[0]

    params.update({
        "start": start,
        "page_length": page_length,
    })

    alerts = frappe.db.sql(
        f"""
        SELECT
            a.name,
            a.customer,
            c.customer_name,
            a.travel_booking,
            a.traveller_profile,
            a.alert_type,
            a.priority,
            a.alert_date,
            a.due_date,
            a.status,
            a.message
        FROM `tabSmart Alert` a
        INNER JOIN `tabCustomer` c
            ON c.name = a.customer
        WHERE {conditions}
        ORDER BY
            CASE a.priority
                WHEN 'Critical' THEN 1
                WHEN 'High' THEN 2
                WHEN 'Medium' THEN 3
                ELSE 4
            END,
            CASE WHEN a.alert_type = 'Passport Expiry'
                THEN 0 ELSE 1 END,
            a.due_date ASC,
            a.creation DESC
        LIMIT %(page_length)s OFFSET %(start)s
        """,
        params,
        as_dict=True,
    )

    return {
        "alerts": alerts,
        "total": cint(counts.total),
        "critical": cint(counts.critical),
        "high": cint(counts.high),
        "start": start,
        "page_length": page_length,
    }


@frappe.whitelist(methods=["GET"])
def my_alerts(
    customer=None,
    start=0,
    page_length=50,
    priority=None,
    alert_type=None,
):

    agent = get_logged_in_agent()

    if customer:
        require_assigned_customer(customer)

    return get_scoped_alerts(
        agent=agent,
        customer=customer,
        start=start,
        page_length=page_length,
        priority=priority,
        alert_type=alert_type,
    )
