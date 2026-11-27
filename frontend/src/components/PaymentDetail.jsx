import "./PaymentCancellationFix.css";
import { useState } from "react";
import {
  getStaffPaymentReceipt,
  cancelStaffPayment,
} from "../services/finance";

export default function PaymentDetail({ payment, onCancelled }) {

  const [receiptBusy, setReceiptBusy] = useState("");
  const [receiptError, setReceiptError] = useState("");

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState("");

  const canGenerateReceipt =
    Number(payment.docstatus) === 1 &&
    payment.payment_type === "Receive" &&
    payment.party_type === "Customer" &&
    (payment.references || []).some(
      row => row.reference_doctype === "Sales Invoice"
    );

  async function handleCancellation() {
    const reason = cancelReason.trim();

    if (reason.length < 5) {
      setCancelError("Please provide a meaningful cancellation reason.");
      return;
    }

    if (cancelBusy) return;

    setCancelBusy(true);
    setCancelError("");

    try {
      await cancelStaffPayment(payment.name, reason);

      setCancelOpen(false);
      setCancelReason("");

      if (onCancelled) {
        await onCancelled();
      }

    } catch (error) {
      setCancelError(
        error.response?.data?.exception ||
        error.response?.data?.message ||
        error.message ||
        "Payment cancellation failed."
      );
    } finally {
      setCancelBusy(false);
    }
  }

  async function handleReceipt(action) {
    if (receiptBusy) return;

    setReceiptBusy(action);
    setReceiptError("");

    let previewWindow = null;

    try {
      if (action === "print") {
        previewWindow = window.open("", "_blank");

        if (!previewWindow) {
          throw new Error(
            "Please allow pop-ups to open the printable receipt."
          );
        }

        previewWindow.opener = null;
        previewWindow.document.title = "Preparing Receipt";
        previewWindow.document.body.textContent =
          "Preparing payment receipt...";
      }

      const blob = await getStaffPaymentReceipt(payment.name);
      const url = URL.createObjectURL(blob);

      if (action === "download") {
        const link = document.createElement("a");

        link.href = url;
        link.download = `Receipt-${payment.name}.pdf`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(
          () => URL.revokeObjectURL(url),
          30000
        );
      } else {
        if (previewWindow.closed) {
          URL.revokeObjectURL(url);
          throw new Error("Receipt preview was closed.");
        }

        previewWindow.location.replace(url);

        setTimeout(
          () => URL.revokeObjectURL(url),
          600000
        );
      }

    } catch (error) {
      if (previewWindow && !previewWindow.closed) {
        previewWindow.close();
      }

      setReceiptError(
        error.response
          ? "Unable to generate receipt. Please check permissions."
          : error.message || "Unable to generate receipt."
      );

    } finally {
      setReceiptBusy("");
    }
  }

  const status = {
    0: "Draft",
    1: "Submitted",
    2: "Cancelled",
  }[Number(payment.docstatus)] || "Unknown";

  const sourceCurrency = payment.paid_from_account_currency;
  const targetCurrency = payment.paid_to_account_currency;

  function money(value, currency) {
    if (value === null || value === undefined) return "—";

    return `${currency || ""} ${Number(value).toLocaleString(
      "en-US",
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }
    )}`.trim();
  }

  function date(value) {
    if (!value) return "—";

    const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);

    return Number.isNaN(parsed.getTime())
      ? value
      : parsed.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        });
  }

  function field(label, value) {
    return (
      <div className="pd-field">
        <span>{label}</span>
        <strong>{value ?? "—"}</strong>
      </div>
    );
  }

  return (
    <div className="pd-detail">
      <div className="pd-header">
        <div>
          <p>PAYMENT ENTRY</p>
          <h2>{payment.name}</h2>
          <span>Payment transaction details</span>
        </div>

        <span className={`ph-badge ph-status-${payment.docstatus}`}>
          {status}
        </span>
      </div>

      {Number(payment.docstatus) === 1 &&
        payment.payment_type === "Receive" &&
        payment.party_type === "Customer" &&
        (payment.references || []).some(
          row => row.reference_doctype === "Sales Invoice"
        ) && (
          <div className="pd-cancel-toolbar">
            <div>
              <strong>Payment Cancellation</strong>
              <p>Cancel this submitted payment with an audit reason.</p>
            </div>

            <button
              type="button"
              className="pd-cancel-button"
              onClick={() => {
                setCancelError("");
                setCancelOpen(true);
              }}
              disabled={cancelBusy}
            >
              Cancel Payment
            </button>
          </div>
      )}

      {cancelOpen && (
        <div className="pd-modal-backdrop">
          <div
            className="pd-cancel-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pd-cancel-title"
          >
            <h3 id="pd-cancel-title">Cancel Payment</h3>

            <p>
              Payment: <strong>{payment.name}</strong>
            </p>

            <label htmlFor="pd-cancel-reason">
              Cancellation Reason *
            </label>

            <textarea
              id="pd-cancel-reason"
              rows="4"
              maxLength={1000}
              value={cancelReason}
              disabled={cancelBusy}
              onChange={event => {
                setCancelReason(event.target.value);
                setCancelError("");
              }}
              placeholder="Enter the reason for cancelling this payment..."
            />

            {cancelError && (
              <div className="pd-cancel-error" role="alert">
                {cancelError}
              </div>
            )}

            <div className="pd-modal-actions">
              <button
                type="button"
                disabled={cancelBusy}
                onClick={() => setCancelOpen(false)}
              >
                Go Back
              </button>

              <button
                type="button"
                className="pd-confirm-cancel"
                disabled={cancelBusy || cancelReason.trim().length < 5}
                onClick={handleCancellation}
              >
                {cancelBusy ? "Cancelling..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {Number(payment.docstatus) === 0 && (
        <div className="pd-notice">
          This payment is a draft and has not posted accounting entries.
        </div>
      )}

      {Number(payment.docstatus) === 2 && (
        <div className="pd-notice pd-cancelled">
          This payment has been cancelled.
        </div>
      )}

      {canGenerateReceipt && (
        <div className="pd-receipt-toolbar">

          <div className="pd-receipt-label">
            <strong>Payment Receipt</strong>
            <span>
              Generate an official customer payment receipt.
            </span>
          </div>

          <div className="pd-receipt-buttons">

            <button
              type="button"
              className="pd-receipt-print"
              disabled={Boolean(receiptBusy)}
              onClick={() => handleReceipt("print")}
            >
              {receiptBusy === "print"
                ? "Preparing..."
                : "Print Receipt"}
            </button>

            <button
              type="button"
              className="pd-receipt-download"
              disabled={Boolean(receiptBusy)}
              onClick={() => handleReceipt("download")}
            >
              {receiptBusy === "download"
                ? "Downloading..."
                : "Download PDF"}
            </button>

          </div>
        </div>
      )}

      {receiptError && (
        <div className="pd-receipt-error" role="alert">
          {receiptError}
        </div>
      )}

      <div className="pd-summary">
        <div className="pd-summary-card">
          <span>Received Amount</span>
          <strong>
            {money(payment.received_amount, targetCurrency)}
          </strong>
        </div>

        <div className="pd-summary-card">
          <span>Allocated Amount</span>
          <strong>
            {money(payment.total_allocated_amount, sourceCurrency)}
          </strong>
        </div>

        <div className="pd-summary-card">
          <span>Unallocated Amount</span>
          <strong>
            {money(payment.unallocated_amount, sourceCurrency)}
          </strong>
        </div>
      </div>

      <section className="pd-section">
        <h3>Payment Information</h3>

        <div className="pd-grid">
          {field("Customer / Party", payment.party_name || payment.party)}
          {field("Company", payment.company)}
          {field("Payment Date", date(payment.posting_date))}
          {field("Payment Type", payment.payment_type)}
          {field("Payment Method", payment.mode_of_payment || "—")}
          {field("Party Type", payment.party_type)}
        </div>
      </section>

      <section className="pd-section">
        <h3>Accounting Information</h3>

        <div className="pd-grid">
          {field("Paid From", payment.paid_from)}
          {field("Paid To", payment.paid_to)}
          {field("Source Currency", sourceCurrency)}
          {field("Receiving Currency", targetCurrency)}
          {field("Paid Amount", money(payment.paid_amount, sourceCurrency))}
          {field("Received Amount", money(payment.received_amount, targetCurrency))}
        </div>
      </section>

      <section className="pd-section">
        <h3>Invoice Allocation</h3>

        {(payment.references || []).length === 0 ? (
          <div className="ph-empty">No linked references.</div>
        ) : (
          <div className="ph-table-wrap">
            <table className="ph-table pd-table">
              <thead>
                <tr>
                  <th>Document Type</th>
                  <th>Reference</th>
                  <th>Due Date</th>
                  <th>Allocated Amount</th>
                </tr>
              </thead>

              <tbody>
                {payment.references.map((row, index) => (
                  <tr key={row.name || index}>
                    <td>{row.reference_doctype}</td>
                    <td>{row.reference_name}</td>
                    <td>{date(row.due_date)}</td>
                    <td>
                      {money(row.allocated_amount, sourceCurrency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="pd-section">
        <h3>Transaction Information</h3>

        <div className="pd-grid">
          {field("Reference Number", payment.reference_no || "—")}
          {field("Reference Date", date(payment.reference_date))}
          {field("Created By", payment.owner)}
          {field("Created On", date(payment.creation))}
        </div>

        <div className="pd-remarks">
          <span>Remarks</span>
          <p>{payment.remarks || "No remarks provided."}</p>
        </div>
      </section>
    </div>
  );
}
