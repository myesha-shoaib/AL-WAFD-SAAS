import { useEffect, useState, useRef } from "react";
import {
  CheckCircle2,
  Circle,
  Clock3,
  MinusCircle,
  Plane,
  CalendarDays,
  RefreshCw,
  XCircle,
} from "lucide-react";

import api from "../services/api";
import "./ClientJourneyTimeline.css";

function MilestoneIcon({ status }) {
  switch (status) {
    case "Completed":
      return <CheckCircle2 size={22} />;
    case "In Progress":
      return <Clock3 size={22} />;
    case "Not Required":
      return <MinusCircle size={22} />;
    default:
      return <Circle size={22} />;
  }
}

function JourneyCard({ journey }) {
  const cancelled = journey.status === "Cancelled";

  const progress = Math.min(
    100,
    Math.max(0, Number(journey.progress) || 0)
  );

  return (
    <article className="aw-journey-card">

      <div className="aw-journey-header">
        <div className="aw-journey-destination">
          <div className="aw-journey-plane">
            <Plane size={24} />
          </div>

          <div>
            <h3>{journey.destination || "Travel Journey"}</h3>
            <p>{journey.booking || journey.enquiry}</p>
          </div>
        </div>

        <span className={`aw-journey-badge ${
          cancelled ? "cancelled" : ""
        }`}>
          {journey.status}
        </span>
      </div>

      <div className="aw-journey-date">
        <CalendarDays size={16} />
        Departure: {journey.departure_date || "To be confirmed"}
      </div>

      {cancelled ? (
        <div className="aw-journey-cancelled">
          <XCircle size={20} />
          This travel journey has been cancelled.
        </div>
      ) : (
        <>
          <div className="aw-journey-progress-label">
            <span>Journey Progress</span>
            <strong>{progress}%</strong>
          </div>

          <div
            className="aw-journey-progress"
            role="progressbar"
            aria-label="Journey progress"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div style={{ width: `${progress}%` }} />
          </div>

          <p className="aw-journey-progress-caption">
            {journey.completed_milestones} of{" "}
            {journey.total_milestones} applicable milestones completed
          </p>

          <div className="aw-journey-timeline">

            {(journey.milestones || []).map((step, index) => (
              <div
                key={step.key}
                className={`aw-journey-step ${
                  step.status.toLowerCase().replaceAll(" ", "-")
                }`}
              >
                <div className="aw-journey-step-icon">
                  <MilestoneIcon status={step.status} />
                </div>

                <div className="aw-journey-step-content">
                  <span className="aw-journey-step-number">
                    STEP {String(index + 1).padStart(2, "0")}
                  </span>

                  <h4>{step.label}</h4>

                  {step.detail && (
                    <p>{step.detail}</p>
                  )}
                </div>

                <span className="aw-journey-step-status">
                  {step.status}
                </span>
              </div>
            ))}

          </div>

          {journey.travellers?.length > 0 && (
            <div className="aw-journey-travellers">

              <h4>Traveller Visa Status</h4>

              {journey.travellers.map((traveller) => (
                <div
                  key={traveller.traveller}
                  className="aw-journey-traveller"
                >
                  <div>
                    <strong>{traveller.traveller_name}</strong>

                    <p>
                      {traveller.visa_application ||
                        "Application not created"}
                    </p>
                  </div>

                  <span className={
                    traveller.issued
                      ? "aw-visa-issued"
                      : "aw-visa-pending"
                  }>
                    {traveller.issued
                      ? "Visa Issued"
                      : traveller.visa_status === "Approved"
                        ? "Approved – Awaiting Issuance"
                        : traveller.visa_status}
                  </span>
                </div>
              ))}

            </div>
          )}
        </>
      )}

    </article>
  );
}

export default function ClientJourneyTimeline() {
  const [journeys, setJourneys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const refreshRef = useRef(null);

  useEffect(() => {
    let active = true;
    let busy = false;
    let controller = null;

    async function loadJourneys(manual = false) {
      if (!active || busy) return;

      if (!manual && document.visibilityState === "hidden") {
        return;
      }

      busy = true;
      controller = new AbortController();

      if (manual) setRefreshing(true);

      try {
        const response = await api.get(
          "/method/al_wafd.api.client_journey.my_journeys",
          {
            signal: controller.signal,
            timeout: 20000
          }
        );

        if (active) {
          const result = response.data.message;

          setJourneys(Array.isArray(result) ? result : []);
          setLastUpdated(new Date());
          setError("");
        }

      } catch {
        if (active) {
          setError("Unable to refresh your travel journey. Retrying automatically.");
        }

      } finally {
        busy = false;

        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    refreshRef.current = () => loadJourneys(true);

    loadJourneys(true);

    const timer = window.setInterval(
      () => loadJourneys(),
      30000
    );

    function onVisible() {
      if (document.visibilityState === "visible") {
        loadJourneys();
      }
    }

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      active = false;

      window.clearInterval(timer);

      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);

      controller?.abort();
      refreshRef.current = null;
    };
  }, []);

  function refresh() {
    refreshRef.current?.();
  }

  return (
    <section className="aw-journey-section">

      <div className="aw-journey-section-header">
        <div>
          <h2>My Travel Journey</h2>
          <p>Track every step, from enquiry to travel readiness.</p>

          <div className="aw-journey-live">
            <span className={`aw-journey-live-dot ${
              error ? "offline" : ""
            }`} />

            <span>
              {error ? "Connection interrupted" : "Auto-refresh enabled"}

              {lastUpdated && (
                <> · Updated {lastUpdated.toLocaleTimeString()}</>
              )}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="aw-journey-refresh"
          onClick={refresh}
          disabled={loading || refreshing}
        >
          <RefreshCw
            size={16}
            className={refreshing ? "aw-journey-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {error && journeys.length > 0 && (
        <div className="aw-journey-stale" role="status">
          {error} Showing last available journey information.
        </div>
      )}

      {loading ? (
        <div className="aw-journey-empty">
          Loading your travel journey...
        </div>
      ) : error && journeys.length === 0 ? (
        <div className="aw-journey-empty aw-journey-error">
          {error}
        </div>
      ) : journeys.length === 0 ? (
        <div className="aw-journey-empty">
          No travel journeys available yet.
        </div>
      ) : (
        <div className="aw-journey-grid">
          {journeys.map((journey) => (
            <JourneyCard
              key={journey.booking || journey.enquiry}
              journey={journey}
            />
          ))}
        </div>
      )}

    </section>
  );
}
