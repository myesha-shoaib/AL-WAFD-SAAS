import hashlib
import hmac
import re
import secrets

import frappe
import requests

from frappe import _
from frappe.utils import cint
from frappe.auth import should_run_2fa
from redis import Redis

from al_wafd.api.whatsapp import normalize_number


OTP_EXPIRY = 300
RESEND_COOLDOWN = 60
MAX_ATTEMPTS = 5
RATE_WINDOW = 900
MAX_NUMBER_REQUESTS = 5
MAX_IP_REQUESTS = 20

STAFF_ROLES = {
    "System Manager",
    "Travel Manager",
    "Travel Staff",
}


def get_otp_settings():

    settings = frappe.get_single(
        "Al Wafd WhatsApp Settings"
    )

    if not cint(settings.otp_enabled):
        return None

    required = (
        "api_version",
        "phone_number_id",
        "otp_template",
        "otp_template_language",
    )

    if not all(settings.get(field) for field in required):
        return None

    if not re.fullmatch(
        r"v[0-9]+[.][0-9]+",
        settings.api_version,
    ):
        return None

    if not str(settings.phone_number_id).isdigit():
        return None

    token = settings.get_password(
        "access_token",
        raise_exception=False,
    )

    if not token:
        return None

    return settings, token


def get_otp_hash(number, otp, nonce):

    secret = frappe.conf.get("al_wafd_otp_secret")

    if not secret:
        frappe.throw(
            _("OTP authentication is unavailable.")
        )

    payload = f"{number}:{nonce}:{otp}"

    return hmac.new(
        secret.encode(),
        payload.encode(),
        hashlib.sha256,
    ).hexdigest()


def require_guest():

    if frappe.session.user != "Guest":
        frappe.throw(
            _("Please sign out before requesting OTP login."),
            frappe.PermissionError,
        )


def digest(value):

    return hashlib.sha256(
        str(value).encode()
    ).hexdigest()


def cache_key(category, value):

    return (
        f"al_wafd:otp:{category}:"
        f"{digest(value)}"
    )


def find_customer_user(number):

    customers = frappe.get_all(
        "Customer",
        filters={
            "custom_whatsapp_number": ["is", "set"],
        },
        fields=[
            "name",
            "custom_whatsapp_number",
            "custom_whatsapp_opt_in",
        ],
        limit_page_length=0,
    )

    matches = [
        row for row in customers
        if normalize_number(
            row.custom_whatsapp_number
        ) == number
    ]

    if len(matches) != 1:
        return None

    customer = matches[0]

    if not cint(customer.custom_whatsapp_opt_in):
        return None

    users = frappe.get_all(
        "Portal User",
        filters={
            "parent": customer.name,
            "parenttype": "Customer",
            "parentfield": "portal_users",
        },
        pluck="user",
    )

    users = list(set(users))

    if len(users) != 1:
        return None

    user = users[0]

    if user in ("Guest", "Administrator"):
        return None

    account = frappe.db.get_value(
        "User",
        user,
        ["enabled", "user_type"],
        as_dict=True,
    )

    if not account:
        return None

    if not account.enabled:
        return None

    if account.user_type != "Website User":
        return None

    roles = set(frappe.get_roles(user))

    if STAFF_ROLES.intersection(roles):
        return None

    if "Agent Portal" in roles:
        return None

    if frappe.db.exists("Travel Agent", {"user": user}):
        return None

    mappings = frappe.get_all(
        "Portal User",
        filters={
            "user": user,
            "parenttype": "Customer",
            "parentfield": "portal_users",
        },
        pluck="parent",
    )

    if len(mappings) != 1:
        return None

    if mappings[0] != customer.name:
        return None

    return user


def enforce_rate_limit(cache, category, value, maximum):

    key = cache.make_key(
        cache_key(category, value)
    )

    script = """
    local count = redis.call('INCR', KEYS[1])
    if count == 1 then
        redis.call('EXPIRE', KEYS[1], ARGV[1])
    end
    return count
    """

    count = cache.eval(
        script,
        1,
        key,
        RATE_WINDOW,
    )

    if count > maximum:
        frappe.throw(
            _("Too many requests. Please try again later."),
            frappe.ValidationError,
        )


def send_whatsapp_otp(number, otp, settings, token):

    url = (
        "https://graph.facebook.com/"
        f"{settings.api_version}/"
        f"{settings.phone_number_id}/messages"
    )

    payload = {
        "messaging_product": "whatsapp",
        "to": number,
        "type": "template",
        "template": {
            "name": settings.otp_template,
            "language": {
                "code": settings.otp_template_language,
            },
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {
                            "type": "text",
                            "text": otp,
                        }
                    ],
                },
                {
                    "type": "button",
                    "sub_type": "url",
                    "index": "0",
                    "parameters": [
                        {
                            "type": "text",
                            "text": otp,
                        }
                    ],
                },
            ],
        },
    }

    response = requests.post(
        url,
        json=payload,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        timeout=15,
    )

    return (
        response.ok
        and bool(response.json().get("messages"))
    )


@frappe.whitelist(
    allow_guest=True,
    methods=["POST"],
)
def request_otp(mobile_number):

    require_guest()

    configuration = get_otp_settings()

    if not configuration:
        frappe.throw(
            _("WhatsApp login is currently unavailable.")
        )

    number = normalize_number(mobile_number)

    if not number:
        frappe.throw(
            _("Enter a valid international mobile number.")
        )

    cache = frappe.cache

    ip = frappe.local.request_ip or "unknown"

    enforce_rate_limit(
        cache,
        "request_ip",
        ip,
        MAX_IP_REQUESTS,
    )

    enforce_rate_limit(
        cache,
        "request_number",
        number,
        MAX_NUMBER_REQUESTS,
    )

    cooldown_key = cache.make_key(
        cache_key("cooldown", number)
    )

    if not cache.set(
        cooldown_key,
        "1",
        nx=True,
        ex=RESEND_COOLDOWN,
    ):
        frappe.throw(
            _("Please wait before requesting another code.")
        )

    generic_response = {
        "message": (
            "If your number is registered, "
            "a verification code will be sent."
        ),
        "expires_in": OTP_EXPIRY,
        "resend_after": RESEND_COOLDOWN,
    }

    user = find_customer_user(number)

    if not user:
        return generic_response

    otp = f"{secrets.randbelow(1000000):06d}"

    secret = secrets.token_hex(32)

    otp_hash = get_otp_hash(number, otp, secret)

    key = cache.make_key(
        cache_key("challenge", number)
    )

    settings, token = configuration

    try:

        # Store challenge before delivery so an immediate
        # verification request can be handled.

        script = """
        redis.call('HSET', KEYS[1],
            'hash', ARGV[1],
            'secret', ARGV[2],
            'user', ARGV[3],
            'attempts', 0)
        redis.call('EXPIRE', KEYS[1], ARGV[4])
        return 1
        """

        cache.eval(
            script,
            1,
            key,
            otp_hash,
            secret,
            user,
            OTP_EXPIRY,
        )

        sent = send_whatsapp_otp(
            number,
            otp,
            settings,
            token,
        )

        if not sent:
            Redis.delete(cache, key)

    except (requests.RequestException, ValueError):

        Redis.delete(cache, key)

    return generic_response


@frappe.whitelist(
    allow_guest=True,
    methods=["POST"],
)
def verify_otp(mobile_number, otp):

    require_guest()

    if not get_otp_settings():
        frappe.throw(
            _("WhatsApp login is currently unavailable.")
        )

    number = normalize_number(mobile_number)

    otp = str(otp or "").strip()

    if not number or not re.fullmatch(r"[0-9]{6}", otp):
        frappe.throw(
            _("Invalid or expired verification code.")
        )

    cache = frappe.cache

    ip = frappe.local.request_ip or "unknown"

    enforce_rate_limit(
        cache,
        "verify_ip",
        ip,
        50,
    )

    enforce_rate_limit(
        cache,
        "verify_number",
        number,
        15,
    )

    key = cache.make_key(
        cache_key("challenge", number)
    )

    secret = Redis.hget(cache, key, "secret")

    if not secret:
        frappe.throw(
            _("Invalid or expired verification code.")
        )

    if isinstance(secret, bytes):
        secret = secret.decode()

    supplied_hash = get_otp_hash(number, otp, secret)

    # Atomic verification and single-use consumption.

    script = """
    local stored_secret = redis.call(
        'HGET', KEYS[1], 'secret'
    )

    if not stored_secret
        or stored_secret ~= ARGV[1] then
        return false
    end

    local stored_hash = redis.call(
        'HGET', KEYS[1], 'hash'
    )

    local attempts = redis.call(
        'HINCRBY', KEYS[1], 'attempts', 1
    )

    if stored_hash == ARGV[2]
        and attempts <= tonumber(ARGV[3]) then

        local user = redis.call(
            'HGET', KEYS[1], 'user'
        )

        redis.call('DEL', KEYS[1])

        return user
    end

    if attempts >= tonumber(ARGV[3]) then
        redis.call('DEL', KEYS[1])
    end

    return false
    """

    user = cache.eval(
        script,
        1,
        key,
        secret,
        supplied_hash,
        MAX_ATTEMPTS,
    )

    if not user:
        frappe.throw(
            _("Invalid or expired verification code.")
        )

    if isinstance(user, bytes):
        user = user.decode()

    # Recheck account ownership and permissions
    # immediately before creating the session.

    if find_customer_user(number) != user:
        frappe.throw(
            _("Unable to authenticate this account."),
            frappe.PermissionError,
        )

    if should_run_2fa(user):
        frappe.throw(
            _("This account requires additional authentication."),
            frappe.AuthenticationError,
        )

    frappe.flags.al_wafd_otp_verified_user = user

    try:
        frappe.local.login_manager.login_as(user)
    finally:
        frappe.flags.pop("al_wafd_otp_verified_user", None)

    return {
        "message": "Login successful.",
        "user": user,
    }
