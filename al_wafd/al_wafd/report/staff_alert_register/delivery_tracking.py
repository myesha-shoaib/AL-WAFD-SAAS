import frappe


def batches(values, size=200):
    for start in range(0, len(values), size):
        yield values[start:start + size]


def can_read(doctype):
    return frappe.has_permission(doctype, "read")


def format_status(records):
    return "; ".join(
        f"{recipient}: {status}"
        for recipient, status in records
    )


def enrich_delivery_details(data):

    if not data:
        return

    roles = {
        "System Manager",
        "Travel Manager",
        "Travel Staff",
    }

    user = frappe.session.user

    account = frappe.db.get_value(
        "User",
        user,
        ["enabled", "user_type"],
        as_dict=True
    )

    if (
        not account
        or not account.enabled
        or account.user_type != "System User"
        or not roles.intersection(frappe.get_roles())
        or not frappe.has_permission("Smart Alert", "read")
    ):
        frappe.throw(
            "Staff access required.",
            frappe.PermissionError
        )

    requested_names = list({
        row.name for row in data
    })

    permitted = {}

    for names in batches(requested_names):

        rows = frappe.get_list(
            "Smart Alert",
            filters={"name": ["in", names]},
            fields=["name", "customer"],
            limit_page_length=0
        )

        permitted.update({
            row.name: row.customer for row in rows
        })

    if any(
        row.name not in permitted
        or permitted[row.name] != row.customer
        for row in data
    ):
        frappe.throw(
            "Alert access denied.",
            frappe.PermissionError
        )

    alert_names = list(permitted)

    booking_names = list({
        row.travel_booking
        for row in data
        if row.travel_booking
    })

    booking_map = {}
    email_map = {}
    whatsapp_map = {}

    booking_access = can_read("Travel Booking")
    # Restricted projection of delivery metadata for
    # authorized Smart Alerts, not native log access.
    email_access = True
    whatsapp_access = True

    if booking_access:

        for names in batches(booking_names):

            bookings = frappe.get_list(
                "Travel Booking",
                filters={"name": ["in", names]},
                fields=[
                    "name",
                    "customer",
                    "travel_agent",
                ],
                limit_page_length=0,
            )

            for booking in bookings:
                booking_map[booking.name] = booking

    if email_access:

        for names in batches(alert_names):

            placeholders = ", ".join(["%s"] * len(names))

            records = frappe.db.sql(
                f"""
                SELECT
                    q.reference_name,
                    q.status AS queue_status,
                    r.recipient,
                    r.status AS recipient_status
                FROM `tabEmail Queue` q
                INNER JOIN `tabEmail Queue Recipient` r
                    ON r.parent = q.name
                    AND r.parenttype = 'Email Queue'
                    AND r.parentfield = 'recipients'
                WHERE q.reference_doctype = 'Smart Alert'
                    AND q.reference_name IN ({placeholders})
                    AND q.message LIKE CONCAT(
                        '%%ALWAFD-DELIVERY:',
                        q.reference_name,
                        ':%%'
                    )
                ORDER BY q.creation DESC, q.name DESC
                """,
                tuple(names),
                as_dict=True
            )

            for record in records:

                recipients = email_map.setdefault(
                    record.reference_name, {}
                )

                address = record.recipient

                if not address or address in recipients:
                    continue

                if record.recipient_status == "Sent":
                    status = "Sent - Delivery Unconfirmed"

                elif record.queue_status == "Error":
                    status = "Error"

                elif record.queue_status == "Sent":
                    status = "Unconfirmed"

                else:
                    status = (
                        record.recipient_status
                        or record.queue_status
                        or "Not Sent"
                    )

                recipients[address] = status

    if whatsapp_access:

        for names in batches(alert_names):

            logs = frappe.get_all(
                "WhatsApp Delivery Log",
                filters={
                    "smart_alert": ["in", names],
                },
                fields=[
                    "smart_alert",
                    "customer",
                    "recipient",
                    "status",
                    "sent_on",
                    "delivered_on",
                    "read_on",
                    "creation",
                ],
                order_by="creation desc, name desc",
                limit_page_length=0,
            )

            for log in logs:

                whatsapp_map.setdefault(
                    log.smart_alert, []
                ).append(log)

    for row in data:

        booking = booking_map.get(row.travel_booking)

        row.travel_agent = (
            booking.travel_agent
            if booking and booking.customer == row.customer
            else None
        )

        row.email_recipients = ""
        row.email_status = "Restricted"

        row.whatsapp_recipients = ""
        row.whatsapp_status = "Restricted"

        row.whatsapp_sent_on = None
        row.whatsapp_delivered_on = None
        row.whatsapp_read_on = None

        if email_access:

            recipients = email_map.get(row.name, {})

            row.email_recipients = "; ".join(recipients)

            row.email_status = (
                format_status(recipients.items())
                if recipients
                else "No delivery record"
            )

        if whatsapp_access:

            logs = [
                log for log in whatsapp_map.get(row.name, [])
                if log.customer == row.customer
            ]

            latest = {}

            for log in logs:

                if log.recipient and log.recipient not in latest:
                    latest[log.recipient] = log

            row.whatsapp_recipients = "; ".join(latest)

            row.whatsapp_status = (
                format_status(
                    (recipient, log.status)
                    for recipient, log in latest.items()
                )
                if latest
                else "No delivery record"
            )

            for field, target in (
                ("sent_on", "whatsapp_sent_on"),
                ("delivered_on", "whatsapp_delivered_on"),
                ("read_on", "whatsapp_read_on"),
            ):

                values = [
                    log.get(field)
                    for log in latest.values()
                    if log.get(field)
                ]

                row[target] = max(values) if values else None
