import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  getMyFamily,
  createClientEnquiry,
  getMyEnquiries,
  getMyEnquiryDetails,
  getClientQuotation,
  markClientQuotationViewed,
  respondToClientQuotation,
} from "../services/clientPortal";
import "./ClientEnquiries.css";

const initialForm = {
  travel_type: "Umrah",
  destination_country: "Saudi Arabia",
  departure_date: "",
  return_date: "",
  number_of_travellers: 1,
  estimated_budget: "",
  special_requirements: "",
};

const travelTypes = [
  "Umrah",
  "Hajj",
  "Holiday",
  "Business",
  "Family Visit",
  "Other",
];

function getError(error) {
  return (
    error?.response?.data?.exception ||
    error?.response?.data?.message ||
    error.message ||
    "Something went wrong."
  );
}

export default function ClientEnquiries() {
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get("action") !== "new") return;

    const form = document.getElementById(
      "client-new-enquiry"
    );

    if (!form) return;

    form.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    form.focus({ preventScroll: true });

    const next = new URLSearchParams(searchParams);
    next.delete("action");

    setSearchParams(next, { replace: true });

  }, [searchParams, setSearchParams]);

  const [enquiries, setEnquiries] = useState([]);
  const [familyMembers, setFamilyMembers] = useState([]);
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [familyError, setFamilyError] = useState("");
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState(null);
  const [quotation, setQuotation] = useState(null);
  const [quotationLoading, setQuotationLoading] = useState(false);
  const [quotationSubmitting, setQuotationSubmitting] = useState(false);
  const [changeRemarks, setChangeRemarks] = useState("");
  const [quotationError, setQuotationError] = useState("");


  async function loadEnquiries() {
    setLoading(true);
    setError("");

    try {
      const result = await getMyEnquiries();
      setEnquiries(result.enquiries || []);
    } catch (err) {
      setError(getError(err));
    } finally {
      setLoading(false);
    }
  }

  async function loadFamilyMembers() {
    try {
      const result = await getMyFamily();
      setFamilyMembers(result.travellers || []);
    } catch (err) {
      setFamilyError("Unable to load family members.");
    }
  }

  function toggleFamilyMember(name) {
    setSelectedMembers((previous) =>
      previous.includes(name)
        ? previous.filter((member) => member !== name)
        : [...previous, name]
    );
  }

  useEffect(() => {
    loadEnquiries();
    loadFamilyMembers();
  }, []);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  async function submitEnquiry(event) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError("");
    setMessage("");

    try {
      const payload = {
        ...form,
        traveller_profile: selectedMembers[0] || null,
        additional_travellers: selectedMembers.slice(1),
        number_of_travellers: selectedMembers.length
          || form.number_of_travellers,
        departure_date: form.departure_date || null,
        return_date: form.return_date || null,
        estimated_budget: form.estimated_budget || null,
      };

      const result = await createClientEnquiry(payload);

      setMessage(`Enquiry ${result.name} submitted successfully.`);
      setForm(initialForm);
      setSelectedMembers([]);
      await loadEnquiries();
    } catch (err) {
      setError(getError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function viewDetails(name) {
    setError("");
    setQuotationError("");
    setQuotation(null);
    setChangeRemarks("");
    setSelected(null);

    try {
      const details = await getMyEnquiryDetails(name);
      setSelected(details);

      if (details.quotation) {
        setQuotationLoading(true);

        try {
          const result = await getClientQuotation(name);
          setQuotation(result);

          // Record successful quotation opening.
          markClientQuotationViewed(
            name,
            result.quotation
          ).catch(() => {
            console.warn(
              "Quotation viewed tracking could not be recorded."
            );
          });
        } catch (err) {
          setQuotationError(getError(err));
        } finally {
          setQuotationLoading(false);
        }
      }
    } catch (err) {
      setError(getError(err));
    }
  }

  async function handleQuotationResponse(response) {
    if (!selected || !quotation?.quotation || quotationSubmitting) return;

    if (response === "Accepted" &&
        !window.confirm("Submit your acceptance for staff confirmation?")) {
      return;
    }

    setQuotationSubmitting(true);
    setQuotationError("");
    setMessage("");

    try {
      const result = await respondToClientQuotation(
        selected.name,
        response,
        response === "Changes Requested" ? changeRemarks : "",
        quotation.quotation
      );

      setMessage(result.message);
      setSelected(null);
      setQuotation(null);
      await loadEnquiries();
    } catch (err) {
      setQuotationError(getError(err));
    } finally {
      setQuotationSubmitting(false);
    }
  }

  return (
    <main className="client-enquiries-page">
      <div className="client-enquiries-container">
        <header className="client-enquiries-header">
          <div>
            <p className="client-enquiries-eyebrow">AL WAFD CLIENT PORTAL</p>
            <h1>My Travel Enquiries</h1>
            <p>Plan your journey and track your travel requests.</p>
          </div>
          <Link to="/client" className="client-enquiries-back">
            Back to Dashboard
          </Link>
        </header>

        {error && <div className="client-enquiries-error">{error}</div>}
        {message && <div className="client-enquiries-success">{message}</div>}

        <section
          className="client-enquiries-card"
          id="client-new-enquiry"
          tabIndex={-1}
        >
          <h2>New Travel Enquiry</h2>

          <form onSubmit={submitEnquiry} className="client-enquiries-form">

            <div className="client-enquiries-wide family-selection">
              <h3>Select Travellers</h3>

              <p>
                Choose the family members travelling on this journey.
              </p>

              {familyError && <p>{familyError}</p>}

              {familyMembers.length === 0 && (
                <p>
                  No family members available.
                  You can still submit a count-based enquiry.
                </p>
              )}

              <div className="family-selection-grid">
                {familyMembers.map((member) => (
                  <label
                    key={member.name}
                    className={`family-selection-card ${
                      selectedMembers.includes(member.name)
                        ? "family-selected"
                        : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedMembers.includes(member.name)}
                      onChange={() => toggleFamilyMember(member.name)}
                    />

                    <div>
                      <strong>{member.traveller_name}</strong>
                      <small>
                        {member.family_relationship || "Traveller"}
                      </small>

                      {selectedMembers[0] === member.name && (
                        <small>Primary Traveller</small>
                      )}
                    </div>
                  </label>
                ))}
              </div>

              <p>
                Selected travellers: {selectedMembers.length}
              </p>
            </div>
            <label>
              Travel Type
              <select
                name="travel_type"
                value={form.travel_type}
                onChange={updateField}
                required
              >
                {travelTypes.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </label>

            <label>
              Destination Country
              <input
                name="destination_country"
                value={form.destination_country}
                onChange={updateField}
                placeholder="e.g. Saudi Arabia"
                required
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
                value={form.return_date}
                onChange={updateField}
                min={form.departure_date || undefined}
              />
            </label>

            <label>
              Number of Travellers
              <input
                type="number"
                name="number_of_travellers"
                min="1"
                max="100"
                value={selectedMembers.length || form.number_of_travellers}
                disabled={selectedMembers.length > 0}
                onChange={updateField}
                required
              />
            </label>

            <label>
              Estimated Budget
              <input
                type="number"
                name="estimated_budget"
                min="0"
                step="0.01"
                value={form.estimated_budget}
                onChange={updateField}
                placeholder="Optional"
              />
            </label>

            <label className="client-enquiries-wide">
              Special Requirements
              <textarea
                name="special_requirements"
                value={form.special_requirements}
                onChange={updateField}
                rows="4"
                maxLength="2000"
                placeholder="Tell us about your travel requirements..."
              />
            </label>

            <button type="submit" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit Enquiry"}
            </button>
          </form>
        </section>

        <section className="client-enquiries-card">
          <h2>My Enquiries</h2>

          {loading ? (
            <p>Loading enquiries...</p>
          ) : enquiries.length === 0 ? (
            <p>No enquiries found. Submit your first travel enquiry above.</p>
          ) : (
            <div className="client-enquiries-list">
              {enquiries.map((enquiry) => (
                <article className="client-enquiries-item" key={enquiry.name}>
                  <div>
                    <strong>{enquiry.name}</strong>
                    <p>
                      {enquiry.travel_type} · {enquiry.destination_country}
                    </p>
                    <small>{enquiry.enquiry_date}</small>
                  </div>

                  <div className="client-enquiries-actions">
                    <span className="client-enquiries-status">
                      {enquiry.enquiry_status}
                    </span>
                    <button
                      type="button"
                      onClick={() => viewDetails(enquiry.name)}
                    >
                      View Details
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {selected && (
          <div className="client-enquiries-modal-backdrop" onClick={() => setSelected(null)}>
            <section
              className="client-enquiries-modal"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                className="client-enquiries-close"
                onClick={() => setSelected(null)}
              >
                Close
              </button>
              <h2>Enquiry {selected.name}</h2>
              <p><strong>Status:</strong> {selected.enquiry_status}</p>
              <p><strong>Travel Type:</strong> {selected.travel_type}</p>
              <p><strong>Destination:</strong> {selected.destination_country}</p>
              <p><strong>Departure:</strong> {selected.departure_date || "Not specified"}</p>
              <p><strong>Return:</strong> {selected.return_date || "Not specified"}</p>
              <p><strong>Travellers:</strong> {selected.number_of_travellers}</p>
              <p><strong>Budget:</strong> {selected.estimated_budget ?? "Not specified"}</p>
              <p><strong>Requirements:</strong> {selected.special_requirements || "None"}</p>
              <p><strong>Quotation:</strong> {selected.quotation || "Pending"}</p>

              {quotationLoading && <p>Loading quotation...</p>}

              {quotationError && (
                <div className="client-enquiries-error">
                  {quotationError}
                </div>
              )}

              {quotation && (
                <div className="client-quotation-details">
                  <h3>Quotation Details</h3>

                  <p><strong>Quotation:</strong> {quotation.quotation}</p>
                  <p><strong>Status:</strong> {quotation.status}</p>
                  <p><strong>Valid Till:</strong> {quotation.valid_till || "Not specified"}</p>

                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", marginTop: 12 }}>
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th>Qty</th>
                          <th>Rate</th>
                          <th>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(quotation.items || []).map((item, index) => (
                          <tr key={index}>
                            <td>{item.item_name}</td>
                            <td>{item.qty}</td>
                            <td>{item.rate}</td>
                            <td>{item.amount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <h3>
                    Total: {quotation.currency} {quotation.grand_total}
                  </h3>

                  {quotation.client_response === "Pending" &&
                    selected.enquiry_status === "Quotation Sent" && (
                      <div style={{ marginTop: 20 }}>
                        <button
                          type="button"
                          disabled={quotationSubmitting}
                          onClick={() => handleQuotationResponse("Accepted")}
                        >
                          {quotationSubmitting ? "Submitting..." : "Submit Acceptance"}
                        </button>

                        <textarea
                          placeholder="Describe the changes you need..."
                          value={changeRemarks}
                          onChange={(event) => setChangeRemarks(event.target.value)}
                          maxLength={2000}
                          rows={3}
                          style={{ width: "100%", marginTop: 12 }}
                        />

                        <button
                          type="button"
                          disabled={quotationSubmitting || !changeRemarks.trim()}
                          onClick={() => handleQuotationResponse("Changes Requested")}
                        >
                          Request Changes
                        </button>
                      </div>
                    )}

                  {selected.enquiry_status === "Pending Staff Confirmation" && (
                    <div role="status" style={{
                      padding: 16,
                      marginTop: 16,
                      borderRadius: 8,
                      background: "#fff7e6",
                      color: "#92400e"
                    }}>
                      <strong>Awaiting Staff Confirmation</strong>
                      <p>
                        Your acceptance has been received.
                        Our travel team will review and confirm it.
                        Your booking is not yet confirmed.
                      </p>
                    </div>
                  )}

                  {quotation.client_response !== "Pending" && (
                    <>
                      <p>
                        <strong>Your Response:</strong> {quotation.client_response}
                      </p>
                      {quotation.client_remarks && (
                        <p>
                          <strong>Remarks:</strong> {quotation.client_remarks}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

            </section>
          </div>
        )}
      </div>
    </main>
  );
}
