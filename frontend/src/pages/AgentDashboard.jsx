import { useEffect, useState } from "react";
import {
  UsersRound,
  FileText,
  Plane,
  Bell,
  LogOut,
  ShieldCheck,
  BriefcaseBusiness,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { BrandName } from "../context/BrandingContext";
import api from "../services/api";

import "./AgentDashboard.css";
import AgentClients from "../components/AgentClients";
import AgentEnquiries from "../components/AgentEnquiries";
import AgentAlerts from "../components/AgentAlerts";

const modules = [
  {
    title: "My Clients",
    description: "Manage your assigned customers",
    icon: UsersRound,
    target: "agent-clients-section",
    action: "Open Clients",
  },
  {
    title: "Travel Enquiries",
    description: "Prepare and track travel enquiries",
    icon: FileText,
    target: "agent-enquiries-section",
    action: "Open Enquiries",
  },
  {
    title: "Bookings & Visas",
    description: "Monitor your clients' travel progress",
    icon: Plane,
    target: "agent-clients-section",
    action: "Select Client",
  },
  {
    title: "Client Alerts",
    description: "Review important customer notifications",
    icon: Bell,
    target: "agent-alerts-section",
    action: "Open Alerts",
  },
];

export default function AgentDashboard() {
  const { logout } = useAuth();

  const [profile, setProfile] = useState(null);
  const [stats, setStats] = useState(null);

  const [drilldown, setDrilldown] = useState(null);

  async function openDashboardRecords(label, target) {

    if (label === "Client Alerts") {
      document.getElementById(target)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      return;
    }

    const categories = {
      "Assigned Clients": "assigned_clients",
      "Active Clients": "active_clients",
      "Pending Quotations": "pending_quotes",
      "Active Bookings": "active_bookings",
    };

    setDrilldown({ label, loading: true, records: [] });

    try {
      const { data } = await api.get(
        "/method/al_wafd.api.agent_dashboard.get_dashboard_records",
        { params: { category: categories[label] } }
      );

      setDrilldown(current =>
        current?.label === label
          ? { label, loading: false, records: data.message || [] }
          : current
      );
    } catch {
      setDrilldown(current =>
        current?.label === label
          ? { label, loading: false, records: [], error: true }
          : current
      );
    }
  }

  const [statsError, setStatsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    api.get("/method/al_wafd.api.agent_auth.my_agent_profile")
      .then((response) => {
        const data = response.data.message;

        if (!data?.agent || data.portal_type !== "agent") {
          throw new Error("Invalid agent profile");
        }

        if (active) setProfile(data);
      })
      .catch(() => {
        if (active) {
          setError(
            "Agent access is unavailable. Please contact your administrator."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!profile) return;

    let active = true;

    api.get("/method/al_wafd.api.agent_dashboard.get_dashboard")
      .then(({ data }) => {
        if (active) setStats(data.message);
      })
      .catch(() => {
        if (active) setStatsError(true);
      });

    return () => {
      active = false;
    };
  }, [profile]);

  if (loading) {
    return (
      <div className="auth-loading">
        Verifying agent workspace...
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="agent-access-error">
        <ShieldCheck size={40} />
        <h2>Agent Access Unavailable</h2>
        <p>{error}</p>
        <button onClick={logout}>Sign Out</button>
      </div>
    );
  }

  return (
    <div className="agent-workspace">

      <header className="agent-topbar">
        <div className="agent-brand">
          <BriefcaseBusiness size={25} />
          <div>
            <strong><BrandName /></strong>
            <span>Agent Portal</span>
          </div>
        </div>

        <button
          className="agent-logout"
          onClick={logout}
        >
          <LogOut size={17} />
          Sign Out
        </button>
      </header>

      <main className="agent-content">
          <style>{`
            .agent-stat-clickable:hover {
              border-color: #176b59 !important;
              transform: translateY(-3px);
              box-shadow: 0 8px 24px rgba(23,107,89,0.12);
            }
            .agent-stat-clickable:focus-visible {
              outline: 3px solid #176b59;
              outline-offset: 3px;
            }
            .agent-section-anchor {
              scroll-margin-top: 24px;
            }
          `}</style>

        <section className="agent-welcome">
          <div>
            <span className="agent-eyebrow">
              PARTNER WORKSPACE
            </span>

            <h1>Welcome, {profile.agent_name}</h1>

            <p>
              {profile.company_name ||
                "Your Al Wafd travel partner workspace"}
            </p>
          </div>

          <div className="agent-status">
            <ShieldCheck size={17} />
            Active Agent
          </div>
        </section>

        <section className="agent-module-grid">
          {[
            ["Assigned Clients", stats?.total_clients, "agent-clients-section"],
            ["Active Clients", stats?.active_clients, "agent-clients-section"],
            ["Pending Quotations", stats?.pending_quotes, "agent-enquiries-section"],
            ["Active Bookings", stats?.active_bookings, "agent-clients-section"],
            ["Client Alerts", stats?.client_alerts, "agent-alerts-section"],
          ].map(([label, value, target]) => (
            <button
              type="button"
              className="agent-module-card agent-stat-clickable"
              key={label}
              onClick={() => openDashboardRecords(label, target)}
              style={{
                cursor: "pointer",
                textAlign: "left",
                width: "100%",
                transition: "all 0.2s ease",
              }}
            >
              <p>{label}</p>
              <h2>{value ?? "—"}</h2>
              <span style={{
                display: "block",
                marginTop: "14px",
                color: "#176b59",
                fontSize: "13px",
                fontWeight: 600,
              }}>
                View Details →
              </span>
            </button>
          ))}
        </section>


        {drilldown && (
          <div className="agent-drilldown-overlay"
            onClick={() => setDrilldown(null)}>

            <section className="agent-drilldown-modal"
              role="dialog"
              aria-modal="true"
              aria-label={drilldown.label}
              onClick={event => event.stopPropagation()}
              onKeyDown={event => {
                if (event.key === "Escape") setDrilldown(null);
              }}>

              <div className="agent-drilldown-header">
                <div>
                  <h2>{drilldown.label}</h2>
                  <p>Records assigned to your workspace</p>
                </div>

                <button type="button" autoFocus
                  onClick={() => setDrilldown(null)}>
                  Close
                </button>
              </div>

              {drilldown.loading ? (
                <p>Loading records...</p>
              ) : drilldown.error ? (
                <p role="alert">Unable to load records.</p>
              ) : !drilldown.records.length ? (
                <p>No matching records found.</p>
              ) : (
                <div className="agent-drilldown-list">
                  {drilldown.records.map(row => (
                    <article key={row.name}>
                      <strong>
                        {row.customer_name || row.name}
                      </strong>

                      {Object.entries(row)
                        .filter(([key]) => key !== "name")
                        .map(([key, value]) => (
                          <p key={key}>
                            <span>{key.replaceAll("_", " ")}: </span>
                            {value ?? "—"}
                          </p>
                        ))}
                    </article>
                  ))}
                </div>
              )}

            </section>
          </div>
        )}

        <div className="agent-quick-heading">
          <h2>Quick Navigation</h2>
          <p>Access your travel operations</p>
        </div>

        <section className="agent-module-grid">
          {modules.map((module) => {
            const Icon = module.icon;

            return (
              <article
                className="agent-module-card"
                key={module.title}
              >
                <div className="agent-module-icon">
                  <Icon size={25} />
                </div>

                <h3>{module.title}</h3>
                <p>{module.description}</p>

                <button
                  type="button"
                  className="agent-module-action"
                  onClick={() => {
                    document
                      .getElementById(module.target)
                      ?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      });
                  }}
                >
                  {module.action} →
                </button>
              </article>
            );
          })}
        </section>

        {statsError && (
          <p role="alert">Dashboard statistics unavailable.</p>
        )}

        <div id="agent-alerts-section" className="agent-section-anchor">
        <AgentAlerts
          onRefresh={() => {
            api.get("/method/al_wafd.api.agent_dashboard.get_dashboard")
              .then(({ data }) => {
                setStats(data.message);
                setStatsError(false);
              })
              .catch(() => setStatsError(true));
          }}
        />
        </div>

        <div id="agent-enquiries-section" className="agent-section-anchor">
          <AgentEnquiries />
        </div>

        <div id="agent-clients-section" className="agent-section-anchor">
          <AgentClients />
        </div>



      </main>
    </div>
  );
}
