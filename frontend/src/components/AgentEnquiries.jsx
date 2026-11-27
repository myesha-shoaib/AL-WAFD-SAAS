import { useEffect, useState } from "react";
import {
  Plus,
  Save,
  Send,
  FileText,
  Pencil,
  X,
  RefreshCw,
  UsersRound,
} from "lucide-react";

import api from "../services/api";
import "./AgentEnquiries.css";
import AgentAI from "./AgentAI";

const endpoint = "/method/al_wafd.api.agent_enquiry.";

const initialForm = {
  customer: "",
  travel_type: "",
  destination_country: "",
  departure_date: "",
  return_date: "",
  number_of_travellers: 1,
  estimated_budget: "",
  hotel_requirements: "",
  special_requirements: "",
};

export default function AgentEnquiries() {
  const [form, setForm] = useState(initialForm);
  const [customers, setCustomers] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [options, setOptions] = useState({
    travellers: [],
    countries: [],
    travel_types: [],
  });

  const [selected, setSelected] = useState([]);
  const [draftName, setDraftName] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const allCustomers = [];
      let start = 0;

      while (true) {
        const { data } = await api.get(
          "/method/al_wafd.api.agent_customers.my_customers",
          {
            params: { start, page_length: 100 },
          }
        );

        const result = data.message || {};
        const rows = result.customers || [];

        allCustomers.push(...rows);

        start += 100;

        if (start >= result.total || rows.length === 0) {
          break;
        }
      }

      const { data } = await api.get(
        endpoint + "my_drafts"
      );

      setCustomers(allCustomers);
      setDrafts(data.message || []);
    } catch {
      setError("Unable to load enquiry information.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    let active = true;

    setOptions({
      travellers: [],
      countries: [],
      travel_types: [],
    });

    setOptionsError(false);

    if (!form.customer) {
      setOptionsLoading(false);
      return;
    }

    setOptionsLoading(true);

    api.get(endpoint + "get_form_options", {
      params: { customer: form.customer },
    })
      .then(({ data }) => {
        if (active) setOptions(data.message);
      })
      .catch(() => {
        if (active) {
          setOptionsError(true);
          setError("Unable to load customer travel options.");
        }
      })
      .finally(() => {
        if (active) setOptionsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [form.customer]);

  function newEnquiry() {
    setForm({ ...initialForm });
    setSelected([]);
    setDraftName(null);
    setError("");
    setMessage("");
    setShowForm(true);
  }

  function updateField(event) {
    const { name, value } = event.target;

    if (name === "customer") {
      setSelected([]);
      setForm({
        ...initialForm,
        customer: value,
      });
      return;
    }

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function toggleTraveller(name) {
    setSelected((previous) =>
      previous.includes(name)
        ? previous.filter((item) => item !== name)
        : [...previous, name]
    );
  }

  async function editDraft(name) {
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const { data } = await api.get(
        endpoint + "get_draft",
        {
          params: { draft_name: name },
        }
      );

      const draft = data.message;

      if (draft.status !== "Draft") {
        setError("Submitted drafts cannot be edited.");
        return;
      }

      const values = {};

      Object.keys(initialForm).forEach((key) => {
        values[key] = draft[key] ?? initialForm[key];
      });

      setForm(values);

      setSelected([
        draft.traveller_profile,
        ...(draft.additional_travellers || []),
      ].filter(Boolean));

      setDraftName(draft.name);
      setShowForm(true);
    } catch {
      setError("Unable to open this draft.");
    } finally {
      setBusy(false);
    }
  }

  async function persistDraft() {
    const { data } = await api.post(
      endpoint + "save_draft",
      {
        ...form,
        draft_name: draftName,
        traveller_profile: selected[0] || null,
        additional_travellers: selected.slice(1),
        number_of_travellers:
          selected.length || Number(form.number_of_travellers),
      }
    );

    setDraftName(data.message.name);

    return data.message.name;
  }

  async function saveDraft(event) {
    event.preventDefault();

    if (busy || optionsLoading || optionsError) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await persistDraft();
      await loadData();
      setMessage("Draft saved successfully.");
    } catch {
      setError("Unable to save draft. Check the entered information.");
    } finally {
      setBusy(false);
    }
  }

  async function submitDraft() {
    if (busy || optionsLoading || optionsError) return;

    if (!form.customer || !form.travel_type ||
        !form.destination_country) {
      setError("Select customer, travel type and destination.");
      return;
    }

    if (!window.confirm(
      "Submit this enquiry to Al Wafd staff? It cannot be edited after submission."
    )) {
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const name = await persistDraft();

      const { data } = await api.post(
        endpoint + "submit_draft",
        { draft_name: name }
      );

      setShowForm(false);
      setDraftName(null);

      await loadData();

      setMessage(
        "Enquiry submitted successfully: " +
        data.message.travel_enquiry
      );
    } catch {
      setError(
        "Submission could not be completed. Refresh drafts before retrying."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="agent-enquiries">

      <div className="ae-header">
        <div>
          <h2>Travel Enquiries</h2>
          <p>Prepare and submit customer travel requests</p>
        </div>

        <div className="ae-actions">
          <button
            type="button"
            className="ae-secondary"
            disabled={busy || loading}
            onClick={loadData}
            aria-label="Refresh enquiries"
          >
            <RefreshCw size={17} />
          </button>

          <button
            type="button"
            className="ae-primary"
            disabled={busy || loading || showForm}
            onClick={newEnquiry}
          >
            <Plus size={17} />
            New Enquiry
          </button>
        </div>
      </div>

      {error && (
        <div className="ae-error" role="alert">{error}</div>
      )}

      {message && (
        <div className="ae-success" role="status">{message}</div>
      )}

      {showForm && (
        <form className="ae-form" onSubmit={saveDraft}>

          <div className="ae-header">
            <div>
              <h3>{draftName ? "Edit Draft" : "New Travel Enquiry"}</h3>
              <p>{draftName || "Prepare customer travel requirements"}</p>
            </div>

            <button
              type="button"
              className="ae-secondary"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Close form? Unsaved changes will be lost.")) {
                  setShowForm(false);
                }
              }}
              aria-label="Close form"
            >
              <X size={18} />
            </button>
          </div>

          <fieldset disabled={busy} className="ae-fieldset">

            <div className="ae-grid">

              <label>
                Assigned Customer *
                <select
                  name="customer"
                  value={form.customer}
                  onChange={updateField}
                  disabled={Boolean(draftName)}
                  required
                >
                  <option value="">Select Customer</option>

                  {customers.map((customer) => (
                    <option
                      key={customer.customer}
                      value={customer.customer}
                    >
                      {customer.customer_name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Travel Type
                <select
                  name="travel_type"
                  value={form.travel_type}
                  onChange={updateField}
                >
                  <option value="">Select Travel Type</option>

                  {options.travel_types.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>

              <label>
                Destination Country
                <select
                  name="destination_country"
                  value={form.destination_country}
                  onChange={updateField}
                >
                  <option value="">Select Country</option>

                  {options.countries.map((country) => (
                    <option key={country.name}>
                      {country.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Estimated Budget
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  name="estimated_budget"
                  value={form.estimated_budget}
                  onChange={updateField}
                />
              </label>

              <label>
                Departure Date
                <input
                  type="date"
                  name="departure_date"
                  value={form.departure_date}
                  onChange={updateField}
                />
              </label>

              <label>
                Return Date
                <input
                  type="date"
                  name="return_date"
                  min={form.departure_date || undefined}
                  value={form.return_date}
                  onChange={updateField}
                />
              </label>

              <label>
                Number of Travellers
                <input
                  type="number"
                  min="1"
                  max="100"
                  name="number_of_travellers"
                  value={selected.length || form.number_of_travellers}
                  onChange={updateField}
                  disabled={selected.length > 0}
                />
              </label>

            </div>

            <AgentAI
              key={`${form.customer}:${draftName || "new"}`}
              customer={form.customer}
              disabled={busy || optionsLoading || optionsError}
              onApply={(suggestions) => {
                const allowed = [
                  "travel_type",
                  "destination_country",
                  "departure_date",
                  "return_date",
                  "number_of_travellers",
                  "hotel_requirements",
                  "special_requirements",
                ];

                const patch = {};

                allowed.forEach((field) => {
                  if (suggestions[field] !== undefined) {
                    patch[field] = suggestions[field];
                  }
                });

                if (selected.length) {
                  delete patch.number_of_travellers;
                }

                setForm((previous) => ({
                  ...previous,
                  ...patch,
                }));
              }}
            />

            <div className="ae-travellers">
              <h4><UsersRound size={18} /> Select Travellers</h4>

              {optionsLoading && <p>Loading travellers...</p>}

              {!optionsLoading && form.customer &&
                options.travellers.length === 0 && (
                  <p>No traveller profiles available.</p>
              )}

              {options.travellers.map((traveller) => (
                <label
                  className="ae-traveller"
                  key={traveller.name}
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(traveller.name)}
                    onChange={() => toggleTraveller(traveller.name)}
                  />

                  <span>
                    {traveller.traveller_name}
                    {traveller.family_relationship
                      ? ` (${traveller.family_relationship})`
                      : ""}
                  </span>

                  {selected[0] === traveller.name && (
                    <small>Primary Traveller</small>
                  )}
                </label>
              ))}
            </div>

            <label className="ae-textarea">
              Hotel Requirements
              <textarea
                name="hotel_requirements"
                value={form.hotel_requirements}
                onChange={updateField}
                maxLength={2000}
                rows={4}
                placeholder="Hotel category, room preferences and requirements..."
              />
            </label>

            <label className="ae-textarea">
              Special Requirements
              <textarea
                name="special_requirements"
                value={form.special_requirements}
                onChange={updateField}
                maxLength={2000}
                rows={4}
                placeholder="Transport, accessibility and other travel requirements..."
              />
            </label>

          </fieldset>

          <div className="ae-form-footer">
            <p>
              All quotations and booking confirmations
              remain under Al Wafd staff control.
            </p>

            <div className="ae-actions">
              <button
                type="submit"
                className="ae-secondary"
                disabled={busy || optionsLoading || optionsError || !form.customer}
              >
                <Save size={17} />
                Save Draft
              </button>

              <button
                type="button"
                className="ae-primary"
                disabled={busy || optionsLoading || optionsError || !form.customer}
                onClick={submitDraft}
              >
                <Send size={17} />
                Submit to Staff
              </button>
            </div>
          </div>

        </form>
      )}

      {loading ? (
        <p>Loading enquiries...</p>
      ) : drafts.length === 0 ? (
        <div className="ae-empty">
          <FileText size={42} />
          <h3>No enquiry drafts yet</h3>
          <p>Create a travel enquiry for an assigned customer.</p>
        </div>
      ) : (
        <div className="ae-table-wrap">
          <table className="ae-table">
            <thead>
              <tr>
                <th>Draft ID</th>
                <th>Customer</th>
                <th>Destination</th>
                <th>Travel Type</th>
                <th>Status</th>
                <th>Travel Enquiry</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {drafts.map((draft) => (
                <tr key={draft.name}>
                  <td>{draft.name}</td>
                  <td>
                    {customers.find(
                      (item) => item.customer === draft.customer
                    )?.customer_name || draft.customer}
                  </td>
                  <td>{draft.destination_country || "—"}</td>
                  <td>{draft.travel_type || "—"}</td>
                  <td>
                    <span className={
                      "ae-badge " +
                      (draft.status === "Submitted" ? "submitted" : "draft")
                    }>
                      {draft.status}
                    </span>
                  </td>
                  <td>{draft.travel_enquiry || "—"}</td>
                  <td>
                    {draft.status === "Draft" ? (
                      <button
                        type="button"
                        className="ae-secondary"
                        disabled={busy || showForm}
                        onClick={() => editDraft(draft.name)}
                      >
                        <Pencil size={14} />
                        Edit
                      </button>
                    ) : (
                      <small>Submitted to Staff</small>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

    </section>
  );
}
