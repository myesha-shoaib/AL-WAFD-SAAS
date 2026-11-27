import frappe


def on_payment_entry_cancel(doc, method=None):

    transactions = frappe.db.sql(
        """
        SELECT name
        FROM `tabAl Wafd Payment Transaction`
        WHERE payment_entry = %s
        FOR UPDATE
        """,
        (doc.name,),
        as_dict=True,
    )

    for row in transactions:

        transaction = frappe.get_doc(
            "Al Wafd Payment Transaction",
            row.name,
            for_update=True,
        )

        transaction.status = "Requires Review"

        transaction.error_message = (
            f"Payment Entry {doc.name} was cancelled. "
            "Gateway payment requires manual reconciliation."
        )

        transaction.save(ignore_permissions=True)
