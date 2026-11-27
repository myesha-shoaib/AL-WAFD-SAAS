frappe.query_reports["Staff Alert Register"] = {

    filters: [
        {
            fieldname: "from_date",
            label: __("From Date"),
            fieldtype: "Date"
        },
        {
            fieldname: "to_date",
            label: __("To Date"),
            fieldtype: "Date"
        },
        {
            fieldname: "customer",
            label: __("Customer"),
            fieldtype: "Link",
            options: "Customer"
        },
        {
            fieldname: "travel_booking",
            label: __("Booking"),
            fieldtype: "Link",
            options: "Travel Booking"
        },
        {
            fieldname: "alert_type",
            label: __("Alert Type"),
            fieldtype: "Select",
            options: [
                "",
                "Passport Expiry",
                "Visa Expiry",
                "Document Expiry",
                "Missing Document",
                "Visa Application Pending",
                "Travel Departure",
                "Payment Due",
                "Booking Status Change",
                "Quote Gone Quiet"
            ]
        },
        {
            fieldname: "priority",
            label: __("Priority"),
            fieldtype: "Select",
            options: ["", "Critical", "High", "Medium", "Low"]
        },
        {
            fieldname: "status",
            label: __("Status"),
            fieldtype: "Select",
            options: [
                "",
                "Active",
                "Pending",
                "Sent",
                "Resolved",
                "Cancelled"
            ],
            default: "Active"
        }
    ],

    formatter(value, row, column, data, default_formatter) {

        value = default_formatter(
            value, row, column, data
        );

        if (!data) return value;

        if (column.fieldname === "priority") {

            const colors = {
                Critical: "#dc2626",
                High: "#ea580c",
                Medium: "#ca8a04",
                Low: "#64748b"
            };

            const color = colors[data.priority] || "#64748b";

            return `<span style="color:${color};font-weight:700">
                ${value}
            </span>`;
        }

        if (
            column.fieldname === "overdue_days"
            && data.overdue_days > 0
        ) {
            return `<span style="color:#dc2626;font-weight:700">
                ${value}
            </span>`;
        }

        return value;
    },

    onload(report) {

        report.page.add_inner_button(
            __("Today's Alerts"),
            () => {
                report.set_filter_value({
                    from_date: frappe.datetime.get_today(),
                    to_date: frappe.datetime.get_today(),
                    status: ""
                });
            }
        );

        report.page.add_inner_button(
            __("Open Smart Alerts"),
            () => frappe.set_route("List", "Smart Alert")
        );
    }
};
