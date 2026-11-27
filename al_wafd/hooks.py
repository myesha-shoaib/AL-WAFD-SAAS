app_name = "al_wafd"
app_title = "Al Wafd"
app_publisher = "Al Wafd"
app_description = "Travel and Tourism Management System"
app_email = "myeshashoaib928@gmail.com"
app_license = "mit"

# Apps
# ------------------

# required_apps = []

# Each item in the list will be shown as an app in the apps page
# add_to_apps_screen = [
# 	{
# 		"name": "al_wafd",
# 		"logo": "/assets/al_wafd/logo.png",
# 		"title": "Al Wafd",
# 		"route": "/al_wafd",
# 		"has_permission": "al_wafd.api.permission.has_app_permission",
# 	}
# ]

# The dock, the rail down the left of the desk, is a document rather than a hook. Author it in
# Manage Dock on a developer-mode site and press Export to App, and it is written to
# `al_wafd/dock/al_wafd/al_wafd.json` for git to carry. An app that ships none has no
# rail: its sidebar gets a switcher in the header instead.
#
# A companion app, one that extends a host app rather than standing on its own, says so with
# `mount_on` on that same record, and its entries are appended to the host's rail. Mounting keeps
# the companion off the apps screen, so it takes precedence over any add_to_apps_screen above.

# Includes in <head>
# ------------------

# include js, css files in header of desk.html
# app_include_css = "/assets/al_wafd/css/al_wafd.css"
# app_include_js = "/assets/al_wafd/js/al_wafd.js"

# include js, css files in header of web template
# web_include_css = "/assets/al_wafd/css/al_wafd.css"
# web_include_js = "/assets/al_wafd/js/al_wafd.js"

# include custom scss in every website theme (without file extension ".scss")
# website_theme_scss = "al_wafd/public/scss/website"

# include js, css files in header of web form
# webform_include_js = {"doctype": "public/js/doctype.js"}
# webform_include_css = {"doctype": "public/css/doctype.css"}

# include js in page
# page_js = {"page" : "public/js/file.js"}

# include js in doctype views
# doctype_js = {"doctype" : "public/js/doctype.js"}
# doctype_list_js = {"doctype" : "public/js/doctype_list.js"}
# doctype_kanban_js = {"doctype" : "public/js/doctype_kanban.js"}
# doctype_tree_js = {"doctype" : "public/js/doctype_tree.js"}
# doctype_calendar_js = {"doctype" : "public/js/doctype_calendar.js"}

# Svg Icons
# ------------------
# include app icons in desk
# app_include_icons = "al_wafd/public/icons.svg"

# Home Pages
# ----------

# application home page (will override Website Settings)
# home_page = "login"

# website user home page (by Role)
# role_home_page = {
# 	"Role": "home_page"
# }

# Generators
# ----------

# automatically create page for each record of this doctype
# website_generators = ["Web Page"]

# automatically load and sync documents of this doctype from downstream apps
# importable_doctypes = [doctype_1]

# Jinja
# ----------

# add methods and filters to jinja environment
# jinja = {
# 	"methods": "al_wafd.utils.jinja_methods",
# 	"filters": "al_wafd.utils.jinja_filters"
# }

# Installation
# ------------

# before_install = "al_wafd.install.before_install"
# after_install = "al_wafd.install.after_install"

# Uninstallation
# ------------

# before_uninstall = "al_wafd.uninstall.before_uninstall"
# after_uninstall = "al_wafd.uninstall.after_uninstall"

# Integration Setup
# ------------------
# To set up dependencies/integrations with other apps
# Name of the app being installed is passed as an argument

# before_app_install = "al_wafd.utils.before_app_install"
# after_app_install = "al_wafd.utils.after_app_install"

# Integration Cleanup
# -------------------
# To clean up dependencies/integrations with other apps
# Name of the app being uninstalled is passed as an argument

# before_app_uninstall = "al_wafd.utils.before_app_uninstall"
# after_app_uninstall = "al_wafd.utils.after_app_uninstall"

# Build
# ------------------
# To hook into the build process

# after_build = "al_wafd.build.after_build"

# To hook into the build process of other apps
# The list of apps being built is passed as an argument

# after_app_build = "al_wafd.build.after_app_build"

# Desk Notifications
# ------------------
# See frappe.core.notifications.get_notification_config

# notification_config = "al_wafd.notifications.get_notification_config"

# Awesome Bar
# -----------
# Extra search results: list of dicts with label, description, route, index.
# route: ["List", "ToDo"], "/desk/docs/some/page", or "https://example.com"
# awesomebar_search = ["al_wafd.search.awesomebar_results"]

# Permissions
# -----------
# Permissions evaluated in scripted ways

# permission_query_conditions = {
# 	"Event": "frappe.desk.doctype.event.event.get_permission_query_conditions",
# }
#
# has_permission = {
# 	"Event": "frappe.desk.doctype.event.event.has_permission",
# }

# Document Events
# ---------------
# Hook on document methods and events

# doc_events = {
# 	"*": {
# 		"on_update": "method",
# 		"on_cancel": "method",
# 		"on_trash": "method"
# 	}
# }

# Scheduled Tasks
# ---------------

# scheduler_events = {
# 	"all": [
# 		"al_wafd.tasks.all"
# 	],
# 	"daily": [
# 		"al_wafd.tasks.daily"
# 	],
# 	"hourly": [
# 		"al_wafd.tasks.hourly"
# 	],
# 	"weekly": [
# 		"al_wafd.tasks.weekly"
# 	],
# 	"monthly": [
# 		"al_wafd.tasks.monthly"
# 	],
# }

# Testing
# -------

# before_tests = "al_wafd.install.before_tests"

# Extend DocType Class
# ------------------------------
#
# Specify custom mixins to extend the standard doctype controller.
# extend_doctype_class = {
# 	"Task": "al_wafd.custom.task.CustomTaskMixin"
# }

# Overriding Methods
# ------------------------------
#
# override_whitelisted_methods = {
# 	"frappe.desk.doctype.event.event.get_events": "al_wafd.event.get_events"
# }
#
# each overriding function accepts a `data` argument;
# generated from the base implementation of the doctype dashboard,
# along with any modifications made in other Frappe apps
# override_doctype_dashboards = {
# 	"Task": "al_wafd.task.get_dashboard_data"
# }

# exempt linked doctypes from being automatically cancelled
#
# auto_cancel_exempted_doctypes = ["Auto Repeat"]

# Ignore links to specified DocTypes when deleting documents
# -----------------------------------------------------------

# ignore_links_on_delete = ["Communication", "ToDo"]

# Request Events
# ----------------
# before_request = ["al_wafd.utils.before_request"]
# after_request = ["al_wafd.utils.after_request"]

# Job Events
# ----------
# before_job = ["al_wafd.utils.before_job"]
# after_job = ["al_wafd.utils.after_job"]

# User Data Protection
# --------------------

# user_data_fields = [
# 	{
# 		"doctype": "{doctype_1}",
# 		"filter_by": "{filter_by}",
# 		"redact_fields": ["{field_1}", "{field_2}"],
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_2}",
# 		"filter_by": "{filter_by}",
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_3}",
# 		"strict": False,
# 	},
# 	{
# 		"doctype": "{doctype_4}"
# 	}
# ]

# Authentication and authorization
# --------------------------------

# auth_hooks = [
# 	"al_wafd.auth.validate"
# ]

# on_social_login = "al_wafd.auth.on_social_login"

# Automatically update python controller files with type annotations for this app.
# export_python_type_annotations = True

# default_log_clearing_doctypes = {
# 	"Logging DocType Name": 30  # days to retain logs
# }

# Translation
# ------------
# List of apps whose translatable strings should be excluded from this app's translations.
# ignore_translatable_strings_from = []

# Al Wafd Custom Integrations
# ---------------------------

doc_events = {'Quotation': {'validate': 'al_wafd.api.quotation.validate_quotation', 'after_insert': 'al_wafd.api.quotation.link_quotation', 'on_submit': 'al_wafd.api.quotation.update_quotation_status'}, 'Sales Invoice': {'on_submit': 'al_wafd.api.payment.sync_from_sales_invoice', 'on_cancel': 'al_wafd.api.payment.sync_from_sales_invoice', 'on_update_after_submit': 'al_wafd.api.payment.sync_from_sales_invoice'}, 'Payment Entry': {'on_submit': 'al_wafd.api.payment.sync_from_payment_entry', 'on_cancel': 'al_wafd.api.payment.sync_from_payment_entry'}, 'Travel Booking': {'on_update': 'al_wafd.api.booking_alerts.booking_status_changed'}}


# Al Wafd Agent Ownership Validation

doc_events.setdefault("Travel Enquiry", {}).setdefault(
    "validate", []
)

doc_events.setdefault("Travel Booking", {}).setdefault(
    "validate", []
)

for doctype, handler in (
    (
        "Travel Enquiry",
        "al_wafd.api.agent_mapping.validate_enquiry_agent",
    ),
    (
        "Travel Booking",
        "al_wafd.api.agent_mapping.validate_booking_agent",
    ),
):
    existing = doc_events[doctype]["validate"]

    if isinstance(existing, str):
        existing = [existing]
    else:
        existing = list(existing)

    if handler not in existing:
        existing.append(handler)

    doc_events[doctype]["validate"] = existing


scheduler_events = {'daily': ['al_wafd.tasks.daily_smart_alerts']}

fixtures = [
    "Custom Field",
    {
        "dt": "Client Script",
        "filters": [
            ["name", "=", "Al Wafd Payment Transaction Actions"],
        ],
    },
]



# AL WAFD FAMILY VALIDATION HOOKS

for _family_dt, _family_handler in {
    "Travel Enquiry": "al_wafd.api.family.validate_enquiry_event",
    "Travel Booking": "al_wafd.api.family.validate_booking_event",
}.items():

    _family_events = doc_events.setdefault(_family_dt, {})

    _family_validators = _family_events.get("validate", [])

    if isinstance(_family_validators, str):
        _family_validators = [_family_validators]
    else:
        _family_validators = list(_family_validators)

    if _family_handler not in _family_validators:
        _family_validators.append(_family_handler)

    _family_events["validate"] = _family_validators


# Al Wafd Client Authentication

on_login = [
    "al_wafd.api.auth.enforce_client_otp_login"
]


# Al Wafd Travel Milestone Validation

_milestone_hooks = {
    "Travel Booking": (
        "al_wafd.api.travel_milestones.validate_booking_milestones"
    ),
    "Visa Application": (
        "al_wafd.api.travel_milestones.validate_visa_issuance"
    ),
}

for _milestone_doctype, _milestone_handler in _milestone_hooks.items():

    _milestone_events = doc_events.setdefault(
        _milestone_doctype, {}
    )

    _milestone_validators = _milestone_events.get(
        "validate", []
    )

    if isinstance(_milestone_validators, str):
        _milestone_validators = [_milestone_validators]
    else:
        _milestone_validators = list(_milestone_validators)

    if _milestone_handler not in _milestone_validators:
        _milestone_validators.append(_milestone_handler)

    _milestone_events["validate"] = _milestone_validators


# Al Wafd Travel Itinerary Validation

_itinerary_handler = (
    "al_wafd.api.travel_itinerary.validate_itinerary"
)

_booking_events = doc_events.setdefault(
    "Travel Booking", {}
)

_booking_validate = _booking_events.get("validate", [])

if isinstance(_booking_validate, str):
    _booking_validate = [_booking_validate]
else:
    _booking_validate = list(_booking_validate)

if _itinerary_handler not in _booking_validate:
    _booking_validate.append(_itinerary_handler)

_booking_events["validate"] = _booking_validate


# AL WAFD MILESTONE NOTIFICATION HOOKS

for _dt, _event, _handler in (
    (
        "Travel Enquiry",
        "after_insert",
        "al_wafd.api.milestone_alerts.enquiry_received",
    ),
    (
        "Quotation",
        "on_submit",
        "al_wafd.api.milestone_alerts.quotation_sent",
    ),
    (
        "Visa Application",
        "on_update",
        "al_wafd.api.milestone_alerts.visa_milestone_changed",
    ),
    (
        "Travel Booking",
        "on_update",
        "al_wafd.api.milestone_alerts.booking_milestones_changed",
    ),
):
    _events = doc_events.setdefault(_dt, {})
    _existing = _events.get(_event, [])

    if isinstance(_existing, str):
        _existing = [_existing]
    else:
        _existing = list(_existing)

    if _handler not in _existing:
        _existing.append(_handler)

    _events[_event] = _existing


# AL WAFD BOOKING INVOICE VALIDATION

for _invoice_dt in ("Sales Invoice", "Purchase Invoice"):

    _invoice_events = doc_events.setdefault(_invoice_dt, {})

    for _invoice_event in ("validate", "before_update_after_submit"):

        _invoice_handlers = _invoice_events.get(_invoice_event, [])

        if isinstance(_invoice_handlers, str):
            _invoice_handlers = [_invoice_handlers]
        else:
            _invoice_handlers = list(_invoice_handlers)

        _invoice_validator = (
            "al_wafd.api.invoice_validation.validate_booking_invoice"
        )

        if _invoice_validator not in _invoice_handlers:
            _invoice_handlers.append(_invoice_validator)

        _invoice_events[_invoice_event] = _invoice_handlers


# Al Wafd quotation cancellation lifecycle

doc_events.setdefault("Quotation", {})

doc_events["Quotation"].setdefault(
    "before_cancel", []
).append(
    "al_wafd.api.quotation.before_cancel_quotation"
)

doc_events["Quotation"].setdefault(
    "on_cancel", []
).append(
    "al_wafd.api.quotation.reset_cancelled_quotation"
)


# AL WAFD PAYMENT CANCELLATION RECONCILIATION

_payment_cancel_handler = (
    "al_wafd.api.payment_gateways.lifecycle.on_payment_entry_cancel"
)

_payment_events = doc_events.setdefault("Payment Entry", {})

_payment_cancel_handlers = _payment_events.get("on_cancel", [])

if isinstance(_payment_cancel_handlers, str):
    _payment_cancel_handlers = [_payment_cancel_handlers]
else:
    _payment_cancel_handlers = list(_payment_cancel_handlers)

if _payment_cancel_handler not in _payment_cancel_handlers:
    _payment_cancel_handlers.append(_payment_cancel_handler)

_payment_events["on_cancel"] = _payment_cancel_handlers


# AL WAFD INVOICE DUE DATE HOOK

_due_date_events = doc_events.setdefault("Sales Invoice", {})
_due_date_handlers = _due_date_events.get("before_validate", [])

if isinstance(_due_date_handlers, str):
    _due_date_handlers = [_due_date_handlers]
else:
    _due_date_handlers = list(_due_date_handlers)

_due_date_handler = (
    "al_wafd.api.invoice_validation.sync_invoice_due_date"
)

if _due_date_handler not in _due_date_handlers:
    _due_date_handlers.append(_due_date_handler)

_due_date_events["before_validate"] = _due_date_handlers
