import { useEffect, useState } from "react";

import {
  addFamilyMember,
  updateFamilyMember,
  getFamilyCountries,
} from "../services/clientPortal";

import "./FamilyMemberForm.css";

const relationships = [
  "Self",
  "Spouse",
  "Father",
  "Mother",
  "Son",
  "Daughter",
  "Brother",
  "Sister",
  "Other",
];

export default function FamilyMemberForm({
  member,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState({
    traveller_name: member?.traveller_name || "",
    family_relationship: member?.family_relationship || "",
    date_of_birth: member?.date_of_birth || "",
    gender: member?.gender || "",
    nationality: member?.nationality || "",
  });

  const [countries, setCountries] = useState([]);
  const [countriesLoading, setCountriesLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getFamilyCountries()
      .then((result) => setCountries(result || []))
      .catch(() => setError("Unable to load countries."))
      .finally(() => setCountriesLoading(false));
  }, []);

  function updateField(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setError("");

    try {
      const payload = {
        ...form,
        traveller_name: form.traveller_name.trim(),
        date_of_birth: form.date_of_birth || null,
        gender: form.gender || null,
        nationality: form.nationality || null,
      };

      if (member?.name) {
        await updateFamilyMember({
          ...payload,
          traveller_profile: member.name,
        });
      } else {
        await addFamilyMember(payload);
      }

      await onSaved();
      onClose();

    } catch (err) {
      setError(
        err?.response?.data?.exception ||
        err?.response?.data?.message ||
        "Unable to save family member."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="family-modal-overlay">
      <section
        className="family-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="family-form-title"
      >
        <div className="family-modal-header">
          <div>
            <h2 id="family-form-title">
              {member ? "Edit Family Member" : "Add Family Member"}
            </h2>

            <p>Manage your family traveller information.</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {error && (
          <div className="family-form-error">{error}</div>
        )}

        <form onSubmit={handleSubmit}>
          <label>
            Full Name *
            <input
              name="traveller_name"
              value={form.traveller_name}
              onChange={updateField}
              maxLength={140}
              required
            />
          </label>

          <label>
            Family Relationship *
            <select
              name="family_relationship"
              value={form.family_relationship}
              onChange={updateField}
              required
            >
              <option value="">Select relationship</option>

              {relationships.map((relationship) => (
                <option key={relationship} value={relationship}>
                  {relationship}
                </option>
              ))}
            </select>
          </label>

          <label>
            Date of Birth
            <input
              type="date"
              name="date_of_birth"
              value={form.date_of_birth}
              onChange={updateField}
            />
          </label>

          <label>
            Gender
            <select
              name="gender"
              value={form.gender}
              onChange={updateField}
            >
              <option value="">Select gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </label>

          <label>
            Nationality
            <select
              name="nationality"
              value={form.nationality}
              onChange={updateField}
              disabled={countriesLoading}
            >
              <option value="">
                {countriesLoading
                  ? "Loading countries..."
                  : "Select country"}
              </option>

              {form.nationality &&
                !countries.includes(form.nationality) && (
                  <option value={form.nationality}>
                    {form.nationality}
                  </option>
                )}

              {countries.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
            </select>
          </label>

          <div className="family-modal-actions">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="family-primary-button"
              disabled={saving || countriesLoading}
            >
              {saving ? "Saving..." : "Save Family Member"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
