import { useEffect, useState } from "react";
import api from "../services/api";
import "../components/Finance.css";

const modules = [
  { label: "Travel Enquiries", doctype: "Travel Enquiry" },
  { label: "Travel Bookings", doctype: "Travel Booking" },
  { label: "Visa Applications", doctype: "Visa Application" },
  { label: "Smart Alerts", doctype: "Smart Alert" },
  { label: "Sales Invoices", doctype: "Sales Invoice" },
];

export default function Reports() {
  const [counts, setCounts] = useState({});
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");

    try {
      const results = await Promise.all(
        modules.map(async (module) => {
          const response = await api.get(
            "/method/frappe.client.get_count",
            { params: { doctype: module.doctype } }
          );

          return [module.label, Number(response.data.message || 0)];
        })
      );

      setCounts(Object.fromEntries(results));

      const response = await api.get("/resource/Travel Booking", {
        params: {
          fields: JSON.stringify([
            "name",
            "customer",
            "booking_status",
            "payment_status",
            "outstanding_amount",
            "payment_due_date",
          ]),
          filters: JSON.stringify([
            ["payment_status", "in", ["Unpaid", "Partially Paid", "Overdue"]],
          ]),
          limit_page_length: 100,
        },
      });

      setBookings(response.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="finance-page">
      <div className="finance-heading">
        <p>AL WAFD / ANALYTICS</p>
        <h1>Reports & Overview</h1>
      </div>

      {error && <div className="finance-error">{error}</div>}

      <div className="finance-toolbar">
        <button onClick={load} disabled={loading}>
          {loading ? "Loading..." : "Refresh Reports"}
        </button>
      </div>

      <div className="finance-detail-grid">
        {modules.map((module) => (
          <div className="finance-card" key={module.doctype}>
            <div className="finance-detail">
              <span>{module.label}</span>
              <strong style={{ fontSize: 30 }}>
                {loading ? "..." : counts[module.label] ?? "—"}
              </strong>
            </div>
          </div>
        ))}
      </div>

      <h2 style={{ marginTop: 30 }}>Outstanding Booking Payments</h2>

      <div className="finance-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Booking</th>
              <th>Customer</th>
              <th>Booking Status</th>
              <th>Payment Status</th>
              <th>Outstanding</th>
              <th>Due Date</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((row) => (
              <tr key={row.name}>
                <td>{row.name}</td>
                <td>{row.customer}</td>
                <td>{row.booking_status}</td>
                <td>{row.payment_status}</td>
                <td>{row.outstanding_amount}</td>
                <td>{row.payment_due_date || "—"}</td>
              </tr>
            ))}

            {!bookings.length && (
              <tr>
                <td colSpan="6">
                  {loading ? "Loading..." : "No outstanding bookings found."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
