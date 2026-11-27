
frappe.query_reports["Trip Margin per Booking"] = {

    filters: [
        {
            fieldname: "company",
            label: __("Company"),
            fieldtype: "Link",
            options: "Company",
            default: frappe.defaults.get_user_default("Company"),
            reqd: 1
        },
        {
            fieldname: "travel_booking",
            label: __("Travel Booking"),
            fieldtype: "Link",
            options: "Travel Booking"
        },
        {
            fieldname: "customer",
            label: __("Customer"),
            fieldtype: "Link",
            options: "Customer"
        }
    ],

    formatter(value, row, column, data, default_formatter) {

        value = default_formatter(
            value, row, column, data
        );

        if (!data) return value;

        if (
            ["revenue", "direct_cost", "margin", "margin_percent"]
                .includes(column.fieldname)
            && data[column.fieldname] == null
        ) {
            return '<span style="color:var(--text-muted)">N/A</span>';
        }

        if (column.fieldname === "margin") {
            const color = data.margin < 0
                ? "var(--red-600)"
                : "var(--green-600)";

            value = `<span style="color:${color};font-weight:600">${value}</span>`;
        }

        if (
            column.fieldname === "costing_status"
            && !data.purchase_invoices
        ) {
            value = `<span style="color:var(--orange-600)">${value}</span>`;
        }

        return value;
    }
};
