frappe.ui.form.on("Travel Enquiry", {
    refresh(frm) {
        if (frm.is_new()) return;

        // Create Quotation
        if (
            !frm.doc.quotation &&
            !["Cancelled", "Confirmed"].includes(frm.doc.enquiry_status)
        ) {
            frm.add_custom_button(
                __("Create Quotation"),
                function () {
                    frappe.new_doc("Quotation", {
                        quotation_to: "Customer",
                        party_name: frm.doc.customer,
                        custom_travel_enquiry: frm.doc.name
                    });
                },
                __("Create")
            );
        }

        // Create Booking
        if (
            frm.doc.enquiry_status === "Quotation Accepted" &&
            frm.doc.quotation
        ) {
            frm.add_custom_button(
                __("Create Booking"),
                function () {
                    frappe.new_doc("Travel Booking", {
                        booking_date: frappe.datetime.get_today(),
                        customer: frm.doc.customer,
                        traveller_profile: frm.doc.traveller_profile,
                        travel_enquiry: frm.doc.name,
                        quotation: frm.doc.quotation,
                        destination_country: frm.doc.destination_country,
                        departure_date: frm.doc.departure_date,
                        return_date: frm.doc.return_date,
                        number_of_travellers: frm.doc.number_of_travellers,
                        booking_status: "Pending"
                    });
                },
                __("Create")
            );
        }
    }
});


// AL WAFD STAFF QUOTATION CONFIRMATION

frappe.ui.form.on("Travel Enquiry", {
    refresh(frm) {

        if (frm.is_new()) return;

        if (
            frm.doc.enquiry_status !== "Pending Staff Confirmation"
        ) return;

        if (
            !["System Manager", "Travel Manager", "Travel Staff"]
                .some(role => frappe.user.has_role(role))
        ) return;

        frm.dashboard.set_headline_alert(
            __("Client has accepted. Staff confirmation is required."),
            "orange"
        );

        frm.add_custom_button(
            __("Confirm Client Acceptance"),
            () => {

                if (frm.is_dirty()) {
                    frappe.msgprint(
                        __("Please save your changes first.")
                    );
                    return;
                }

                frappe.confirm(
                    __("Confirm this client's quotation acceptance?"),
                    () => {

                        frappe.call({
                            method:
                                "al_wafd.api.quotation_approval.confirm_acceptance",
                            args: {
                                enquiry_name: frm.doc.name
                            },
                            freeze: true,
                            freeze_message: __("Confirming acceptance..."),
                            callback(r) {

                                if (r.message?.confirmed) {

                                    frappe.show_alert({
                                        message: __("Acceptance confirmed."),
                                        indicator: "green"
                                    });

                                    frm.reload_doc();
                                }
                            }
                        });
                    }
                );
            }
        ).addClass("btn-primary");
    }
});
