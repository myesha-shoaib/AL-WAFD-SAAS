from decimal import Decimal, InvalidOperation


# Initial supported currency precision.
# Actual gateway and merchant eligibility must be verified.
CURRENCY_PRECISION = {
    "SAR": 2,
    "AED": 2,
    "USD": 2,
    "INR": 2,
    "GBP": 2,
    "EUR": 2,
    "PKR": 2,
}


def to_minor_units(amount, currency):
    currency = str(currency).upper()

    if currency not in CURRENCY_PRECISION:
        raise ValueError("Unsupported payment currency.")

    try:
        value = Decimal(str(amount))
    except (InvalidOperation, ValueError, TypeError):
        raise ValueError("Invalid payment amount.")

    if not value.is_finite() or value <= 0:
        raise ValueError("Payment amount must be positive.")

    multiplier = Decimal(10) ** CURRENCY_PRECISION[currency]
    result = value * multiplier

    if result != result.to_integral_value():
        raise ValueError("Invalid currency precision.")

    return int(result)


def from_minor_units(amount, currency):
    currency = str(currency).upper()

    if currency not in CURRENCY_PRECISION:
        raise ValueError("Unsupported payment currency.")

    if isinstance(amount, bool) or not isinstance(amount, int):
        raise ValueError("Invalid minor-unit amount.")

    if amount <= 0:
        raise ValueError("Payment amount must be positive.")

    multiplier = Decimal(10) ** CURRENCY_PRECISION[currency]

    return Decimal(amount) / multiplier
