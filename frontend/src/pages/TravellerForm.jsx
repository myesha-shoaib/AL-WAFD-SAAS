import { useState } from "react";
import { X, UserPlus, Save } from "lucide-react";
import { createTraveller, updateTraveller } from "../services/travellers";
import SearchableLink from "../components/forms/SearchableLink";

const initialValues = {
  traveller_name: "",
  customer: "",
  date_of_birth: "",
  gender: "",
  nationality: "",
  passport_number: "",
  passport_issue_date: "",
  passport_expiry_date: "",
  passport_issuing_country: "",
  mobile_number: "",
  email_address: "",
  whatsapp_number: "",
  emergency_contact_name: "",
  emergency_contact_number: "",
  emergency_contact_relationship: "",
};

export default function TravellerForm({ onClose, onCreated, traveller = null, onUpdated }) {
  const isEdit = Boolean(traveller?.name);

  const [values, setValues] = useState(() => {
    if (!traveller) return { ...initialValues };

    const result = { ...initialValues };

    for (const field of Object.keys(initialValues)) {
      result[field] = traveller[field] ?? "";
    }

    return result;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function update(field, value) {
    setValues((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    if (!values.traveller_name.trim()) {
      setError("Traveller Name is required.");
      return;
    }

    if (!values.customer.trim()) {
      setError("Please select a valid Customer from the search results.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const result = isEdit
        ? await updateTraveller(traveller.name, values)
        : await createTraveller(values);

      if (isEdit) {
        onUpdated?.(result);
      } else {
        onCreated?.(result);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to create traveller."
      );
    } finally {
      setSaving(false);
    }
  }

  const fields = [
    ["traveller_name", "Traveller Name", "text"],
    ["date_of_birth", "Date of Birth", "date"],
    ["passport_number", "Passport Number", "text"],
    ["passport_issue_date", "Passport Issue Date", "date"],
    ["passport_expiry_date", "Passport Expiry Date", "date"],
    ["mobile_number", "Mobile Number", "tel"],
    ["email_address", "Email Address", "email"],
    ["whatsapp_number", "WhatsApp Number", "tel"],
    ["emergency_contact_name", "Emergency Contact Name", "text"],
    ["emergency_contact_number", "Emergency Contact Number", "tel"],
  ];

  return (
    <div className="traveller-modal-overlay" onClick={onClose}>
      <div
        className="traveller-modal traveller-form-modal"
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Edit Traveller" : "Add Traveller"}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="traveller-modal-header">
          <div>
            <UserPlus size={24} />
            <h2>{isEdit ? "Edit Traveller" : "Add New Traveller"}</h2>
          </div>

          <button type="button" onClick={onClose} disabled={saving}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="travellers-error" role="alert" ref={(el) => el?.scrollIntoView({ block: "start", behavior: "smooth" })}>
              {error}
            </div>
          )}

          <div className="traveller-form-grid">
            {fields.slice(0, 1).map(([field, label, type]) => (
              <label key={field} className="traveller-form-field">
                <span>{label} *</span>
                <input
                  type={type}
                  required
                  value={values[field]}
                  onChange={(event) => update(field, event.target.value)}
                />
              </label>
            ))}

            <SearchableLink
              label="Customer"
              doctype="Customer"
              required
              value={values.customer}
              onChange={(value) => update("customer", value)}
            />

            {fields.slice(1, 2).map(([field, label, type]) => (
              <label key={field} className="traveller-form-field">
                <span>{label}</span>
                <input
                  type={type}
                  value={values[field]}
                  onChange={(event) => update(field, event.target.value)}
                />
              </label>
            ))}

            <label className="traveller-form-field">
              <span>Gender</span>
              <select
                value={values.gender}
                onChange={(event) => update("gender", event.target.value)}
              >
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </label>

            <SearchableLink
              label="Nationality"
              doctype="Country"
              value={values.nationality}
              onChange={(value) => update("nationality", value)}
            />

            <SearchableLink
              label="Passport Issuing Country"
              doctype="Country"
              value={values.passport_issuing_country}
              onChange={(value) =>
                update("passport_issuing_country", value)
              }
            />

            {fields.slice(2).map(([field, label, type]) => (
              <label key={field} className="traveller-form-field">
                <span>{label}</span>
                <input
                  type={type}
                  value={values[field]}
                  onChange={(event) => update(field, event.target.value)}
                />
              </label>
            ))}

            <label className="traveller-form-field">
              <span>Emergency Relationship</span>
              <select
                value={values.emergency_contact_relationship}
                onChange={(event) =>
                  update("emergency_contact_relationship", event.target.value)
                }
              >
                <option value="">Select Relationship</option>
                {[
                  "Father", "Mother", "Brother", "Sister",
                  "Spouse", "Son", "Daughter", "Friend", "Other"
                ].map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="traveller-form-actions">
            <button type="button" onClick={onClose} disabled={saving}>
              Cancel
            </button>

            <button type="submit" disabled={saving}>
              <Save size={17} />
              {saving ? "Saving..." : isEdit ? "Update Traveller" : "Save Traveller"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
