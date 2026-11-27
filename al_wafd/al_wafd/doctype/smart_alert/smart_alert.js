// Copyright (c) 2026, Al Wafd and contributors
// For license information, please see license.txt

// frappe.ui.form.on("Smart Alert", {
// 	refresh(frm) {

// 	},
// });


/* Al Wafd Delivery History */

frappe.ui.form.on("Smart Alert", {
    refresh(frm) {

        if (frm.is_new()) {
            return;
        }

        if (!frappe.user.has_role("System Manager")) {
            return;
        }

        frm.add_custom_button(
            __("Email Queue"),
            function () {
                frappe.set_route("List", "Email Queue", {
                    reference_doctype: "Smart Alert",
                    reference_name: frm.doc.name
                });
            },
            __("Delivery History")
        );

        frm.add_custom_button(
            __("WhatsApp Messages"),
            function () {
                frappe.set_route(
                    "List",
                    "WhatsApp Delivery Log",
                    {
                        smart_alert: frm.doc.name
                    }
                );
            },
            __("Delivery History")
        );

        frm.add_custom_button(
            __("Staff Notifications"),
            function () {
                frappe.set_route(
                    "List",
                    "Notification Log",
                    {
                        document_type: "Smart Alert",
                        document_name: frm.doc.name
                    }
                );
            },
            __("Delivery History")
        );

        frm.add_custom_button(
            __("Assigned Tasks"),
            function () {
                frappe.set_route("List", "ToDo", {
                    reference_type: "Smart Alert",
                    reference_name: frm.doc.name
                });
            },
            __("Delivery History")
        );
    }
});


/* Al Wafd Staff Acknowledgement */

frappe.ui.form.on("Smart Alert", {

    refresh(frm) {

        if (frm.is_new()) return;

        const allowed = [
            "System Manager",
            "Travel Manager",
            "Travel Staff"
        ].some(role => frappe.user.has_role(role));

        if (!allowed) return;

        frm.add_custom_button(
            __("Staff Alert Register"),
            () => frappe.set_route(
                "query-report",
                "Staff Alert Register"
            )
        );

        if (
            ["Pending", "Sent"].includes(frm.doc.status)
            && !frm.doc.acknowledged_on
        ) {

            frm.add_custom_button(
                __("Acknowledge Alert"),
                () => {

                    frappe.confirm(
                        __("Acknowledge this alert for staff follow-up?"),
                        () => {

                            frappe.call({
                                method: "al_wafd.api.alert_response.acknowledge_alert",
                                type: "POST",
                                args: {
                                    alert_name: frm.doc.name
                                },
                                freeze: true,
                                callback(r) {
                                    frappe.show_alert({
                                        message: __("Alert acknowledged"),
                                        indicator: "green"
                                    });

                                    frm.reload_doc();
                                }
                            });
                        }
                    );
                }
            );
        }
    }
});
