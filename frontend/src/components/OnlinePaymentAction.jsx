import { useState } from "react";
import api from "../services/api";

const endpoint = "/method/al_wafd.api.payment_gateways.checkout.";

const activeStatuses = [
  "Initiated",
  "Checkout Created",
  "Pending",
  "Verified",
  "Awaiting Staff Approval",
  "Requires Review",
];

const buttonStyle = {
  padding: "9px 16px",
  borderRadius: 7,
  border: "none",
  background: "#17324d",
  color: "#fff",
  cursor: "pointer",
  fontWeight: 500,
};

let razorpayLoader;

function loadRazorpay() {
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }

  if (!razorpayLoader) {
    razorpayLoader = new Promise((resolve, reject) => {
      const script = document.createElement("script");

      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;

      script.onload = () => {
        if (window.Razorpay) {
          resolve(window.Razorpay);
        } else {
          razorpayLoader = null;
          reject(new Error("Checkout unavailable."));
        }
      };

      script.onerror = () => {
        script.remove();
        razorpayLoader = null;
        reject(new Error("Unable to load secure checkout."));
      };

      document.head.appendChild(script);
    });
  }

  return razorpayLoader;
}

export default function OnlinePaymentAction({
  invoice,
  transactions = [],
  providers = [],
  available,
  onRefresh,
}) {
  const [provider, setProvider] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const transaction = transactions.find(
    (row) =>
      row.sales_invoice === invoice.name &&
      activeStatuses.includes(row.status)
  );

  const selectedProvider = providers.includes(provider)
    ? provider
    : providers[0] || "";

  async function requestPayment() {
    if (busy || !selectedProvider) return;

    setBusy(true);
    setMessage("");

    try {
      const details = await api.get(
        "/method/al_wafd.api.online_payment.get_invoice_payment_details",
        { params: { invoice_name: invoice.name } }
      );

      if (
        !details.data.message?.providers?.includes(selectedProvider)
      ) {
        setMessage("This gateway is unavailable for your invoice.");
        return;
      }

      await api.post(endpoint + "request_payment", {
        invoice_name: invoice.name,
        provider: selectedProvider,
        request_id: crypto.randomUUID(),
      });

      setMessage("Request submitted for staff authorization.");

      await onRefresh?.();

    } catch {
      setMessage("Unable to submit payment request. Refresh and try again.");
      await onRefresh?.();
    } finally {
      setBusy(false);
    }
  }

  async function startCheckout() {
    if (busy || !transaction || !available) return;

    let modalOpen = false;

    setBusy(true);
    setMessage("");

    try {
      const response = await api.post(
        endpoint + "start_checkout",
        { transaction_name: transaction.name }
      );

      const result = response.data.message || {};

      if (result.provider === "Stripe") {
        const url = new URL(result.checkout_url);

        if (
          url.protocol !== "https:" ||
          url.hostname !== "checkout.stripe.com"
        ) {
          throw new Error("Invalid checkout URL.");
        }

        window.location.assign(url.href);
        return;
      }

      if (result.provider === "Razorpay") {
        const Razorpay = await loadRazorpay();

        const checkout = new Razorpay({
          key: result.key_id,
          amount: result.amount,
          currency: result.currency,
          order_id: result.order_id,
          name: "Al Wafd",
          description: `Invoice ${invoice.name}`,

          handler: function () {
            modalOpen = false;
            setBusy(false);
            setMessage(
              "Payment submitted. Waiting for secure gateway verification."
            );
            onRefresh?.();
          },

          modal: {
            ondismiss: function () {
              modalOpen = false;
              setBusy(false);
              onRefresh?.();
            },
          },
        });

        checkout.on("payment.failed", function () {
          setMessage(
            "Payment was not confirmed. Check your payment status."
          );
          onRefresh?.();
        });

        modalOpen = true;

        try {
          checkout.open();
        } catch (error) {
          modalOpen = false;
          throw error;
        }

      } else {
        throw new Error("Unsupported gateway.");
      }

    } catch {
      setMessage(
        "Checkout could not be started. Please contact support if payment was deducted."
      );
    } finally {
      if (!modalOpen) setBusy(false);
      onRefresh?.();
    }
  }

  if (Number(invoice.outstanding_amount) <= 0) {
    return <strong style={{ color: "#15803d" }}>Paid</strong>;
  }

  if (!invoice.custom_travel_booking) {
    return <span>Not available</span>;
  }

  return (
    <div style={{ minWidth: 200, display: "grid", gap: 8 }}>

      {transaction?.environment === "Sandbox" && (
        <small style={{ color: "#b45309" }}>
          Sandbox — Test payment only
        </small>
      )}

      {transaction ? (
        <>
          <small>{transaction.gateway_provider}</small>

          {transaction.status === "Initiated" &&
            !transaction.checkout_authorized_on && (
              <strong style={{ color: "#b45309" }}>
                Awaiting Staff Authorization
              </strong>
          )}

          {(
            (
              transaction.status === "Initiated" &&
              transaction.checkout_authorized_on
            ) ||
            transaction.status === "Checkout Created"
          ) && (
            <button
              type="button"
              style={buttonStyle}
              disabled={busy || !available ||
                !providers.includes(transaction.gateway_provider)}
              onClick={startCheckout}
            >
              {busy ? "Processing..." : "Pay Now"}
            </button>
          )}

          {["Pending", "Verified"].includes(transaction.status) && (
            <span>Payment verification pending</span>
          )}

          {transaction.status === "Awaiting Staff Approval" && (
            <strong style={{ color: "#15803d" }}>
              Payment verified — awaiting accounting approval
            </strong>
          )}

          {transaction.status === "Requires Review" && (
            <strong style={{ color: "#b45309" }}>
              Payment under review — contact support
            </strong>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => onRefresh?.()}
          >
            Refresh Status
          </button>
        </>
      ) : available && providers.length ? (
        <>
          <select
            value={selectedProvider}
            onChange={(e) => setProvider(e.target.value)}
            disabled={busy}
            style={{ padding: 9, borderRadius: 6 }}
          >
            {providers.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>

          <button
            type="button"
            style={buttonStyle}
            disabled={busy}
            onClick={requestPayment}
          >
            {busy ? "Submitting..." : "Request Payment"}
          </button>
        </>
      ) : (
        <span style={{ color: "#64748b" }}>
          Online payment unavailable
        </span>
      )}

      {message && (
        <small role="status" style={{ color: "#475569" }}>
          {message}
        </small>
      )}

    </div>
  );
}
