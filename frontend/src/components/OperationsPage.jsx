import BookingTravelServices from "./BookingTravelServices";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { listRecords, getRecord, saveRecord } from "../services/operations";
import SearchableLink from "./forms/SearchableLink";
import api from "../services/api";
import "./Operations.css";

const fieldTypes = {
  Date: "date",
  Int: "number",
  Float: "number",
  Currency: "number",
  Data: "text",
};

function readableError(err) {
  try {
    const messages = JSON.parse(err.response?.data?._server_messages || "[]");
    const result = messages.map(item => {
      const parsed = typeof item === "string" ? JSON.parse(item) : item;
      return parsed.message;
    }).filter(Boolean).join(" ");
    if (result) return result;
  } catch {}
  return err.response?.data?.message || err.message || "Unable to save record.";
}

function today() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export default function OperationsPage({ config }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initializedBooking = useRef(false);

  const [records, setRecords] = useState([]);
  const [meta, setMeta] = useState([]);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [values, setValues] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // AL WAFD STAFF PARTICIPANTS
  const participantForm = ["Travel Booking", "Travel Enquiry"].includes(config.doctype);
  const [travellers, setTravellers] = useState([]);
  const [travellerLoading, setTravellerLoading] = useState(false);
  const [travellerError, setTravellerError] = useState("");

  useEffect(() => {
    let active = true;
    setTravellers([]);
    setTravellerError("");
    setTravellerLoading(false);

    if (!participantForm || !editing || !values.customer) return;

    setTravellerLoading(true);

    api.get("/method/al_wafd.api.family.get_customer_travellers", {
      params: { customer: values.customer }
    }).then(response => {
      if (active) setTravellers(response.data.message?.travellers || []);
    }).catch(() => {
      if (active) setTravellerError("Unable to load customer travellers.");
    }).finally(() => {
      if (active) setTravellerLoading(false);
    });

    return () => { active = false; };
  }, [participantForm, editing, values.customer]);

  const fields = meta.filter((field) =>
    config.fields.includes(field.fieldname)
  );

  async function refresh(query = search) {
    setLoading(true);
    setError("");
    try {
      const data = await listRecords(
        config.doctype,
        config.columns,
        query
      );
      setRecords(data);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const response = await fetch(
          `/api/method/frappe.desk.form.load.getdoctype?doctype=${encodeURIComponent(config.doctype)}`,
          { credentials: "include" }
        );
        if (!response.ok) throw new Error("Unable to load form metadata.");

        const payload = await response.json();
        const docMeta = payload.docs?.find(
          (doc) => doc.doctype === "DocType" && doc.name === config.doctype
        );

        if (!docMeta) throw new Error("DocType metadata unavailable.");
        if (active) setMeta(docMeta.fields || []);
      } catch (err) {
        if (active) setError(err.message);
      }
    }

    initialize();
    refresh("");

    return () => {
      active = false;
    };
  }, [config.doctype]);

  function newRecord() {
    const defaults = {};
    for (const field of fields) {
      if (field.fieldtype === "Date" && field.reqd) {
        defaults[field.fieldname] = today();
      }
      if (field.fieldname === "number_of_travellers") {
        defaults[field.fieldname] = 1;
      }
      if (field.default && defaults[field.fieldname] === undefined) {
        defaults[field.fieldname] =
          field.default === "Today" ? today() : field.default;
      }
    }
    setValues(defaults);
    setEditing("new");
    setError("");
  }

  async function createBookingFromEnquiry(enquiryName) {
    setError("");
    setNotice("");

    try {
      const enquiry = await getRecord("Travel Enquiry", enquiryName);

      if (enquiry.enquiry_status !== "Quotation Accepted") {
        throw new Error("Only accepted enquiries can create bookings.");
      }

      if (!enquiry.quotation) {
        throw new Error("This enquiry has no linked quotation.");
      }

      const quotation = await getRecord("Quotation", enquiry.quotation);

      if (quotation.docstatus !== 1) {
        throw new Error("Quotation must be submitted.");
      }

      if (
        quotation.quotation_to !== "Customer" ||
        quotation.party_name !== enquiry.customer ||
        quotation.custom_travel_enquiry !== enquiry.name
      ) {
        throw new Error("Quotation does not match this enquiry.");
      }

      if (["Lost", "Cancelled", "Expired"].includes(quotation.status)) {
        throw new Error("This quotation cannot be used for booking.");
      }

      const defaults = {
        booking_date: today(),
        customer: enquiry.customer,
        traveller_profile: enquiry.traveller_profile || "",
        additional_travellers: (enquiry.additional_travellers || []).map(
          row => ({ traveller_profile: row.traveller_profile })
        ),
        travel_enquiry: enquiry.name,
        quotation: enquiry.quotation,
        destination_country: enquiry.destination_country,
        departure_date: enquiry.departure_date || "",
        return_date: enquiry.return_date || "",
        number_of_travellers: enquiry.number_of_travellers || 1,
        booking_status: "Pending",
        currency: quotation.currency,
        package_amount: quotation.grand_total,
      };

      setValues(defaults);
      setEditing("new");
      setNotice("Booking details loaded. Review and save.");
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  useEffect(() => {
    if (config.doctype !== "Travel Booking") return;
    if (!meta.length || initializedBooking.current) return;

    const enquiryName = searchParams.get("enquiry");
    if (!enquiryName) return;

    initializedBooking.current = true;
    createBookingFromEnquiry(enquiryName);
  }, [config.doctype, meta, searchParams]);

  async function openRecord(name) {
    setError("");
    try {
      const data = await getRecord(config.doctype, name);
      const editable = {};
      for (const field of fields) {
        editable[field.fieldname] = data[field.fieldname] ?? "";
      }
      if (participantForm) {
        editable.additional_travellers = (data.additional_travellers || []).map(
          row => ({ traveller_profile: row.traveller_profile })
        );
      }
      setValues(editable);
      setEditing(name);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  async function confirmAcceptance(name) {
    if (confirming || saving) return;

    if (!window.confirm(
      `Confirm client acceptance for ${name}?`
    )) return;

    setConfirming(name);
    setError("");
    setNotice("");

    try {
      const response = await api.post(
        "/method/al_wafd.api.quotation_approval.confirm_acceptance",
        { enquiry_name: name }
      );

      if (!response.data?.message?.confirmed) {
        throw new Error("Confirmation was not completed.");
      }

      setEditing(null);
      setNotice(
        `Quotation acceptance confirmed successfully for ${name}.`
      );

      await refresh();

    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.exception ||
        err.message
      );
    } finally {
      setConfirming(null);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (config.doctype === "Travel Booking" && editing === "new") {
        if (!values.travel_enquiry || !values.quotation) {
          throw new Error("Select an accepted enquiry and quotation first.");
        }
      }

      const payload = {};
      for (const field of fields) {
        const value = values[field.fieldname];
        if (value !== undefined && value !== "") {
          payload[field.fieldname] = value;
        } else if (!field.reqd) {
          payload[field.fieldname] = null;
        }
      }

      if (participantForm) {
        const additional = values.additional_travellers || [];
        const names = [
          values.traveller_profile,
          ...additional.map(row => row.traveller_profile)
        ].filter(Boolean);

        const count = Number(values.number_of_travellers);

        if (new Set(names).size !== names.length) {
          throw new Error("Duplicate travellers are not allowed.");
        }

        if (additional.length && !values.traveller_profile) {
          throw new Error("Select a primary traveller first.");
        }

        if (names.length > count || (additional.length && names.length !== count)) {
          throw new Error("Selected travellers must match the declared traveller count.");
        }

        if (
          config.doctype === "Travel Booking" &&
          ["Confirmed", "In Progress"].includes(values.booking_status) &&
          names.length !== count
        ) {
          throw new Error("Assign all travellers before confirming the booking.");
        }

        payload.traveller_profile = values.traveller_profile || null;
        payload.additional_travellers = additional;
      }

      await saveRecord(
        config.doctype,
        payload,
        editing === "new" ? null : editing
      );

      setEditing(null);
      setNotice("Record saved successfully.");
      await refresh();
    } catch (err) {
      setError(
        readableError(err)
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="operations-page">
      <header className="operations-header">
        <div>
          <p>TRAVEL OPERATIONS</p>
          <h1>{config.title}</h1>
        </div>
        <button type="button" onClick={newRecord} disabled={!meta.length}>
          + New {config.doctype}
        </button>
      </header>

      {error && <div className="operations-error" role="alert">{error}</div>}
      {notice && <div className="operations-notice">{notice}</div>}

      {!editing ? (
        <>
          <div className="operations-toolbar">
            <input
              value={search}
              placeholder="Search by record ID..."
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") refresh();
              }}
            />
            <button type="button" onClick={() => refresh()}>
              Search
            </button>
            <button type="button" onClick={() => {
              setSearch("");
              refresh("");
            }}>
              Reset
            </button>
          </div>

          <div className="operations-table-wrap">
            <table>
              <thead>
                <tr>
                  {config.columns.map((column) => (
                    <th key={column}>{column.replaceAll("_", " ")}</th>
                  ))}
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.name}>
                    {config.columns.map((column) => (
                      <td key={column}>{record[column] ?? "—"}</td>
                    ))}
                    <td>
                      <button type="button" onClick={() => openRecord(record.name)}>
                        View / Edit
                      </button>
                      {config.doctype === "Travel Enquiry" &&
                        ["New", "Under Review"].includes(record.enquiry_status) && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/quotations?enquiry=${encodeURIComponent(record.name)}`
                              )
                            }
                          >
                            Create Quotation
                          </button>
                        )}
                      {config.doctype === "Travel Enquiry" &&
                        record.enquiry_status === "Pending Staff Confirmation" && (
                          <button
                            type="button"
                            disabled={Boolean(confirming) || saving}
                            onClick={() => confirmAcceptance(record.name)}
                          >
                            {confirming === record.name
                              ? "Confirming..."
                              : "Confirm Acceptance"}
                          </button>
                        )}
                      {config.doctype === "Travel Enquiry" &&
                        record.enquiry_status === "Quotation Accepted" && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/bookings?enquiry=${encodeURIComponent(record.name)}`
                              )
                            }
                          >
                            Create Booking
                          </button>
                        )}
                    </td>
                  </tr>
                ))}
                {!records.length && (
                  <tr>
                    <td colSpan={config.columns.length + 1}>
                      {loading ? "Loading..." : "No records found."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <form className="operations-form" onSubmit={submit}>
          <div className="operations-form-header">
            <h2>{editing === "new" ? "Create Record" : editing}</h2>
            <button type="button" onClick={() => setEditing(null)}>
              Back
            </button>
          </div>

          <div className="operations-form-grid">
            {fields.map((field) => {
              if (participantForm && field.fieldname === "traveller_profile") return null;

              const type = fieldTypes[field.fieldtype] || "text";
              const options = field.fieldtype === "Select"
                ? (field.options || "").split("\n").filter(Boolean)
                : [];

              return (
                <div key={field.fieldname} className="operations-field">
                  <span>
                    {field.label || field.fieldname}
                    {field.reqd ? " *" : ""}
                  </span>

                  {field.fieldtype === "Select" ? (
                    <select
                      required={Boolean(field.reqd)}
                      value={values[field.fieldname] ?? ""}
                      onChange={(event) => setValues({
                        ...values,
                        [field.fieldname]: event.target.value
                      })}
                    >
                      <option value="">Select...</option>
                      {options.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  ) : field.fieldtype === "Small Text" ? (
                    <textarea
                      value={values[field.fieldname] ?? ""}
                      onChange={(event) => setValues({
                        ...values,
                        [field.fieldname]: event.target.value
                      })}
                    />
                  ) : field.fieldtype === "Link" ? (
                    <SearchableLink
                      label={field.label || field.fieldname}
                      doctype={field.options}
                      value={values[field.fieldname] ?? ""}
                      required={Boolean(field.reqd)}
                      onChange={(value) => setValues((previous) => ({
                        ...previous,
                        [field.fieldname]: value,
                        ...(participantForm && field.fieldname === "customer" &&
                          value !== previous.customer
                          ? { traveller_profile: "", additional_travellers: [] }
                          : {})
                      }))}
                    />
                  ) : (
                    <input
                      type={type}
                      required={Boolean(field.reqd)}
                      step={type === "number" ? "any" : undefined}
                      min={field.fieldtype === "Int" ? 0 : undefined}
                      value={values[field.fieldname] ?? ""}
                      placeholder={field.fieldtype === "Link"
                        ? `Enter ${field.options} ID`
                        : ""}
                      onChange={(event) => setValues({
                        ...values,
                        [field.fieldname]: event.target.value
                      })}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {participantForm && (
            <section style={{
              marginTop: 24, padding: 24,
              border: "1px solid #dbe3ed", borderRadius: 12
            }}>
              <h3>Traveller Assignment</h3>
              <p>
                Assigned: {
                  Number(Boolean(values.traveller_profile)) +
                  (values.additional_travellers || []).length
                } / {values.number_of_travellers || 1}
              </p>

              {!values.customer && <p>Select a customer first.</p>}
              {travellerLoading && <p>Loading travellers...</p>}
              {travellerError && <p role="alert">{travellerError}</p>}

              {values.customer && !travellerLoading && !travellerError &&
                !travellers.length && (
                  <p>No traveller profiles found. Create profiles in Travellers first.</p>
              )}

              <div className="operations-field">
                <span>Primary Traveller</span>
                <select
                  value={values.traveller_profile || ""}
                  disabled={travellerLoading || !values.customer || Boolean(travellerError)}
                  onChange={event => {
                    const name = event.target.value;
                    setValues(previous => ({
                      ...previous,
                      traveller_profile: name,
                      additional_travellers: name
                        ? (previous.additional_travellers || []).filter(
                            row => row.traveller_profile !== name
                          )
                        : []
                    }));
                  }}
                >
                  <option value="">Select primary traveller...</option>
                  {values.traveller_profile &&
                    !travellers.some(t => t.name === values.traveller_profile) && (
                      <option value={values.traveller_profile}>
                        {values.traveller_profile}
                      </option>
                  )}
                  {travellers.map(t => (
                    <option key={t.name} value={t.name}>
                      {t.traveller_name || t.name} ({t.name})
                    </option>
                  ))}
                </select>
              </div>

              <h4 style={{ marginTop: 20 }}>Additional Travellers</h4>

              {(values.additional_travellers || []).map(row => (
                <div key={row.traveller_profile} style={{
                  display: "flex", justifyContent: "space-between",
                  alignItems: "center", padding: 12, gap: 12,
                  borderBottom: "1px solid #e5e7eb"
                }}>
                  <span>{
                    travellers.find(t => t.name === row.traveller_profile)
                      ?.traveller_name || row.traveller_profile
                  }</span>
                  <button type="button" onClick={() => setValues(previous => ({
                    ...previous,
                    additional_travellers: (previous.additional_travellers || [])
                      .filter(t => t.traveller_profile !== row.traveller_profile)
                  }))}>Remove</button>
                </div>
              ))}

              <div className="operations-field" style={{ marginTop: 12 }}>
                <select
                  value=""
                  disabled={
                    travellerLoading || Boolean(travellerError) ||
                    !values.traveller_profile ||
                    1 + (values.additional_travellers || []).length >=
                      Number(values.number_of_travellers || 1)
                  }
                  onChange={event => {
                    const name = event.target.value;
                    if (!name) return;
                    setValues(previous => ({
                      ...previous,
                      additional_travellers: [
                        ...(previous.additional_travellers || []),
                        { traveller_profile: name }
                      ]
                    }));
                  }}
                >
                  <option value="">+ Add additional traveller</option>
                  {travellers.filter(t =>
                    t.name !== values.traveller_profile &&
                    !(values.additional_travellers || []).some(
                      row => row.traveller_profile === t.name
                    )
                  ).map(t => (
                    <option key={t.name} value={t.name}>
                      {t.traveller_name || t.name} ({t.name})
                    </option>
                  ))}
                </select>
              </div>
            </section>
          )}

          {config.doctype === "Travel Booking" &&
            editing !== "new" && (
              <BookingTravelServices
                key={editing}
                bookingName={editing}
              />
          )}

          <div className="operations-form-actions">

            {config.doctype === "Travel Enquiry" &&
              editing !== "new" &&
              values.enquiry_status === "Pending Staff Confirmation" && (
                <button
                  type="button"
                  disabled={Boolean(confirming) || saving}
                  onClick={() => confirmAcceptance(editing)}
                >
                  {confirming === editing
                    ? "Confirming..."
                    : "Confirm Acceptance"}
                </button>
              )}

            <button type="submit" disabled={saving || Boolean(confirming)}>
              {saving ? "Saving..." : "Save Record"}
            </button>
            <button type="button" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
