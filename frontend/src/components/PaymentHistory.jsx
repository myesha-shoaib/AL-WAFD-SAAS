import PaymentDetail from "./PaymentDetail";
import api from "../services/api";
import { useEffect, useState } from "react";
import { getInvoicePaymentHistory } from "../services/finance";

export default function PaymentHistory({ invoice }) {
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [openingPayment, setOpeningPayment] = useState("");
  const [paymentError, setPaymentError] = useState("");

  const [history, setHistory] = useState(null);

  async function openPayment(name) {
    if (openingPayment) return;

    setOpeningPayment(name);
    setPaymentError("");

    try {
      const response = await api.get(
        `/resource/Payment Entry/${encodeURIComponent(name)}`
      );

      setSelectedPayment(response.data.data);
    } catch (err) {
      setPaymentError(
        err.response?.status === 403
          ? "You do not have permission to view this payment."
          : "Unable to open payment details."
      );
    } finally {
      setOpeningPayment("");
    }
  }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError("");
    setHistory(null);

    getInvoicePaymentHistory(invoice.name)
      .then((result) => {
        if (active) setHistory(result);
      })
      .catch((err) => {
        if (active) {
          setError(
            err.response?.status === 403
              ? "You do not have permission to view payment history."
              : "Unable to load payment history. Please try again."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    invoice.name,
    invoice.modified,
    invoice.outstanding_amount,
    refreshKey
  ]);

  function money(value, currency) {
    return `${currency || invoice.currency || ""} ${Number(
      value || 0
    ).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
  }

  function formatDate(value) {
    if (!value) return "—";

    const date = new Date(`${value.slice(0, 10)}T00:00:00`);

    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric"
        });
  }

  if (selectedPayment) {
    return (
      <section className="ph-section">
        <div className="pd-actions">
          <button
            type="button"
            className="ph-refresh"
            onClick={() => {
              setSelectedPayment(null);
              setRefreshKey((value) => value + 1);
            }}
          >
            Back to Payment History
          </button>
        </div>

        <PaymentDetail
          payment={selectedPayment}
          onCancelled={async () => {
            setSelectedPayment(null);
            setRefreshKey(value => value + 1);
          }}
        />
      </section>
    );
  }

  return (
    <section className="ph-section">
      <div className="ph-heading">
        <div>
          <h3>Payment History</h3>
          <p>Payment transactions linked to this invoice.</p>
        </div>

        <button
          type="button"
          className="ph-refresh"
          disabled={loading}
          onClick={() => setRefreshKey((value) => value + 1)}
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {paymentError && (
        <div className="ph-error" role="alert">
          {paymentError}
        </div>
      )}

      {loading && (
        <div className="ph-empty">
          Loading payment history...
        </div>
      )}

      {error && (
        <div className="ph-error" role="alert">
          {error}
        </div>
      )}

      {!loading && !error && history && (
        <>
          <div className="ph-summary">
            <div className="ph-summary-card">
              <span>Invoice Total</span>
              <strong>
                {money(history.invoice_total, history.currency)}
              </strong>
            </div>

            <div className="ph-summary-card ph-received">
              <span>Recorded Payments</span>
              <strong>
                {money(
                  history.total_received,
                  history.allocation_currency
                )}
              </strong>
            </div>

            <div className="ph-summary-card">
              <span>Draft Payments</span>
              <strong>
                {money(
                  history.total_draft,
                  history.allocation_currency
                )}
              </strong>
            </div>

            <div className="ph-summary-card">
              <span>Outstanding Balance</span>
              <strong>
                {money(
                  history.outstanding_amount,
                  history.currency
                )}
              </strong>
            </div>
          </div>

          {history.payments.length === 0 ? (
            <div className="ph-empty">
              No accessible payment transactions found.
            </div>
          ) : (
            <div className="ph-table-wrap">
              <table className="ph-table">
                <thead>
                  <tr>
                    <th>Payment Entry</th>
                    <th>Payment Date</th>
                    <th>Method</th>


                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {history.payments.map((payment) => (
                    <tr key={payment.name}>
                      <td className="ph-payment-id">
                        <button
                          type="button"
                          className="pd-payment-link"
                          disabled={Boolean(openingPayment)}
                          onClick={() => openPayment(payment.name)}
                        >
                          {openingPayment === payment.name
                            ? "Opening..."
                            : payment.name}
                        </button>
                      </td>

                      <td>{formatDate(payment.posting_date)}</td>

                      <td>{payment.mode_of_payment || "—"}</td>





                      <td className="ph-amount">
                        {money(
                          payment.allocated_amount,
                          payment.currency
                        )}
                      </td>

                      <td>
                        <span
                          className={`ph-badge ph-status-${payment.docstatus}`}
                        >
                          {payment.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="ph-footer">
            <span>
              {history.payment_count} payment transaction(s)
            </span>

            <span>
              Recorded payments include accessible submitted
              Payment Entries only.
            </span>
          </div>
        </>
      )}
    </section>
  );
}
