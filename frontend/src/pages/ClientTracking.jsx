import { useEffect, useState } from "react";
import api from "../services/api";
import ClientJourneyTimeline from "../components/ClientJourneyTimeline";

export default function ClientTracking() {
  const [data, setData] = useState({ bookings: [], visas: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let busy = false;
    let controller = null;

    async function loadTracking(initial = false) {
      if (!active || busy) return;

      if (!initial && document.visibilityState === "hidden") {
        return;
      }

      busy = true;
      controller = new AbortController();

      try {
        const response = await api.get(
          "/method/al_wafd.api.client_tracking.my_tracking",
          {
            signal: controller.signal,
            timeout: 20000
          }
        );

        if (active) {
          setData(
            response.data.message || { bookings: [], visas: [] }
          );
          setError("");
        }

      } catch {
        if (active) {
          setError(
            "Unable to refresh booking and visa details. Retrying automatically."
          );
        }

      } finally {
        busy = false;

        if (active) setLoading(false);
      }
    }

    loadTracking(true);

    const timer = window.setInterval(
      () => loadTracking(),
      30000
    );

    function onVisible() {
      if (document.visibilityState === "visible") {
        loadTracking();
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
    };
  }, []);

  if (loading) return <div className="responsive-client-page" style={{ padding: 24 }}>Loading tracking...</div>;


  return (
    <div className="responsive-client-page" style={{ padding: 24 }}>
      <h1>My Bookings & Visa Tracking</h1>

      {error && (
        <div className="aw-journey-stale" role="status">
          {error}
        </div>
      )}

      <ClientJourneyTimeline />

      <h2>Travel Bookings</h2>

      {data.bookings.length === 0 ? (
        <p>No bookings available.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Booking</th>
                <th>Destination</th>
                <th>Departure</th>
                <th>Return</th>
                <th>Status</th>
                <th>Payment</th>
                <th>Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {data.bookings.map((row) => (
                <tr key={row.name}>
                  <td>{row.name}</td>
                  <td>{row.destination_country}</td>
                  <td>{row.departure_date}</td>
                  <td>{row.return_date}</td>
                  <td>{row.booking_status}</td>
                  <td>{row.payment_status}</td>
                  <td>{row.currency} {row.outstanding_amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 style={{ marginTop: 32 }}>Visa Applications</h2>

      {data.visas.length === 0 ? (
        <p>No visa applications available.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Application</th>
                <th>Booking</th>
                <th>Country</th>
                <th>Visa Type</th>
                <th>Status</th>
                <th>Expected Decision</th>
              </tr>
            </thead>
            <tbody>
              {data.visas.map((row) => (
                <tr key={row.name}>
                  <td>{row.name}</td>
                  <td>{row.travel_booking}</td>
                  <td>{row.visa_country}</td>
                  <td>{row.visa_type}</td>
                  <td>{row.visa_status}</td>
                  <td>{row.expected_decision_date || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
