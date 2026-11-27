import { useEffect, useState } from "react";
import {
  CalendarCheck, CircleCheck, Wallet, PlaneTakeoff,
  ArrowUpRight, ShieldCheck, Bell, ArrowRight, Activity,
  RefreshCw, AlertCircle
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Link } from "react-router-dom";
import {
  getDashboardData,
  getMonthlyBookingAnalytics,
} from "../services/dashboard";

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
};

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [analytics, setAnalytics] = useState([]);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState("");

  async function loadDashboard() {
    setLoading(true);
    setError("");

    try {
      const result = await getDashboardData();
      setData(result);
    } catch (err) {
      console.error("Dashboard API error:", err);
      setError(
        err.response?.data?.message ||
        "Unable to load dashboard data. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadAnalytics() {
    setAnalyticsLoading(true);
    setAnalyticsError("");

    try {
      const result = await getMonthlyBookingAnalytics();
      setAnalytics(result);
    } catch (err) {
      console.error("Booking analytics error:", err);
      setAnalyticsError("Unable to load booking trends.");
    } finally {
      setAnalyticsLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
    loadAnalytics();
  }, []);

  function refreshDashboard() {
    loadDashboard();
    loadAnalytics();
  }

  const cards = [
    {
      title: "Total Bookings",
      value: data?.totalBookings ?? "—",
      icon: CalendarCheck,
      tag: "All bookings",
    },
    {
      title: "Confirmed Bookings",
      value: data?.confirmedBookings ?? "—",
      icon: CircleCheck,
      tag: "Active confirmations",
    },
    {
      title: "Outstanding Payments",
      value: data
        ? `SAR ${Number(data.outstandingPayments || 0).toLocaleString()}`
        : "—",
      icon: Wallet,
      tag: "Awaiting collection",
    },
    {
      title: "Upcoming Departures",
      value: data?.upcomingDepartures ?? "—",
      icon: PlaneTakeoff,
      tag: "Next 30 days",
    },
  ];

  return (
    <div className="dashboard">
      <div className="welcome-row">
        <div>
          <div className="eyebrow">
            <Activity size={14} /> LIVE WORKSPACE OVERVIEW
          </div>
          <h1>Good to see you.</h1>
          <p>Here's what's happening across your travel operations.</p>
        </div>

        <button
          type="button"
          className="primary-button"
          onClick={refreshDashboard}
          disabled={loading}
        >
          <RefreshCw size={17} />
          {loading ? "Refreshing..." : "Refresh Data"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            padding: 15,
            marginBottom: 20,
            borderRadius: 12,
            background: "#fff0f0",
            color: "#a52a2a",
          }}
        >
          <AlertCircle size={20} />
          {error}
        </div>
      )}

      <div className="stats-grid">
        {cards.map(({ title, value, icon: Icon, tag }) => (
          <div className="stat-card" key={title}>
            <div className="stat-card-top">
              <span>{title}</span>
              <div className="stat-icon">
                <Icon size={20} />
              </div>
            </div>
            <div className="stat-value">
              {loading && !data ? "..." : value}
            </div>
            <div className="stat-tag">{tag}</div>
          </div>
        ))}
      </div>

      <div className="dashboard-grid">
        <section className="panel analytics-panel">
          <div className="panel-header">
            <div>
              <h2>Booking Analytics</h2>
              <p>Booking activity over time</p>
            </div>
            <span className="panel-badge">
              Live data connected
            </span>
          </div>

          <div className="booking-chart-container">
            {analyticsLoading ? (
              <div className="booking-chart-state">
                <RefreshCw size={24} className="chart-spinner" />
                <span>Loading booking analytics...</span>
              </div>
            ) : analyticsError ? (
              <div className="booking-chart-state">
                <AlertCircle size={24} />
                <span>{analyticsError}</span>
                <button type="button" onClick={loadAnalytics}>
                  Retry
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart
                  data={analytics}
                  margin={{ top: 15, right: 15, left: -20, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="bookingGold" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#c9a46a" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#c9a46a" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid
                    strokeDasharray="3 5"
                    vertical={false}
                    stroke="#e8edf4"
                  />

                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "#8794a8", fontSize: 12 }}
                  />

                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "#8794a8", fontSize: 12 }}
                  />

                  <Tooltip
                    formatter={(value) => [value, "Bookings"]}
                    labelFormatter={(label, payload) =>
                      payload?.[0]?.payload?.year
                        ? `${label} ${payload[0].payload.year}`
                        : label
                    }
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #e8edf4",
                      boxShadow: "0 12px 35px rgba(15, 35, 65, 0.1)",
                    }}
                  />

                  <Area
                    type="monotone"
                    dataKey="bookings"
                    stroke="#c9a46a"
                    strokeWidth={3}
                    fill="url(#bookingGold)"
                    dot={{ r: 4, fill: "#c9a46a", strokeWidth: 0 }}
                    activeDot={{ r: 7 }}
                    animationDuration={900}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="panel quick-panel">
          <div className="panel-header">
            <div>
              <h2>Operations Overview</h2>
              <p>Quick access to your modules</p>
            </div>
          </div>

          <Link className="quick-link" to="/visas">
            <div className="quick-icon">
              <ShieldCheck size={19} />
            </div>
            <div>
              <strong>Visa Applications</strong>
              <span>
                {data?.visaApplications ?? "—"} applications
              </span>
            </div>
            <ArrowRight size={17} />
          </Link>

          <Link className="quick-link" to="/alerts">
            <div className="quick-icon">
              <Bell size={19} />
            </div>
            <div>
              <strong>Smart Alerts</strong>
              <span>
                {data?.activeAlerts ?? "—"} active alerts
              </span>
            </div>
            <ArrowRight size={17} />
          </Link>

          <Link className="quick-link" to="/payments">
            <div className="quick-icon">
              <Wallet size={19} />
            </div>
            <div>
              <strong>Payments</strong>
              <span>Review payment activity</span>
            </div>
            <ArrowRight size={17} />
          </Link>
        </section>
      </div>

      <section className="panel recent-panel">
        <div className="panel-header">
          <div>
            <h2>Recent Bookings</h2>
            <p>Your latest travel reservations</p>
          </div>
          <Link to="/bookings" className="text-link">
            View all <ArrowRight size={16} />
          </Link>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>BOOKING ID</th>
                <th>CUSTOMER</th>
                <th>DESTINATION</th>
                <th>DEPARTURE</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan="5" className="empty-table">
                    Loading bookings...
                  </td>
                </tr>
              ) : data?.recentBookings?.length ? (
                data.recentBookings.map((booking) => (
                  <tr key={booking.name}>
                    <td>{booking.name}</td>
                    <td>{booking.customer || "—"}</td>
                    <td>
                      {booking.destination_country || "—"}
                    </td>
                    <td>{formatDate(booking.departure_date)}</td>
                    <td>
                      <span className="panel-badge">
                        {booking.booking_status || "—"}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="empty-table">
                    {error
                      ? "Booking data could not be loaded."
                      : "No bookings found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
