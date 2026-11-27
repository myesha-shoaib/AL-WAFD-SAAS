// Copyright (c) 2026, Al Wafd and contributors
// For license information, please see license.txt

frappe.ui.form.on("Travel Booking", {
    setup(frm) {
        frm.set_query("travel_enquiry", function () {
            return {
                filters: {
                    enquiry_status: "Quotation Accepted"
                }
            };
        });

        frm.set_query("quotation", function () {
            return {
                filters: {
                    docstatus: 1,
                    quotation_to: "Customer",
                    party_name: frm.doc.customer || ""
                }
            };
        });
    },

    onload(frm) {
        if (frm.is_new() && !frm.doc.booking_date) {
            frm.set_value("booking_date", frappe.datetime.get_today());
        }

        if (frm.is_new() && !frm.doc.booking_status) {
            frm.set_value("booking_status", "Pending");
        }
    },

    async travel_enquiry(frm) {
        if (!frm.doc.travel_enquiry) {
            return;
        }

        const selected_enquiry = frm.doc.travel_enquiry;

        try {
            const response = await frappe.db.get_doc(
                "Travel Enquiry",
                selected_enquiry
            );

            if (frm.doc.travel_enquiry !== selected_enquiry) {
                return;
            }

            if (response.enquiry_status !== "Quotation Accepted") {
                frappe.msgprint({
                    title: __("Booking Not Allowed"),
                    message: __("Travel Enquiry must be Quotation Accepted."),
                    indicator: "red"
                });
                return;
            }

            await frm.set_value({
                customer: response.customer || "",
                traveller_profile: response.traveller_profile || "",
                destination_country: response.destination_country || "",
                departure_date: response.departure_date || "",
                return_date: response.return_date || "",
                number_of_travellers: response.number_of_travellers || 1,
                quotation: response.quotation || ""
            });

            frappe.show_alert({
                message: __("Travel Enquiry details fetched successfully."),
                indicator: "green"
            });

        } catch (error) {
            console.error("Travel Booking Enquiry Fetch Error:", error);

            frappe.msgprint({
                title: __("Error"),
                message: __("Unable to fetch Travel Enquiry details."),
                indicator: "red"
            });
        }
    }
});


frappe.ui.form.on("Travel Booking", {
    refresh(frm) {
        if (frm.is_new() || frm.doc.booking_status === "Cancelled") {
            return;
        }

        frm.add_custom_button(__("Sales Invoice"), () => {
            frappe.call({
                method: "al_wafd.api.payment.make_sales_invoice_from_booking",
                args: { booking_name: frm.doc.name },
                freeze: true,
                freeze_message: __("Preparing Sales Invoice..."),
                callback(r) {
                    if (!r.message) return;

                    frappe.model.with_doctype("Sales Invoice", () => {
                        const invoice = frappe.model.get_new_doc("Sales Invoice");
                        const data = r.message;

                        const parent_fields = [
                            "customer",
                            "company",
                            "currency",
                            "custom_travel_booking",
                            "posting_date",
                            "due_date",
                            "conversion_rate",
                            "selling_price_list",
                            "price_list_currency",
                            "plc_conversion_rate",
                            "taxes_and_charges",
                            "discount_amount",
                            "additional_discount_percentage",
                            "apply_discount_on"
                        ];

                        parent_fields.forEach((field) => {
                            if (data[field] !== undefined && data[field] !== null) {
                                invoice[field] = data[field];
                            }
                        });

                        ["items", "taxes"].forEach((table) => {
                            (data[table] || []).forEach((row) => {
                                const child = frappe.model.add_child(
                                    invoice,
                                    table === "items" ? "Sales Invoice Item" : "Sales Taxes and Charges",
                                    table
                                );

                                Object.keys(row).forEach((key) => {
                                    if (![
                                        "name",
                                        "parent",
                                        "parenttype",
                                        "parentfield",
                                        "doctype",
                                        "docstatus",
                                        "idx",
                                        "owner",
                                        "creation",
                                        "modified",
                                        "modified_by"
                                    ].includes(key)) {
                                        child[key] = row[key];
                                    }
                                });
                            });
                        });

                        frappe.set_route("Form", "Sales Invoice", invoice.name);
                    });
                }
            });
        }, __("Create"));
    }
});
