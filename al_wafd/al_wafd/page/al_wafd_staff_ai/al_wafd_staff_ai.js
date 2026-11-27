
frappe.pages["al-wafd-staff-ai"].on_page_load = function(wrapper) {

    const page = frappe.ui.make_app_page({
        parent: wrapper,
        title: "Al Wafd Staff AI",
        single_column: true
    });

    const body = $(`
        <div style="max-width:900px;margin:24px auto">

            <div class="frappe-card" style="padding:24px">

                <h3>Ask Al Wafd — Staff Assistant</h3>

                <p class="text-muted">
                    Permission-based answers and reply drafting.
                    All responses require staff review.
                </p>

                <div class="staff-ai-status"></div>
                <div class="staff-ai-category"></div>
                <div class="staff-ai-customer"></div>
                <div class="staff-ai-mode"></div>
                <div class="staff-ai-question"></div>
                <div class="staff-ai-privacy"></div>

                <button class="btn btn-primary staff-ai-ask"
                        disabled>
                    Generate Response
                </button>

            </div>

            <div class="frappe-card"
                 style="padding:24px;margin-top:20px">

                <h4>Assistant Response</h4>

                <div class="staff-ai-answer"
                     style="white-space:pre-wrap;line-height:1.8">
                    Your response will appear here.
                </div>

                <button class="btn btn-default staff-ai-copy"
                        style="margin-top:16px">
                    Copy Response
                </button>

            </div>

        </div>
    `).appendTo(page.main);

    function control(container, df) {
        const field = frappe.ui.form.make_control({
            parent: body.find(container),
            df: df,
            render_input: true
        });

        field.refresh();

        return field;
    }

    const category = control(".staff-ai-category", {
        fieldname: "category",
        fieldtype: "Select",
        label: "Record Category",
        options: ""
    });

    const customer = control(".staff-ai-customer", {
        fieldname: "customer",
        fieldtype: "Link",
        label: "Customer",
        reqd: 1,
        options: "Customer"
    });

    const mode = control(".staff-ai-mode", {
        fieldname: "mode",
        fieldtype: "Select",
        label: "Assistant Mode",
        options: "Answer Question\nDraft Reply"
    });

    const question = control(".staff-ai-question", {
        fieldname: "question",
        fieldtype: "Small Text",
        label: "Your Question"
    });

    const privacy = control(".staff-ai-privacy", {
        fieldname: "privacy_confirmed",
        fieldtype: "Check",
        label: "I confirm this question and selected records may be processed by the configured AI provider."
    });

    const button = body.find(".staff-ai-ask");
    const answer = body.find(".staff-ai-answer");

    let busy = false;
    let enabled = false;

    frappe.call({
        method: "al_wafd.api.staff_ai.get_availability",
        type: "GET",
        callback(r) {

            const config = r.message || {};

            enabled = Boolean(
                config.enabled && config.categories?.length
            );

            category.df.options =
                (config.categories || []).join("\n");

            category.refresh();

            body.find(".staff-ai-status").text(
                enabled
                    ? "Assistant available"
                    : "Assistant disabled or not configured."
            );

            button.prop("disabled", !enabled);
        }
    });

    button.on("click", async function() {

        if (busy || !enabled) return;

        if (!question.get_value() || !category.get_value()) {
            frappe.msgprint("Select a category and enter a question.");
            return;
        }

        if (!customer.get_value()) {
            frappe.msgprint("Select a customer first.");
            return;
        }

        if (!privacy.get_value()) {
            frappe.msgprint("Please confirm the privacy requirement.");
            return;
        }

        busy = true;
        button.prop("disabled", true);
        answer.text("Preparing response...");

        try {

            const r = await frappe.call({
                method: "al_wafd.api.staff_ai.ask",
                type: "POST",
                args: {
                    question: question.get_value(),
                    category: category.get_value(),
                    customer: customer.get_value() || null,
                    mode: mode.get_value() === "Draft Reply"
                        ? "draft_reply" : "answer",
                    privacy_confirmed: privacy.get_value()
                }
            });

            answer.text(
                r.message?.answer || "No response received."
            );

        } catch (error) {

            answer.text("Unable to generate a response.");

        } finally {

            busy = false;
            button.prop("disabled", !enabled);
        }
    });

    body.find(".staff-ai-copy").on("click", async function() {

        try {
            await navigator.clipboard.writeText(answer.text());
            frappe.show_alert("Response copied");
        } catch {
            frappe.msgprint("Please select and copy the response.");
        }
    });
};
