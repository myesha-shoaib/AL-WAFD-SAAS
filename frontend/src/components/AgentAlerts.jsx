import { useEffect, useState } from "react";
import {
  Bell,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
} from "lucide-react";

import api from "../services/api";
import "./AgentAlerts.css";

const PAGE_SIZE = 20;

const categories = [
  "Passport Expiry",
  "Visa Expiry",
  "Visa Application Pending",
  "Document Expiry",
  "Missing Document",
  "Payment Due",
  "Travel Departure",
  "Booking Status Change",
];

const guidance = {
  "Passport Expiry": "Contact your client regarding passport renewal.",
  "Visa Expiry": "Review visa validity with travel staff.",
  "Visa Application Pending": "Contact travel staff for a visa update.",
  "Document Expiry": "Request an updated document from your client.",
  "Missing Document": "Ask your client to upload the required documents.",
  "Payment Due": "Follow up with your client regarding payment.",
  "Travel Departure": "Review the client's travel arrangements.",
  "Booking Status Change": "Review the latest booking status.",
};

export default function AgentAlerts({ onRefresh }) {
  const [data, setData] = useState(null);
  const [priority, setPriority] = useState("");
  const [category, setCategory] = useState("");
  const [start, setStart] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError("");
    setData(null);

    api.get("/method/al_wafd.api.agent_alerts.my_alerts", {
      params: {
        start,
        page_length: PAGE_SIZE,
        ...(priority ? { priority } : {}),
        ...(category ? { alert_type: category } : {}),
      },
    })
      .then(({ data }) => {
        if (active) setData(data.message);
      })
      .catch(() => {
        if (active) {
          setError("Unable to load client alerts. Please try again.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [start, priority, category, revision]);

  function refresh() {
    setRevision((value) => value + 1);
    onRefresh?.();
  }

  return (
    <section className="agent-alerts" id="agent-alerts">

      <div className="aa-header">
        <div className="aa-title">
          <div className="aa-icon">
            <Bell size={24} />
          </div>
          <div>
            <span className="aa-eyebrow">CLIENT MONITORING</span>
            <h2>Smart Alerts</h2>
            <p>Stay ahead of important client requirements.</p>
          </div>
        </div>

        <button
          type="button"
          className="aa-refresh"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <div className="aa-summary">
        <div className="aa-stat">
          <Bell size={19} />
          <span>Matching Alerts</span>
          <strong>{data?.total ?? "—"}</strong>
        </div>

        <div className="aa-stat aa-stat-critical">
          <ShieldAlert size={19} />
          <span>Critical</span>
          <strong>{data?.critical ?? "—"}</strong>
        </div>

        <div className="aa-stat aa-stat-high">
          <AlertTriangle size={19} />
          <span>High Priority</span>
          <strong>{data?.high ?? "—"}</strong>
        </div>
      </div>

      <div className="aa-filters">
        <label>
          Priority
          <select
            value={priority}
            onChange={(event) => {
              setPriority(event.target.value);
              setStart(0);
            }}
          >
            <option value="">All priorities</option>
            {["Critical", "High", "Medium", "Low"].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>

        <label>
          Alert Category
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setStart(0);
            }}
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <div className="aa-error" role="alert">{error}</div>
      )}

      {loading && (
        <div className="aa-empty">Loading client alerts...</div>
      )}

      {!loading && !error && data?.alerts?.length === 0 && (
        <div className="aa-empty">
          <CheckCircle2 size={36} />
          <h3>No matching alerts</h3>
          <p>There are no active alerts matching your filters.</p>
        </div>
      )}

      <div className="aa-list">
        {!loading && data?.alerts?.map((alert) => (
          <article
            key={alert.name}
            className={`aa-card aa-${(alert.priority || "medium").toLowerCase()}`}
          >
            <div className="aa-card-heading">
              <h3>{alert.alert_type}</h3>
              <span className="aa-badge">{alert.priority}</span>
            </div>

            <div className="aa-customer">
              {alert.customer_name || alert.customer}
            </div>

            <p>{alert.message}</p>

            <div className="aa-meta">
              <span>
                <CalendarDays size={15} />
                Due: {alert.due_date || "—"}
              </span>

              {alert.travel_booking && (
                <span>Booking: {alert.travel_booking}</span>
              )}
            </div>

            <div className="aa-guidance">
              {guidance[alert.alert_type] ||
                "Review this alert with travel staff."}
            </div>
          </article>
        ))}
      </div>

      {data && (data.total > PAGE_SIZE || start > 0) && (
        <div className="aa-pagination">
          <button
            type="button"
            disabled={loading || start === 0}
            onClick={() => setStart(Math.max(0, start - PAGE_SIZE))}
          >
            <ChevronLeft size={17} />
            Previous
          </button>

          <span>
            Page {Math.floor(start / PAGE_SIZE) + 1}
            {" / "}
            {Math.max(1, Math.ceil(data.total / PAGE_SIZE))}
          </span>

          <button
            type="button"
            disabled={loading || start + PAGE_SIZE >= data.total}
            onClick={() => setStart(start + PAGE_SIZE)}
          >
            Next
            <ChevronRight size={17} />
          </button>
        </div>
      )}

      <div className="aa-footer">
        Alerts are generated automatically from ERPNext records.
        Travel staff manage verification and resolution.
      </div>
    </section>
  );
}
