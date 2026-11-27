import { useEffect, useState } from "react";
import api from "../services/api";
import "../components/Finance.css";

export default function SmartAlerts() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  async function load() {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/resource/Smart Alert", {
        params: {
          fields: JSON.stringify([
            "name",
            "alert_type",
            "customer",
            "traveller_profile",
            "travel_booking",
            "due_date",
            "priority",
            "status",
            "message",
          ]),
          order_by: "modified desc",
          limit_page_length: 100,
        },
      });

      setRecords(response.data.data || []);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = records.filter((record) =>
    Object.values(record).some((value) =>
      String(value ?? "").toLowerCase().includes(search.toLowerCase())
    )
  );

  return (
    <div className="finance-page">
      <div className="finance-heading">
        <p>AL WAFD / OPERATIONS</p>
        <h1>Smart Alerts</h1>
      </div>

      {error && <div className="finance-error">{error}</div>}

      <div className="finance-toolbar">
        <input
          value={search}
          placeholder="Search alerts..."
          onChange={(event) => setSearch(event.target.value)}
        />
        <button onClick={load}>Refresh</button>
      </div>

      <div className="finance-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Alert</th>
              <th>Type</th>
              <th>Customer</th>
              <th>Booking</th>
              <th>Due Date</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Message</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.name}>
                <td>{row.name}</td>
                <td>{row.alert_type || "—"}</td>
                <td>{row.customer || "—"}</td>
                <td>{row.travel_booking || "—"}</td>
                <td>{row.due_date || "—"}</td>
                <td>{row.priority || "—"}</td>
                <td>{row.status || "—"}</td>
                <td>{row.message || "—"}</td>
              </tr>
            ))}

            {!filtered.length && (
              <tr>
                <td colSpan="8">
                  {loading ? "Loading..." : "No alerts found."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
