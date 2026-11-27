import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plane,
  CalendarDays,
  AlertTriangle,
  ArrowRight,
  Upload,
  CreditCard,
  Plus,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

import api from "../services/api";
import "./ClientHomeSummary.css";

function daysUntilDeparture(value) {
  if (!value) return null;

  const match = String(value).match(
    /^(\d{4})-(\d{2})-(\d{2})$/
  );

  if (!match) return null;

  const now = new Date();

  const current = Date.UTC(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  const departure = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  );

  return Math.round(
    (departure - current) / 86400000
  );
}

export default function ClientHomeSummary({
  onUpload,
  refreshKey = 0,
}) {
  const navigate = useNavigate();

  const [journeys, setJourneys] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [journeyError, setJourneyError] = useState(false);
  const [alertError, setAlertError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setJourneyError(false);
    setAlertError(false);
    setJourneys([]);
    setAlerts([]);

    Promise.allSettled([
      api.get("/method/al_wafd.api.client_journey.my_journeys"),
      api.get("/method/al_wafd.api.client_alerts.my_alerts"),
    ]).then(([journeyResult, alertResult]) => {
      if (!active) return;

      if (
        journeyResult.status === "fulfilled" &&
        Array.isArray(journeyResult.value.data.message)
      ) {
        setJourneys(journeyResult.value.data.message);
      } else {
        setJourneyError(true);
      }

      if (
        alertResult.status === "fulfilled" &&
        Array.isArray(alertResult.value.data.message)
      ) {
        setAlerts(alertResult.value.data.message);
      } else {
        setAlertError(true);
      }

      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [revision, refreshKey]);

  const priority = {
    Critical: 0,
    High: 1,
    Medium: 2,
    Low: 3,
  };

  const urgentAlerts = alerts
    .filter((alert) =>
      ["Pending", "Sent"].includes(alert.status) &&
      ["Critical", "High"].includes(alert.priority)
    )
    .sort((a, b) => {
      const passportRank = (item) =>
        item.alert_type === "Passport Expiry" &&
        item.priority === "Critical" ? 0 : 1;

      return (
        passportRank(a) - passportRank(b) ||
        (priority[a.priority] ?? 9) -
        (priority[b.priority] ?? 9) ||
        String(a.due_date || "9999").localeCompare(
          String(b.due_date || "9999")
        )
      );
    });

  const activeTrips = journeys
    .filter((journey) =>
      journey.booking &&
      ["Pending", "Awaiting Payment", "Confirmed", "In Progress"]
        .includes(journey.status)
    )
    .sort((a, b) => {
      const rank = (item) => {
        if (item.status === "In Progress") return 0;

        const days = daysUntilDeparture(item.departure_date);

        if (days === null) return 2;

        return days >= 0 ? 1 : 3;
      };

      return (
        rank(a) - rank(b) ||
        String(a.departure_date || "9999").localeCompare(
          String(b.departure_date || "9999")
        )
      );
    });

  const trip = activeTrips[0];

  const departureDays = daysUntilDeparture(
    trip?.departure_date
  );

  const departureLabel =
    trip?.status === "In Progress"
      ? "Journey in progress"
      : departureDays === null
        ? "Departure date pending"
        : departureDays === 0
          ? "Departure scheduled today"
          : departureDays > 0
            ? `${departureDays} ${departureDays === 1 ? "day" : "days"} until departure`
            : "Scheduled departure date has passed";

  const progress = Math.min(
    100,
    Math.max(0, Number(trip?.progress) || 0)
  );

  const nextStep = trip?.milestones?.find(
    (step) =>
      !["Completed", "Not Required"].includes(step.status)
  );

  const actions = [
    {
      title: "New Enquiry",
      icon: Plus,
      action: () => navigate("/client/enquiries?action=new"),
    },
    {
      title: "Upload Document",
      icon: Upload,
      action: onUpload,
    },
    {
      title: "Track Booking",
      icon: Plane,
      action: () => navigate("/client/tracking"),
    },
    {
      title: "Payments",
      icon: CreditCard,
      action: () => navigate("/client/payments"),
    },
  ];

  return (
    <section className="aw-home-summary">

      <div className="aw-home-heading">
        <div>
          <h2>Your Travel Overview</h2>
          <p>Everything you need for your next journey.</p>
        </div>

        <button
          type="button"
          className="aw-home-refresh"
          disabled={loading}
          onClick={() => setRevision((value) => value + 1)}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="aw-home-empty">
          Loading your travel overview...
        </div>
      ) : (
        <>
          {alertError ? (
            <div className="aw-home-error" role="alert">
              Unable to load your travel alerts.
            </div>
          ) : urgentAlerts.length > 0 ? (
            <div className="aw-home-alerts">

              <div className="aw-home-alert-heading">
                <AlertTriangle size={22} />
                <h3>Action Required</h3>
                <span>{urgentAlerts.length}</span>
              </div>

              {urgentAlerts.slice(0, 3).map((alert) => (
                <article
                  key={alert.name}
                  className={`aw-home-alert ${alert.priority.toLowerCase()}`}
                >
                  <div>
                    <span className="aw-home-alert-priority">
                      {alert.priority}
                    </span>

                    <h4>{alert.alert_type}</h4>
                    <p>{alert.message}</p>

                    {alert.due_date && (
                      <small>Due: {alert.due_date}</small>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(
                      "/client/alerts?alert=" +
                      encodeURIComponent(alert.name)
                    )}
                  >
                    Take Action
                    <ArrowRight size={16} />
                  </button>
                </article>
              ))}

              <button
                type="button"
                className="aw-home-all-alerts"
                onClick={() => navigate("/client/alerts")}
              >
                View All Alerts
                <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <div className="aw-home-safe">
              <ShieldCheck size={21} />
              No urgent travel alerts found.
            </div>
          )}

          {journeyError ? (
            <div className="aw-home-error" role="alert">
              Unable to load your active trip.
            </div>
          ) : trip ? (
            <article className="aw-home-trip">

              <div className="aw-home-trip-header">
                <div>
                  <span className="aw-home-eyebrow">
                    YOUR ACTIVE TRIP
                  </span>
                  <h2>{trip.destination || "Travel Journey"}</h2>
                  <p>{trip.booking}</p>
                </div>

                <div className="aw-home-plane">
                  <Plane size={35} />
                </div>
              </div>

              <div className="aw-home-trip-meta">
                <span>
                  <CalendarDays size={17} />
                  {trip.departure_date || "Date to be confirmed"}
                </span>

                <span className="aw-home-trip-status">
                  {trip.status}
                </span>
              </div>

              <div className="aw-home-countdown">
                <CalendarDays size={20} />
                <div>
                  <small>Departure Countdown</small>
                  <strong>{departureLabel}</strong>
                </div>
              </div>

              <div className="aw-home-progress-label">
                <span>Travel Readiness</span>
                <strong>{progress}%</strong>
              </div>

              <div
                className="aw-home-progress"
                role="progressbar"
                aria-label="Travel readiness"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div style={{ width: `${progress}%` }} />
              </div>

              <p className="aw-home-progress-caption">
                {trip.completed_milestones} of{" "}
                {trip.total_milestones} applicable milestones completed
              </p>

              {nextStep && (
                <div className="aw-home-next-step">
                  <span>Next milestone</span>
                  <strong>{nextStep.label}</strong>
                </div>
              )}

              <button
                type="button"
                className="aw-home-track"
                onClick={() => navigate("/client/tracking")}
              >
                View Full Journey
                <ArrowRight size={17} />
              </button>

              {activeTrips.length > 1 && (
                <p className="aw-home-progress-caption">
                  You have {activeTrips.length} active bookings.
                  View tracking for all journeys.
                </p>
              )}
            </article>
          ) : (
            <div className="aw-home-empty">
              <Plane size={30} />
              <h3>No active bookings</h3>
              <p>Start planning your next journey.</p>

              <button
                type="button"
                onClick={() => navigate("/client/enquiries?action=new")}
              >
                New Travel Enquiry
                <ArrowRight size={16} />
              </button>
            </div>
          )}
        </>
      )}

      <h3 className="aw-home-actions-title">Quick Actions</h3>

      <div className="aw-home-actions">
        {actions.map(({ title, icon: Icon, action }) => (
          <button
            key={title}
            type="button"
            onClick={action}
          >
            <span className="aw-home-action-icon">
              <Icon size={23} />
            </span>
            <strong>{title}</strong>
            <ArrowRight size={16} />
          </button>
        ))}
      </div>

    </section>
  );
}
