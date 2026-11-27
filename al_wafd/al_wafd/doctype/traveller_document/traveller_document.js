// Copyright (c) 2026, Al Wafd and contributors

frappe.ui.form.on("Traveller Document", {
    setup(frm) {
        frm.set_query("traveller_profile", function () {
            return {
                filters: frm.doc.customer
                    ? { customer: frm.doc.customer }
                    : {}
            };
        });
    },

    onload(frm) {
        if (frm.is_new() && !frm.doc.verification_status) {
            frm.set_value("verification_status", "Pending");
        }
    },

    async traveller_profile(frm) {
        await frm.trigger("fetch_traveller_details");
    },

    async document_type(frm) {
        await frm.trigger("fetch_traveller_details");
    },

    async fetch_traveller_details(frm) {
        if (!frm.doc.traveller_profile) {
            return;
        }

        const selected_traveller = frm.doc.traveller_profile;

        try {
            const traveller = await frappe.db.get_doc(
                "Traveller Profile",
                selected_traveller
            );

            if (frm.doc.traveller_profile !== selected_traveller) {
                return;
            }

            const values = {
                customer: traveller.customer || ""
            };

            if (frm.doc.document_type === "Passport") {
                values.document_number = traveller.passport_number || "";
                values.issue_date = traveller.passport_issue_date || "";
                values.expiry_date = traveller.passport_expiry_date || "";
                values.issuing_country = traveller.passport_issuing_country || "";
            }

            await frm.set_value(values);

            frappe.show_alert({
                message: __("Traveller details fetched successfully."),
                indicator: "green"
            });

        } catch (error) {
            console.error("Traveller Document Fetch Error:", error);

            frappe.msgprint({
                title: __("Error"),
                message: __("Unable to fetch Traveller Profile details."),
                indicator: "red"
            });
        }
    },

    expiry_date(frm) {
        if (
            frm.doc.expiry_date &&
            frappe.datetime.get_diff(
                frm.doc.expiry_date,
                frappe.datetime.get_today()
            ) < 0
        ) {
            frappe.msgprint({
                title: __("Expired Document"),
                message: __("This document has already expired."),
                indicator: "orange"
            });
        }
    }
});
