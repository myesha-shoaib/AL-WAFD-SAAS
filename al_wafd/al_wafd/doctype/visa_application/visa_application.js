// Copyright (c) 2026, Al Wafd and contributors
// For license information, please see license.txt

frappe.ui.form.on("Visa Application", {
    setup(frm) {
        frm.set_query("travel_booking", function () {
            return {
                filters: {
                    booking_status: ["not in", ["Cancelled"]]
                }
            };
        });
    },

    onload(frm) {
        if (frm.is_new() && !frm.doc.application_date) {
            frm.set_value("application_date", frappe.datetime.get_today());
        }

        if (frm.is_new() && !frm.doc.visa_status) {
            frm.set_value("visa_status", "Draft");
        }
    },

    async travel_booking(frm) {
        if (!frm.doc.travel_booking) {
            return;
        }

        const selected_booking = frm.doc.travel_booking;

        try {
            const booking = await frappe.db.get_doc(
                "Travel Booking",
                selected_booking
            );

            if (frm.doc.travel_booking !== selected_booking) {
                return;
            }

            if (booking.booking_status === "Cancelled") {
                frappe.msgprint({
                    title: __("Booking Cancelled"),
                    message: __("Cannot create Visa Application for cancelled booking."),
                    indicator: "red"
                });
                return;
            }

            await frm.set_value({
                customer: booking.customer || "",
                traveller_profile: booking.traveller_profile || "",
                visa_country: booking.destination_country || ""
            });

            frappe.show_alert({
                message: __("Travel Booking details fetched successfully."),
                indicator: "green"
            });

        } catch (error) {
            console.error("Visa Application Booking Fetch Error:", error);

            frappe.msgprint({
                title: __("Error"),
                message: __("Unable to fetch Travel Booking details."),
                indicator: "red"
            });
        }
    }
});
