import frappe

from al_wafd.api.payment_gateways.accounting import (
    require_accounting_staff,
)


DT = "Al Wafd Payment Transaction"


@frappe.whitelist(methods=["GET"])
def get_reconciliation_queue():

    require_accounting_staff()

    transactions = frappe.get_list(
        DT,
        filters={
            "status": [
                "in",
                [
                    "Requires Review",
                    "Checkout Created",
                    "Pending",
                    "Verified",
                    "Awaiting Staff Approval",
                    "Completed",
                ],
            ]
        },
        fields=[
            "name",
            "sales_invoice",
            "customer",
            "company",
            "gateway_provider",
            "gateway_reference",
            "gateway_payment_id",
            "environment",
            "amount",
            "currency",
            "status",
            "payment_entry",
            "requested_on",
            "verified_on",
        ],
        order_by="requested_on desc",
        limit_page_length=500,
    )

    results = []

    for row in transactions:

        if not frappe.has_permission(
            "Sales Invoice",
            ptype="read",
            doc=row.sales_invoice,
        ):
            continue

        if row.status == "Completed":

            if row.environment == "Sandbox" and not row.payment_entry:
                continue

            if not row.payment_entry:
                row.reconciliation_reason = (
                    "Payment Entry reference missing"
                )

            else:

                if not frappe.has_permission(
                    "Payment Entry",
                    ptype="read",
                    doc=row.payment_entry,
                ):
                    continue

                docstatus = frappe.db.get_value(
                    "Payment Entry",
                    row.payment_entry,
                    "docstatus",
                )

                if docstatus == 1:
                    continue

                row.reconciliation_reason = (
                    "Payment Entry missing or no longer submitted"
                )

        elif row.status == "Requires Review":

            row.reconciliation_reason = (
                "Gateway checkout requires manual reconciliation"
            )

        elif row.status == "Awaiting Staff Approval":

            row.reconciliation_reason = (
                "Verified payment awaiting accounting approval"
            )

        else:

            row.reconciliation_reason = (
                "Gateway payment confirmation pending"
            )

        results.append(row)

    return results
