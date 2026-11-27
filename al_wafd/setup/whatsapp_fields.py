from frappe.custom.doctype.custom_field.custom_field import (
    create_custom_fields,
)


def execute():

    create_custom_fields({
        "Customer": [
            {
                "fieldname": "custom_whatsapp_number",
                "label": "WhatsApp Notification Number",
                "fieldtype": "Data",
                "insert_after": "customer_name",
                "description": (
                    "International number including country code."
                ),
            },
            {
                "fieldname": "custom_whatsapp_opt_in",
                "label": "WhatsApp Notification Consent",
                "fieldtype": "Check",
                "default": "0",
                "insert_after": "custom_whatsapp_number",
            },
        ]
    })

    print("SUCCESS: Customer WhatsApp fields configured.")
