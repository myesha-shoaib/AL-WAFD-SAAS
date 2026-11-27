import { useEffect, useState } from "react";
import api from "../services/api";
import "./BookingTravelServices.css";

const activityTypes = [
  "Flight", "Hotel Check-in", "Hotel Check-out",
  "Transport", "Ziyarat", "Activity", "Free Time", "Other"
];

const voucherTypes = ["Hotel", "Transport", "Flight", "Other"];

const itineraryFields = [
  "day_number", "service_date", "start_time", "end_time",
  "activity_type", "activity_title", "location",
  "service_provider", "description"
];

export default function BookingTravelServices({ bookingName }) {
  const [booking, setBooking] = useState(null);
  const [rows, setRows] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [file, setFile] = useState(null);
  const [voucher, setVoucher] = useState({
    voucher_type: "Hotel",
    voucher_number: "",
    provider: "",
    service_date: "",
    description: ""
  });

  const bookingUrl =
    `/resource/Travel Booking/${encodeURIComponent(bookingName)}`;

  async function load() {
    const [b, v] = await Promise.all([
      api.get(bookingUrl),
      api.get("/resource/Travel Voucher", {
        params: {
          filters: JSON.stringify([
            ["travel_booking", "=", bookingName]
          ]),
          fields: JSON.stringify([
            "name", "voucher_type", "voucher_number",
            "provider", "service_date", "status", "voucher_file"
          ]),
          limit_page_length: 100
        }
      })
    ]);

    setBooking(b.data.data);
    const normalizeTime = (value) => {
      if (!value) return "";
      const parts = String(value).split(":");
      if (parts.length < 2) return "";
      return `${parts[0].padStart(2, "0")}:${parts[1].padStart(2, "0")}`;
    };

    setRows(
      (b.data.data.custom_itinerary_items || []).map(row => ({
        ...row,
        start_time: normalizeTime(row.start_time),
        end_time: normalizeTime(row.end_time)
      }))
    );
    setVouchers(v.data.data || []);
  }

  useEffect(() => {
    setBooking(null);
    setError("");
    load().catch(e => setError(e.message));
  }, [bookingName]);

  async function run(action, message) {
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await action();
      await load();
      setNotice(message);
    } catch (e) {
      setError(
        e.response?.data?.exception ||
        e.response?.data?.message ||
        e.message
      );
    } finally {
      setBusy(false);
    }
  }

  const published =
    booking?.custom_itinerary_status === "Published";

  const cancelled = booking?.booking_status === "Cancelled";

  function addActivity() {
    setRows(previous => [...previous, {
      day_number: 1,
      service_date: booking.departure_date || "",
      activity_type: "Activity",
      activity_title: "",
      location: "",
      start_time: "",
      end_time: "",
      service_provider: "",
      description: ""
    }]);
  }

  function updateRow(index, field, value) {
    setRows(previous => previous.map((row, i) => {
      if (i !== index) return row;

      const updated = { ...row, [field]: value };

      if (field === "service_date" &&
          booking.departure_date && value) {
        updated.day_number = Math.round(
          (Date.parse(value) -
           Date.parse(booking.departure_date)) / 86400000
        ) + 1;
      }

      return updated;
    }));
  }

  function saveItinerary(status) {
    return run(async () => {
      const payload = {
        custom_itinerary_status: status
      };

      if (!published) {
        payload.custom_itinerary_items = rows.map(row =>
          Object.fromEntries(
            itineraryFields.map(field => [
              field, row[field] || null
            ])
          )
        );
      }

      await api.put(bookingUrl, payload);
    }, `Itinerary ${status === "Published" ? "published" : "saved as draft"}.`);
  }

  function createVoucher() {
    if (!voucher.voucher_type) {
      setError("Select voucher type.");
      return;
    }

    return run(async () => {
      await api.post("/resource/Travel Voucher", {
        ...voucher,
        travel_booking: bookingName,
        status: "Draft"
      });
    }, "Draft voucher created.");
  }

  function uploadVoucher(record, selectedFile) {
    if (!selectedFile) return;

    return run(async () => {
      const body = new FormData();
      body.append("file", selectedFile);
      body.append("is_private", "1");
      body.append("doctype", "Travel Voucher");
      body.append("docname", record.name);
      body.append("fieldname", "voucher_file");

      const response = await api.post("/method/upload_file", body);
      const url = response.data.message?.file_url;

      if (!url || !url.startsWith("/private/files/")) {
        throw new Error("Private voucher upload failed.");
      }

      await api.put(
        `/resource/Travel Voucher/${encodeURIComponent(record.name)}`,
        { voucher_file: url }
      );
    }, "Private voucher uploaded.");
  }

  function changeVoucherStatus(record, status) {
    if (!window.confirm(`${status} voucher ${record.name}?`)) return;

    return run(async () => {
      await api.put(
        `/resource/Travel Voucher/${encodeURIComponent(record.name)}`,
        { status }
      );
    }, `Voucher ${status.toLowerCase()}.`);
  }

  if (!booking) {
    return <section>{error || "Loading travel services..."}</section>;
  }

  return (
    <section className="booking-services">
      {error && <div className="operations-error">{error}</div>}
      {notice && <div className="operations-notice">{notice}</div>}

      <div className="booking-service-card">
        <div className="booking-service-heading">
          <div>
            <h3>Manage Itinerary</h3>
            <p>Prepare and publish the travel schedule.</p>
          </div>
          <strong>{published ? "Published" : "Draft"}</strong>
        </div>

        {rows.map((row, index) => (
          <div className="itinerary-editor-row" key={index}>
            <h4>Day {row.day_number} — Activity {index + 1}</h4>

            <div className="booking-service-grid">
              {[
                ["service_date", "Service Date", "date"],
                ["activity_title", "Activity Title", "text"],
                ["location", "Location", "text"],
                ["service_provider", "Service Provider", "text"],
                ["start_time", "Start Time", "time"],
                ["end_time", "End Time", "time"],
                ["description", "Description", "text"]
              ].map(([field, label, type]) => (
                <label key={field}>
                  {label}
                  <input
                    type={type}
                    disabled={published || busy || cancelled}
                    value={row[field] || ""}
                    onChange={e =>
                      updateRow(index, field, e.target.value)
                    }
                  />
                </label>
              ))}

              <label>
                Activity Type
                <select
                  disabled={published || busy || cancelled}
                  value={row.activity_type}
                  onChange={e =>
                    updateRow(index, "activity_type", e.target.value)
                  }
                >
                  {activityTypes.map(type =>
                    <option key={type}>{type}</option>
                  )}
                </select>
              </label>
            </div>

            {!published && !cancelled && (
              <button type="button" disabled={busy}
                onClick={() => setRows(previous =>
                  previous.filter((_, i) => i !== index)
                )}>
                Remove Activity
              </button>
            )}
          </div>
        ))}

        <div className="booking-service-actions">
          {!published && !cancelled && <>
            <button type="button" disabled={busy}
              onClick={addActivity}>+ Add Activity</button>
            <button type="button" disabled={busy}
              onClick={() => saveItinerary("Draft")}>Save Draft</button>
            <button type="button" disabled={busy || !rows.length}
              onClick={() => saveItinerary("Published")}>
              Publish Itinerary
            </button>
          </>}

          {published && (
            <button type="button" disabled={busy}
              onClick={() => saveItinerary("Draft")}>
              Unpublish / Edit
            </button>
          )}
        </div>
      </div>

      <div className="booking-service-card">
        <h3>Manage Travel Vouchers</h3>
        <p>Create, upload and issue booking vouchers.</p>

        {!cancelled && <>
          <div className="booking-service-grid">
            <label>
              Voucher Type
              <select value={voucher.voucher_type}
                onChange={e => setVoucher({
                  ...voucher, voucher_type: e.target.value
                })}>
                {voucherTypes.map(type =>
                  <option key={type}>{type}</option>
                )}
              </select>
            </label>

            {[
              ["voucher_number", "Voucher Number", "text"],
              ["provider", "Provider", "text"],
              ["service_date", "Service Date", "date"],
              ["description", "Description", "text"]
            ].map(([field, label, type]) => (
              <label key={field}>
                {label}
                <input type={type}
                  value={voucher[field]}
                  onChange={e => setVoucher({
                    ...voucher, [field]: e.target.value
                  })}
                />
              </label>
            ))}
          </div>

          <div className="booking-service-actions">
            <button type="button" disabled={busy}
              onClick={createVoucher}>+ Create Draft Voucher</button>
          </div>
        </>}

        {vouchers.map(record => (
          <div className="voucher-editor-row" key={record.name}>
            <div>
              <h4>{record.voucher_type} — {record.name}</h4>
              <p>{record.provider || "No provider"} · {record.status}</p>
              {record.voucher_file && (
                <a href={record.voucher_file}
                  target="_blank" rel="noreferrer">
                  View Private Voucher
                </a>
              )}
            </div>

            <div className="booking-service-actions">
              {record.status === "Draft" && !cancelled && <>
                <input type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  disabled={busy}
                  onChange={e =>
                    uploadVoucher(record, e.target.files?.[0])
                  }
                />
                <button type="button"
                  disabled={busy || !record.voucher_file}
                  onClick={() => changeVoucherStatus(record, "Issued")}>
                  Issue Voucher
                </button>
              </>}

              {record.status !== "Cancelled" && (
                <button type="button" disabled={busy}
                  onClick={() =>
                    changeVoucherStatus(record, "Cancelled")
                  }>
                  Cancel Voucher
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
