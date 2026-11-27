import { useEffect, useState } from "react";
import { X, Upload } from "lucide-react";
import {
  searchDocumentTravellers,
  uploadDocumentFile,
  createDocument,
} from "../services/documents";
import SearchableLink from "../components/forms/SearchableLink";

const types = [
  "Passport", "Visa", "CNIC", "National ID",
  "Birth Certificate", "Travel Insurance",
  "Flight Ticket", "Hotel Voucher", "Other",
];

export default function DocumentForm({ onClose, onCreated }) {
  const [values, setValues] = useState({
    traveller_profile: "",
    customer: "",
    document_type: "Passport",
    document_number: "",
    issue_date: "",
    expiry_date: "",
    issuing_country: "",
    verification_status: "Pending",
    remarks: "",
  });

  const [travellers, setTravellers] = useState([]);
  const [search, setSearch] = useState("");
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    searchDocumentTravellers(search)
      .then((records) => {
        if (active) setTravellers(records);
      })
      .catch(() => {
        if (active) setTravellers([]);
      });

    return () => { active = false; };
  }, [search]);

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function selectTraveller(traveller) {
    setValues((current) => ({
      ...current,
      traveller_profile: traveller.name,
      customer: traveller.customer,
    }));
    setSearch(traveller.traveller_name);
    setTravellers([]);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;

    if (!values.traveller_profile || !values.customer) {
      setError("Please select a valid Traveller.");
      return;
    }

    if (!file) {
      setError("Please select a document file.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const fileUrl = await uploadDocumentFile(file);
      const document = await createDocument({
        ...values,
        document_file: fileUrl,
      });
      onCreated?.(document);
    } catch (err) {
      setError(
        err.response?.data?._server_messages ||
        err.response?.data?.message ||
        err.message ||
        "Unable to upload document."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="traveller-modal-overlay" onClick={onClose}>
      <div
        className="traveller-modal traveller-form-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Upload Traveller Document"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="traveller-modal-header">
          <div>
            <Upload size={22} />
            <h2>Upload Traveller Document</h2>
          </div>
          <button type="button" onClick={onClose} disabled={saving}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {error && <div className="travellers-error" role="alert">{error}</div>}

          <div className="traveller-form-grid">
            <label className="traveller-form-field">
              <span>Search Traveller *</span>
              <input
                value={search}
                placeholder="Search by traveller name or ID"
                onChange={(event) => {
                  setSearch(event.target.value);
                  update("traveller_profile", "");
                  update("customer", "");
                }}
              />
              {!values.traveller_profile && travellers.length > 0 && (
                <select
                  size={Math.min(travellers.length, 5)}
                  value=""
                  onChange={(event) => {
                    const selected = travellers.find(
                      (item) => item.name === event.target.value
                    );
                    if (selected) selectTraveller(selected);
                  }}
                >
                  <option value="" disabled>Select Traveller</option>
                  {travellers.map((traveller) => (
                    <option key={traveller.name} value={traveller.name}>
                      {traveller.traveller_name} ({traveller.name})
                    </option>
                  ))}
                </select>
              )}
            </label>

            <label className="traveller-form-field">
              <span>Customer *</span>
              <input value={values.customer} readOnly />
            </label>

            <label className="traveller-form-field">
              <span>Document Type *</span>
              <select
                value={values.document_type}
                onChange={(event) => update("document_type", event.target.value)}
              >
                {types.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </label>

            <label className="traveller-form-field">
              <span>Document Number</span>
              <input
                value={values.document_number}
                onChange={(event) => update("document_number", event.target.value)}
              />
            </label>

            {[
              ["issue_date", "Issue Date"],
              ["expiry_date", "Expiry Date"],
            ].map(([field, label]) => (
              <label className="traveller-form-field" key={field}>
                <span>{label}</span>
                <input
                  type="date"
                  value={values[field]}
                  onChange={(event) => update(field, event.target.value)}
                />
              </label>
            ))}

            <SearchableLink
              label="Issuing Country"
              doctype="Country"
              value={values.issuing_country}
              onChange={(value) => update("issuing_country", value)}
            />

            <label className="traveller-form-field">
              <span>Document File *</span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                required
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </label>

            <label className="traveller-form-field">
              <span>Verification Status</span>
              <select
                value={values.verification_status}
                onChange={(event) => update("verification_status", event.target.value)}
              >
                {["Pending", "Under Review", "Verified", "Rejected", "Expired"].map(
                  (status) => <option key={status}>{status}</option>
                )}
              </select>
            </label>

            <label className="traveller-form-field">
              <span>Remarks</span>
              <textarea
                value={values.remarks}
                onChange={(event) => update("remarks", event.target.value)}
              />
            </label>
          </div>

          <div className="traveller-form-actions">
            <button type="button" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" disabled={saving}>
              <Upload size={17} />
              {saving ? "Uploading..." : "Upload & Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
