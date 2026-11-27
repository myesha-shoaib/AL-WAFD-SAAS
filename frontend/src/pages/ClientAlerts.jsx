import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../services/api";
import ClientAlertAction from "../components/ClientAlertAction";

const buttonStyle = {
  padding: "10px 18px",
  borderRadius: 6,
  border: "1px solid #ddd",
  cursor: "pointer",
};

const inputStyle = {
  padding: 10,
  border: "1px solid #ddd",
  borderRadius: 6,
  width: "100%",
  boxSizing: "border-box",
};

export default function ClientAlerts() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [guidance, setGuidance] = useState(null);
  const [renewal, setRenewal] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    document_number: "",
    issue_date: "",
    expiry_date: "",
    file: null,
  });

  useEffect(() => {
    let active = true;

    api.get("/method/al_wafd.api.client_alerts.my_alerts")
      .then((response) => {
        if (active) setAlerts(response.data.message || []);
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.message || err.message);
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
    if (loading || error) return;

    const requestedAlert = searchParams.get("alert");

    if (!requestedAlert) return;

    const ownedAlert = alerts.find(
      (item) => item.name === requestedAlert
    );

    if (!ownedAlert) return;

    document.getElementById(`alert-${ownedAlert.name}`)
      ?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
  }, [alerts, loading, error, searchParams]);

  function openRenewal(alert) {
    setRenewal(alert);
    setGuidance(null);
    setUploadError("");
    setSuccess("");

    setForm({
      document_number: "",
      issue_date: "",
      expiry_date: "",
      file: null,
    });
  }

  async function submitRenewal(event) {
    event.preventDefault();

    if (uploading) return;

    setUploadError("");
    setSuccess("");

    if (!renewal?.traveller_profile) {
      setUploadError("Traveller information is unavailable.");
      return;
    }

    if (!form.file) {
      setUploadError("Please select your renewed passport.");
      return;
    }

    if (form.file.size > 5 * 1024 * 1024) {
      setUploadError("Maximum file size is 5 MB.");
      return;
    }

    if (form.expiry_date <= form.issue_date) {
      setUploadError("Expiry date must be after issue date.");
      return;
    }

    const data = new FormData();

    data.append("traveller_profile", renewal.traveller_profile);
    data.append("document_type", "Passport");
    data.append("document_number", form.document_number);
    data.append("issue_date", form.issue_date);
    data.append("expiry_date", form.expiry_date);
    data.append("file", form.file);

    setUploading(true);

    try {
      await api.post(
        "/method/al_wafd.api.client_documents.upload_document",
        data
      );

      setSuccess(
        "Your renewed passport has been uploaded successfully. " +
        "Our team will verify it before updating your passport record."
      );

      setRenewal(null);
    } catch (err) {
      setUploadError(
        err.response?.data?.message ||
        "Unable to upload your passport. Please try again."
      );
    } finally {
      setUploading(false);
    }
  }

  if (loading) {
    return <div className="responsive-client-page" style={{ padding: 24 }}>Loading alerts...</div>;
  }

  if (error) {
    return <div style={{ padding: 24, color: "red" }}>{error}</div>;
  }

  return (
    <div className="responsive-client-page" style={{ padding: 24 }}>
      <h1>My Travel Alerts</h1>

      {success && (
        <div style={{
          padding: 16,
          background: "#ecfdf5",
          color: "#166534",
          borderRadius: 8,
          marginBottom: 18,
        }}>
          {success}
        </div>
      )}

      {alerts.length === 0 ? (
        <p>No active alerts available.</p>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {alerts.map((alert) => (
            <div
              key={alert.name}
              id={`alert-${alert.name}`}
              className={`aw-client-alert-card ${(alert.priority || "").toLowerCase()}`}
              style={{
                border: "1px solid #ddd",
                borderRadius: 10,
                padding: 18,
                background: "#fff",
              }}
            >
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
              }}>
                <strong>{alert.alert_type}</strong>
                <span className={`aw-alert-priority ${(alert.priority || "").toLowerCase()}`}>
                  {alert.priority}
                </span>
              </div>

              <p>{alert.message}</p>

              <small>
                {alert.travel_booking
                  ? `Booking: ${alert.travel_booking} | `
                  : ""}
                Due: {alert.due_date || "-"}
              </small>

              {!["Passport Expiry", "Payment Due"].includes(alert.alert_type) && (
                <ClientAlertAction alert={alert} />
              )}

              {alert.alert_type === "Payment Due" &&
                alert.travel_booking && (
                  <div style={{ marginTop: 16 }}>
                    <button
                      type="button"
                      style={{
                        ...buttonStyle,
                        background: "#17324d",
                        color: "#fff",
                        border: "none",
                        fontWeight: 600,
                      }}
                      onClick={() => navigate(
                        "/client/payments?booking=" +
                        encodeURIComponent(alert.travel_booking)
                      )}
                    >
                      View Payments
                    </button>
                  </div>
                )}

              {alert.alert_type === "Passport Expiry" &&
                alert.traveller_profile && (
                  <div style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 10,
                    marginTop: 16,
                  }}>
                    <button
                      style={buttonStyle}
                      onClick={() => {
                        setGuidance(alert.name);
                        setRenewal(null);
                      }}
                    >
                      Renew Now
                    </button>

                    <button
                      style={{
                        ...buttonStyle,
                        background: "#166534",
                        color: "#fff",
                      }}
                      onClick={() => openRenewal(alert)}
                    >
                      I've Renewed
                    </button>
                  </div>
                )}

              {guidance === alert.name && (
                <div style={{
                  background: "#f8fafc",
                  padding: 16,
                  marginTop: 16,
                  borderRadius: 8,
                }}>
                  <h3>Passport Renewal Guidance</h3>

                  <ol>
                    <li>Check your passport authority's renewal requirements.</li>
                    <li>Prepare the required supporting documents.</li>
                    <li>Submit your passport renewal application.</li>
                    <li>Receive your renewed passport.</li>
                    <li>Upload your renewed passport for verification.</li>
                  </ol>

                  <button
                    style={buttonStyle}
                    onClick={() => setGuidance(null)}
                  >
                    Close
                  </button>
                </div>
              )}

              {renewal?.name === alert.name && (
                <form
                  onSubmit={submitRenewal}
                  style={{
                    display: "grid",
                    gap: 14,
                    marginTop: 18,
                    padding: 18,
                    background: "#f8fafc",
                    borderRadius: 8,
                  }}
                >
                  <h3>Upload Renewed Passport</h3>

                  <label>
                    New Passport Number
                    <input
                      style={inputStyle}
                      required
                      value={form.document_number}
                      onChange={(e) => setForm({
                        ...form,
                        document_number: e.target.value,
                      })}
                    />
                  </label>

                  <label>
                    Issue Date
                    <input
                      style={inputStyle}
                      type="date"
                      required
                      value={form.issue_date}
                      onChange={(e) => setForm({
                        ...form,
                        issue_date: e.target.value,
                      })}
                    />
                  </label>

                  <label>
                    Expiry Date
                    <input
                      style={inputStyle}
                      type="date"
                      required
                      value={form.expiry_date}
                      onChange={(e) => setForm({
                        ...form,
                        expiry_date: e.target.value,
                      })}
                    />
                  </label>

                  <label>
                    Passport Copy (PDF, JPG, PNG — Max 5 MB)
                    <input
                      style={inputStyle}
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      required
                      onChange={(e) => setForm({
                        ...form,
                        file: e.target.files[0],
                      })}
                    />
                  </label>

                  {uploadError && (
                    <p style={{ color: "red" }}>{uploadError}</p>
                  )}

                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      type="submit"
                      disabled={uploading}
                      style={{
                        ...buttonStyle,
                        background: "#166534",
                        color: "#fff",
                      }}
                    >
                      {uploading
                        ? "Uploading..."
                        : "Submit for Verification"}
                    </button>

                    <button
                      type="button"
                      disabled={uploading}
                      style={buttonStyle}
                      onClick={() => setRenewal(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
