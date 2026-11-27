import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../services/api";
import OnlinePaymentAction from "../components/OnlinePaymentAction";

export default function ClientPayments() {

  const [searchParams, setSearchParams] = useSearchParams();
  const booking = searchParams.get("booking") || "";
  const [data, setData] = useState({
    invoices: [],
    payments: [],
  });

  const [loading, setLoading] = useState(true);
  const [providers, setProviders] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [error, setError] = useState("");
  const [refreshWarning, setRefreshWarning] = useState("");
  const [onlinePaymentAvailable, setOnlinePaymentAvailable] = useState(false);

  const [paymentMessage, setPaymentMessage] = useState(
    "Checking online payment availability..."
  );

  const requestVersion = useRef(0);

  const refreshPaymentStatus = useCallback(async (initial = false) => {

    const version = ++requestVersion.current;

    if (initial === true) {
      setLoading(true);
      setError("");
      setRefreshWarning("");
      setData({ invoices: [], payments: [] });
      setTransactions([]);
      setProviders([]);
      setOnlinePaymentAvailable(false);
    }

    const results = await Promise.allSettled([
      api.get(
        "/method/al_wafd.api.client_payments.my_payments",
        {
          params: booking ? { booking } : {},
          timeout: 20000,
        }
      ),

      api.get(
        "/method/al_wafd.api.online_payment.get_my_payment_transactions",
        { timeout: 20000 }
      ),

      api.get(
        "/method/al_wafd.api.online_payment.get_payment_availability",
        { timeout: 20000 }
      ),
    ]);

    if (version !== requestVersion.current) return;

    const [payments, transactionResult, availability] = results;

    if (payments.status === "fulfilled") {

      setData(
        payments.value.data.message || {
          invoices: [],
          payments: [],
        }
      );

      setError("");

    } else if (initial === true) {

      setError("Unable to load payments. Please refresh.");

    }

    if (transactionResult.status === "fulfilled") {

      setTransactions(
        transactionResult.value.data.message || []
      );

    }

    if (
      availability.status === "fulfilled" &&
      transactionResult.status === "fulfilled" &&
      payments.status === "fulfilled"
    ) {

      const result = availability.value.data.message || {};

      setOnlinePaymentAvailable(result.available === true);
      setProviders(result.providers || []);

      setPaymentMessage(
        result.message || "Online payments are unavailable."
      );

    } else {

      setOnlinePaymentAvailable(false);
      setProviders([]);

      setPaymentMessage(
        "Online payments are temporarily unavailable."
      );

    }

    setRefreshWarning(
      results.some((result) => result.status === "rejected")
        ? "Some payment information could not be refreshed."
        : ""
    );

    setLoading(false);

  }, [booking]);

  useEffect(() => {

    refreshPaymentStatus(true);

    const refresh = () => {
      if (!document.hidden) refreshPaymentStatus();
    };

    const timer = setInterval(refresh, 30000);

    window.addEventListener("focus", refresh);

    return () => {
      requestVersion.current += 1;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };

  }, [refreshPaymentStatus]);

  async function downloadReceipt(paymentName) {
    try {
      const response = await api.get(
        "/method/al_wafd.api.client_payments.download_receipt",
        {
          params: { payment_name: paymentName },
          responseType: "blob",
        }
      );

      const blob = new Blob([response.data], {
        type: "application/pdf",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `${paymentName}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      alert("Unable to download receipt.");
    }
  }

  if (loading) return <div className="responsive-client-page" style={{ padding: 24 }}>Loading payments...</div>;
  if (error) return <div style={{ padding: 24, color: "red" }}>{error}</div>;

  return (
    <div className="responsive-client-page" style={{ padding: 24 }}>
      <h1>My Payments & Invoices</h1>

      {booking && (
        <div style={{
          padding: 18,
          border: "1px solid #dbe4ee",
          borderRadius: 10,
          background: "#f8fafc",
          marginBottom: 24,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}>
          <div>
            <small>Selected Booking</small>
            <h3 style={{ margin: "5px 0" }}>
              {booking}
            </h3>
          </div>

          <button
            type="button"
            onClick={() => {
              const params = new URLSearchParams(searchParams);
              params.delete("booking");
              setSearchParams(params);
            }}
            style={{
              padding: "10px 16px",
              background: "#17324d",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
            }}
          >
            View All Payments
          </button>
        </div>
      )}

      <div style={{
        padding: 16,
        marginBottom: 24,
        borderRadius: 10,
        border: "1px solid #dbe4ee",
        background: "#f8fafc"
      }}>
        <strong>Online Payments</strong>
        <p style={{
          margin: "8px 0 0",
          color: "#64748b",
          fontSize: 14
        }}>
          {paymentMessage}
        </p>
      </div>

      {refreshWarning && (
        <p role="status" style={{ color: "#b45309" }}>
          {refreshWarning}
        </p>
      )}

      <h2>Invoices</h2>

      {data.invoices.length === 0 ? (
        <p>
          {booking
            ? "No invoices available for this booking."
            : "No invoices available."}
        </p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Booking</th>
                <th>Date</th>
                <th>Total</th>
                <th>Outstanding</th>
                <th>Status</th>
                <th>Payment Action</th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((row) => (
                <tr key={row.name}>
                  <td>{row.name}</td>
                  <td>{row.custom_travel_booking || "-"}</td>
                  <td>{row.posting_date}</td>
                  <td>{row.currency} {row.grand_total}</td>
                  <td>{row.currency} {row.outstanding_amount}</td>
                  <td>{row.status}</td>
                  <td>

                    <OnlinePaymentAction
                      invoice={row}
                      transactions={transactions}
                      providers={providers}
                      available={onlinePaymentAvailable}
                      onRefresh={refreshPaymentStatus}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 style={{ marginTop: 32 }}>Payment History</h2>

      {data.payments.length === 0 ? (
        <p>No payments available.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Payment</th>
                <th>Invoice</th>
                <th>Date</th>
                <th>Amount</th>
                <th>Mode</th>
                <th>Receipt</th>
              </tr>
            </thead>
            <tbody>
              {data.payments.map((row, index) => (
                <tr key={`${row.payment_entry}-${index}`}>
                  <td>{row.payment_entry}</td>
                  <td>{row.invoice}</td>
                  <td>{row.posting_date}</td>
                  <td>{row.currency} {row.allocated_amount}</td>
                  <td>{row.mode_of_payment || "-"}</td>
                  <td>
                    <button onClick={() => downloadReceipt(row.payment_entry)}>
                      Download PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
