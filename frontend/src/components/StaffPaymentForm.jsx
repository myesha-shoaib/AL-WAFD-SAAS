import { useEffect, useState, useRef } from "react";
import {
  getStaffPaymentOptions,
  saveDraftPayment,
  submitPaymentEntry,
} from "../services/finance";

function paymentError(err) {
  const data = err.response?.data;

  if (data?._server_messages) {
    try {
      return JSON.parse(data._server_messages)
        .map((item) => {
          const parsed = typeof item === "string"
            ? JSON.parse(item)
            : item;

          return parsed.message || "";
        })
        .join(" ");
    } catch {
      // Fall back to the standard error.
    }
  }

  return data?.exception ||
    data?.message ||
    err.message ||
    "Payment operation failed.";
}

export default function StaffPaymentForm({
  invoice,
  onClose,
  onSubmitted,
}) {
  const [options, setOptions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null);
  const [submitted, setSubmitted] = useState(null);

  const actionLock = useRef(false);

  const [form, setForm] = useState({
    mode_of_payment: "",
    amount: "",
    posting_date: "",
    reference_no: "",
    reference_date: "",
    remarks: "",
  });

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError("");

    getStaffPaymentOptions(invoice.name)
      .then((data) => {
        if (!active) return;

        setOptions(data);

        const existingDraft = data.existing_draft || null;

        setDraft(existingDraft);
        setSubmitted(null);

        setForm({
          mode_of_payment:
            existingDraft?.mode_of_payment ||
            data.payment_methods?.[0]?.name || "",

          amount: existingDraft
            ? Number(existingDraft.received_amount).toFixed(2)
            : "",

          posting_date:
            existingDraft?.posting_date ||
            data.posting_date,

          reference_no:
            existingDraft?.reference_no || "",

          reference_date: existingDraft
            ? existingDraft.reference_date || ""
            : data.posting_date,

          remarks: existingDraft?.remarks || "",
        });
      })
      .catch((err) => {
        if (active) setError(paymentError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [invoice.name]);

  const currency = options?.currency || invoice.currency;

  function money(value) {
    return `${currency || ""} ${Number(
      value || 0
    ).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function update(field, value) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setError("");
  }

  const selectedMethod = options?.payment_methods?.find(
    (method) => method.name === form.mode_of_payment
  );

  const outstanding = Number(
    options?.outstanding_amount || 0
  );

  const depositRemaining = Math.min(
    outstanding,
    Math.max(
      0,
      Number(options?.required_deposit || 0) -
      Number(options?.booking_paid_amount || 0)
    )
  );

  const amount = Number(form.amount || 0);

  const validAmount =
    Number.isFinite(amount) &&
    amount > 0 &&
    amount <= outstanding;

  function selectPaymentAmount(value) {
    const nextAmount = Number(value).toFixed(2);

    console.info("[Al Wafd] Selected payment amount:", nextAmount);

    setForm(previous => ({
      ...previous,
      amount: nextAmount,
    }));

    setError("");
  }

  const bankPayment =
    selectedMethod?.account_type === "Bank";

  const disabled = busy || Boolean(draft) ||
    Boolean(submitted);

  async function handleSave(event) {
    event.preventDefault();

    if (actionLock.current || draft || submitted) return;

    if (!selectedMethod || !validAmount) {
      setError("Select a payment method and valid amount.");
      return;
    }

    if (bankPayment &&
      (!form.reference_no || !form.reference_date)) {
      setError("Bank payment reference details are required.");
      return;
    }

    if (!window.confirm(
      `Save draft payment of ${money(amount)}?`
    )) return;

    actionLock.current = true;
    setBusy(true);
    setError("");

    try {
      const result = await saveDraftPayment({
        invoice_name: invoice.name,
        mode_of_payment: form.mode_of_payment,
        amount,
        posting_date: form.posting_date,
        reference_no: form.reference_no || null,
        reference_date: form.reference_date || null,
        remarks: form.remarks || null,
      });

      setDraft(result);
    } catch (err) {
      setError(paymentError(err));
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }

  async function handleSubmit() {
    if (actionLock.current || !draft || submitted) return;

    if (!window.confirm(
      `Submit Payment Entry ${draft.name}?\n` +
      "This will post accounting entries."
    )) return;

    actionLock.current = true;
    setBusy(true);
    setError("");

    try {
      const result = await submitPaymentEntry(draft.name);

      setSubmitted(result);
    } catch (err) {
      setError(paymentError(err));
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }

  function handleClose() {
    if (actionLock.current) return;

    if (submitted) {
      onSubmitted(submitted);
      return;
    }

    if (draft && !window.confirm(
      `Draft ${draft.name} will remain saved. Close form?`
    )) return;

    onClose();
  }

  return (
    <section className="sp-panel">

      <div className="sp-heading">
        <div>
          <span className="si-eyebrow">
            AL WAFD / PAYMENT COLLECTION
          </span>

          <h2>Receive Payment</h2>

          <p>{invoice.name}</p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleClose}
        >
          {submitted ? "Done" : "Close"}
        </button>
      </div>

      {error && (
        <div className="finance-error" role="alert">
          {error}
        </div>
      )}

      {loading && (
        <p>Loading payment information...</p>
      )}

      {options && (
        <>
          <div className="finance-detail-grid">
            {[
              ["Customer", options.customer_name],
              ["Travel Booking", options.booking],
              ["Company", options.company],
              ["Currency", currency],
            ].map(([label, value]) => (
              <div className="finance-detail" key={label}>
                <span>{label}</span>
                <strong>{value || "—"}</strong>
              </div>
            ))}
          </div>

          <div className="sp-summary">
            {[
              ["Invoice Total", options.grand_total],
              ["Previously Received", options.booking_paid_amount],
              ["Outstanding", options.outstanding_amount],
              ["Required Deposit", options.required_deposit],
            ].map(([label, value]) => (
              <div className="sp-summary-card" key={label}>
                <span>{label}</span>
                <strong>{money(value)}</strong>
              </div>
            ))}
          </div>

          {!options.payment_methods?.length && (
            <div className="finance-error">
              No eligible payment method is configured.
              Contact your administrator.
            </div>
          )}

          <form onSubmit={handleSave}>

            <h3>Payment Information</h3>

            <div className="sp-form-grid">

              <label>
                Payment Method
                <select
                  required
                  disabled={disabled}
                  value={form.mode_of_payment}
                  onChange={(event) =>
                    update("mode_of_payment", event.target.value)
                  }
                >
                  <option value="">Select payment method</option>

                  {options.payment_methods.map((method) => (
                    <option key={method.name} value={method.name}>
                      {method.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Receiving Account
                <input
                  readOnly
                  value={selectedMethod?.account || ""}
                />
              </label>

              <label>
                Payment Date
                <input
                  type="date"
                  required
                  disabled={disabled}
                  min={invoice.posting_date}
                  max={options.posting_date}
                  value={form.posting_date}
                  onChange={(event) =>
                    update("posting_date", event.target.value)
                  }
                />
              </label>

              <label>
                Received Amount ({currency})
                <input
                  type="number"
                  required
                  min="0.01"
                  max={outstanding}
                  step="0.01"
                  disabled={disabled}
                  value={form.amount}
                  onChange={(event) =>
                    update("amount", event.target.value)
                  }
                  placeholder="0.00"
                />
              </label>

            </div>

            {amount > outstanding && (
              <div className="sp-amount-error" role="alert">
                Payment amount cannot exceed the outstanding
                balance of {money(outstanding)}.
              </div>
            )}

            <div className="sp-shortcuts">

              <button
                type="button"
                disabled={disabled || depositRemaining <= 0}
                onClick={() =>
                  selectPaymentAmount(depositRemaining)
                }
              >
                Receive Remaining Deposit
                ({money(depositRemaining)})
              </button>

              <button
                type="button"
                disabled={disabled || outstanding <= 0}
                onClick={() =>
                  selectPaymentAmount(outstanding)
                }
              >
                Receive Full Outstanding
              </button>

            </div>

            <div className="sp-form-grid">

              <label>
                Reference Number {bankPayment && "*"}
                <input
                  required={bankPayment}
                  disabled={disabled}
                  value={form.reference_no}
                  onChange={(event) =>
                    update("reference_no", event.target.value)
                  }
                />
              </label>

              <label>
                Reference Date {bankPayment && "*"}
                <input
                  type="date"
                  required={bankPayment}
                  disabled={disabled}
                  value={form.reference_date}
                  onChange={(event) =>
                    update("reference_date", event.target.value)
                  }
                />
              </label>

              <label className="sp-full-width">
                Remarks
                <textarea
                  rows="3"
                  disabled={disabled}
                  value={form.remarks}
                  onChange={(event) =>
                    update("remarks", event.target.value)
                  }
                  placeholder="Optional payment notes..."
                />
              </label>

            </div>

            {!submitted && (
              <div className="sp-projection">
                <span>Outstanding After Submission</span>

                <strong>
                  {validAmount
                    ? money(outstanding - amount)
                    : money(outstanding)}
                </strong>
              </div>
            )}

            {!draft && !submitted && (
              <div className="sp-actions">
                <button
                  type="submit"
                  className="si-primary-action"
                  disabled={
                    busy ||
                    !selectedMethod ||
                    !validAmount
                  }
                >
                  {busy ? "Saving..." : "Save Draft Payment"}
                </button>
              </div>
            )}

          </form>

          {draft && !submitted && (
            <div className="sp-draft">
              <h3>Draft Payment Ready for Submission</h3>

              <strong>{draft.name}</strong>

              <p>
                Amount: {money(draft.received_amount)}
              </p>

              <p>
                No accounting entries have been posted yet.
              </p>

              <button
                type="button"
                className="si-primary-action"
                disabled={busy || draft.can_submit === false}
                onClick={handleSubmit}
              >
                {busy ? "Submitting..." : "Submit Payment"}
              </button>
            </div>
          )}

          {submitted && (
            <div className="sp-success" role="status">
              <h3>Payment Submitted Successfully</h3>

              <strong>{submitted.name}</strong>

              <p>
                Received: {money(submitted.received_amount)}
              </p>

              <p>
                Invoice Status: {submitted.invoice_status}
              </p>

              <p>
                Total Booking Paid:
                {" "}{money(submitted.booking_paid_amount)}
              </p>

              <p>
                Remaining Outstanding:
                {" "}{money(submitted.invoice_outstanding)}
              </p>

              <button
                type="button"
                className="si-primary-action"
                onClick={handleClose}
              >
                Return to Invoice
              </button>
            </div>
          )}

        </>
      )}

    </section>
  );
}
