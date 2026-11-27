import { BrandName, BrandLogo } from "../context/BrandingContext";
import { useEffect, useState } from "react";
import {
  Users,
  FileText,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Plane,
  LogOut,
} from "lucide-react";

import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  getMyFamily,
  uploadClientDocument,
  downloadClientDocument,
} from "../services/clientPortal";

import "./ClientDashboard.css";
import FamilyMemberForm from "../components/FamilyMemberForm";
import AskAlWafd from "../components/AskAlWafd";
import ClientHomeSummary from "../components/ClientHomeSummary";
import ClientDocumentChecklist from "../components/ClientDocumentChecklist";
import api from "../services/api";

export default function ClientDashboard() {
  const { fullName, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [data, setData] = useState(null);
  const [homeRevision, setHomeRevision] = useState(0);
  const [familyFormOpen, setFamilyFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [selectedTraveller, setSelectedTraveller] = useState("");
  const [documentType, setDocumentType] = useState("Passport");
  const [documentNumber, setDocumentNumber] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [fileRevision, setFileRevision] = useState(0);
  const [checklist, setChecklist] = useState({});
  const [checklistLoading, setChecklistLoading] = useState(true);
  const [checklistError, setChecklistError] = useState(false);
  const [documentFile, setDocumentFile] = useState(null);
  const [uploadMessage, setUploadMessage] = useState("");

  async function loadFamily() {
    setLoading(true);
    setError("");

    try {
      const result = await getMyFamily();
      setData(result);
    } catch {
      setError("Unable to load your family information.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFamily();
  }, []);

  useEffect(() => {
    let active = true;

    setChecklistLoading(true);
    setChecklistError(false);

    api.get("/method/al_wafd.api.client_documents.my_document_checklist")
      .then((response) => {
        if (active) {
          setChecklist(response.data.message || {});
        }
      })
      .catch(() => {
        if (active) setChecklistError(true);
      })
      .finally(() => {
        if (active) setChecklistLoading(false);
      });

    return () => { active = false; };
  }, [homeRevision, data]);

  function openDocumentUpload(traveller, type = "Passport") {
    if (uploading) return;

    setSelectedTraveller(traveller);
    setDocumentType(type);
    setDocumentNumber("");
    setIssueDate("");
    setExpiryDate("");
    setDocumentFile(null);
    setFileRevision((value) => value + 1);
    setUploadMessage("");

    document.getElementById("client-document-upload")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
  }

  useEffect(() => {
    if (!data || loading || uploading) return;

    if (searchParams.get("action") !== "upload") return;

    const requestedTraveller = searchParams.get("traveller");

    const ownedTraveller = (data.travellers || []).find(
      (item) => item.name === requestedTraveller
    );

    setSelectedTraveller(ownedTraveller?.name || "");
    setDocumentNumber("");
    setIssueDate("");
    setExpiryDate("");
    setDocumentFile(null);
    setFileRevision((value) => value + 1);

    setUploadMessage(
      "Select the required document type and upload your document."
    );

    document.getElementById("client-document-upload")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("action");
    nextParams.delete("traveller");

    setSearchParams(nextParams, { replace: true });
  }, [data, loading, uploading, searchParams, setSearchParams]);

  async function handleUpload(event) {
    event.preventDefault();

    if (!selectedTraveller || !documentFile) {
      setUploadMessage("Please select a traveller and file.");
      return;
    }

    if (uploading) return;

    if (documentFile.size > 5 * 1024 * 1024) {
      setUploadMessage("Maximum file size is 5 MB.");
      return;
    }

    if (
      documentType === "Passport" &&
      (!documentNumber.trim() || !issueDate || !expiryDate)
    ) {
      setUploadMessage(
        "Passport number, issue date and expiry date are required."
      );
      return;
    }

    if (issueDate && expiryDate && expiryDate <= issueDate) {
      setUploadMessage("Expiry date must be after issue date.");
      return;
    }

    setUploading(true);
    setUploadMessage("");

    try {
      const formData = new FormData();

      formData.append("traveller_profile", selectedTraveller);
      formData.append("document_type", documentType);
      formData.append("document_number", documentNumber);
      if (issueDate) formData.append("issue_date", issueDate);
      if (expiryDate) formData.append("expiry_date", expiryDate);
      formData.append("file", documentFile);

      await uploadClientDocument(formData);

      setUploadMessage(
        "Document uploaded successfully. Awaiting staff verification."
      );
      setIssueDate("");
      setExpiryDate("");
      setFileRevision((value) => value + 1);
      setHomeRevision((value) => value + 1);
      setDocumentNumber("");
      setDocumentFile(null);

      await loadFamily();
    } catch {
      setUploadMessage("Document upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(documentName) {
    try {
      const blob = await downloadClientDocument(documentName);
      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = documentName;
      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch {
      setError("Unable to download document.");
    }
  }

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  const travellers = data?.travellers || [];

  const documentCount = travellers.reduce(
    (total, traveller) =>
      total + (traveller.documents?.length || 0),
    0
  );

  const pendingCount = travellers.reduce(
    (total, traveller) =>
      total +
      (traveller.documents || []).filter(
        (doc) => ["Pending", "Under Review"].includes(
          doc.verification_status
        )
      ).length,
    0
  );

  function passportStatus(days) {
    if (days === null || days === undefined) {
      return {
        label: "Passport information missing",
        className: "danger",
      };
    }

    if (days < 0) {
      return {
        label: "Passport expired",
        className: "danger",
      };
    }

    if (days <= 90) {
      return {
        label: "Passport expires within 3 months",
        className: "danger",
      };
    }

    if (days <= 180) {
      return {
        label: "Passport expires within 6 months",
        className: "warning",
      };
    }

    return {
      label: "Passport valid",
      className: "success",
    };
  }

  return (
    <div className="client-portal">
      <header className="client-header">
        <div className="client-brand">
          <BrandLogo fallback={<Plane size={26} />} />
          <span><BrandName uppercase /></span>
        </div>

        <button
          type="button"
          className="client-logout"
          onClick={handleLogout}
        >
          <LogOut size={17} />
          Logout
        </button>
      </header>

      <main className="client-main">
        <AskAlWafd />
        <div className="client-welcome">
          <div>
            <span className="client-eyebrow">
              CLIENT TRAVEL PORTAL
            </span>

            <h1>Welcome, {fullName || "Traveller"}</h1>

            <p>
              Manage your family travel information
              and documents in one place.
            </p>
          </div>

          <button
            type="button"
            className="client-refresh"
            onClick={() => navigate("/client/enquiries")}
          >
            <Plane size={17} />
            My Enquiries
          </button>

          <button
            type="button"
            className="client-refresh"
            onClick={() => {
              loadFamily();
              setHomeRevision((value) => value + 1);
            }}
            disabled={loading}
          >
            <RefreshCw size={17} />
            Refresh
          </button>
        </div>


        <ClientHomeSummary
          refreshKey={homeRevision}
          onUpload={() => {
            if (uploading) return;

            const params = new URLSearchParams(searchParams);
            params.set("action", "upload");
            params.delete("traveller");

            setSearchParams(params);
          }}
        />

        <section
          className="client-quick-navigation"
          aria-label="Client portal navigation"
        >
          <h2>My Travel Services</h2>

          <div className="client-navigation-grid">
            {[
              {
                title: "My Enquiries",
                description: "View and manage travel enquiries",
                path: "/client/enquiries",
              },
              {
                title: "Booking & Visa Tracking",
                description: "Track bookings and visa applications",
                path: "/client/tracking",
              },
              {
                title: "Travel Vouchers",
                description: "Access your issued travel vouchers",
                path: "/client/vouchers",
              },
              {
                title: "Payments & Receipts",
                description: "View invoices, payments and receipts",
                path: "/client/payments",
              },
              {
                title: "Smart Alerts",
                description: "Passport, visa and travel reminders",
                path: "/client/alerts",
              },
            ].map((item) => (
              <button
                key={item.path}
                type="button"
                className="client-navigation-card"
                onClick={() => navigate(item.path)}
              >
                <strong>{item.title}</strong>
                <span>{item.description}</span>
                <span className="client-navigation-arrow">
                  Open →
                </span>
              </button>
            ))}
          </div>
        </section>

        {error && (
          <div className="client-error" role="alert">
            <AlertTriangle size={19} />
            {error}
          </div>
        )}

        {loading && !data ? (
          <p>Loading your family information...</p>
        ) : data ? (
          <>
            <div className="client-stats">
              <div className="client-stat">
                <Users size={24} />
                <span>Family Members</span>
                <strong>{travellers.length}</strong>
              </div>

              <div className="client-stat">
                <FileText size={24} />
                <span>Documents</span>
                <strong>{documentCount}</strong>
              </div>

              <div className="client-stat">
                <ShieldCheck size={24} />
                <span>Documents Awaiting Verification</span>
                <strong>{pendingCount}</strong>
              </div>
            </div>

            <section className="client-section">
              <div className="client-section-heading">
                <h2>My Family</h2>

                <button
                  type="button"
                  className="family-primary-button"
                  onClick={() => {
                    setEditingMember(null);
                    setFamilyFormOpen(true);
                  }}
                >
                  + Add Family Member
                </button>

                {familyFormOpen && (
                  <FamilyMemberForm
                    member={editingMember}
                    onClose={() => setFamilyFormOpen(false)}
                    onSaved={loadFamily}
                  />
                )}
                <p>
                  Traveller profiles linked to your account
                </p>
              </div>

              <div className="client-family-grid">
                {travellers.map((traveller) => {
                  const passport = passportStatus(
                    traveller.passport_days_remaining
                  );

                  return (
                    <article
                      className="client-family-card"
                      key={traveller.name}
                    >
                      <div className="client-avatar">
                        <Users size={25} />
                      </div>

                      <h3>{traveller.traveller_name}</h3>

                      <span className="family-relationship-label">
                        {traveller.family_relationship || "Traveller"}
                      </span>

                      <button
                        type="button"
                        className="family-edit-button"
                        onClick={() => {
                          setEditingMember(traveller);
                          setFamilyFormOpen(true);
                        }}
                      >
                        Edit Member
                      </button>

                      <p className="client-traveller-id">
                        {traveller.name}
                      </p>

                      <span
                        className={`client-passport-status ${passport.className}`}
                      >
                        {passport.label}
                      </span>

                      <div className="aw-passport-details">
                        <strong>
                          Passport expiry:{" "}
                          {traveller.passport_expiry_date || "Not recorded"}
                        </strong>

                        {traveller.passport_days_remaining != null && (
                          <strong>
                            {traveller.passport_days_remaining < 0
                              ? `${Math.abs(traveller.passport_days_remaining)} days overdue`
                              : `${traveller.passport_days_remaining} days remaining`}
                          </strong>
                        )}

                        <p>
                          Saudi travel generally requires at least six
                          months of passport validity. Confirm the
                          applicable visa and entry requirements
                          with our travel team.
                        </p>

                        <button
                          type="button"
                          className="aw-wallet-upload"
                          disabled={uploading}
                          onClick={() =>
                            openDocumentUpload(
                              traveller.name,
                              "Passport"
                            )
                          }
                        >
                          {passport.className === "success"
                            ? "Upload Passport"
                            : "Upload New / Renewed Passport"}
                        </button>

                        {passport.className !== "success" && (
                          <p>
                            Check renewal requirements with your passport
                            authority. Once renewed, upload your new
                            passport for staff verification.
                          </p>
                        )}
                      </div>

                      <ClientDocumentChecklist
                        requirements={checklist[traveller.name] || []}
                        loading={checklistLoading}
                        error={checklistError}
                        onUpload={(type) =>
                          openDocumentUpload(traveller.name, type)
                        }
                      />

                      <div className="client-document-heading">
                        <FileText size={17} />
                        Documents ({traveller.documents?.length || 0})
                      </div>

                      {(traveller.documents || []).length ? (
                        <div className="client-document-list">
                          {traveller.documents.map((doc) => (
                            <div
                              className="client-document"
                              key={doc.name}
                            >
                              <span>{doc.document_type}</span>
                              <small>
                                {doc.verification_status}
                                {doc.expiry_date &&
                                  ` | Expiry: ${doc.expiry_date}`}
                              </small>
                              <button
                                type="button"
                                onClick={() => handleDownload(doc.name)}
                              >
                                Download
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="client-empty">
                          No documents uploaded yet.
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>

              <div className="client-upload-card" id="client-document-upload">
                <h2>Upload Travel Document</h2>

                <form onSubmit={handleUpload}>
                  <fieldset disabled={uploading}
                    style={{
                      display: "grid",
                      gap: 16,
                      border: 0,
                      padding: 0,
                      margin: 0,
                      minWidth: 0,
                    }}>
                  <label>
                    Family Member
                    <select
                      required
                      value={selectedTraveller}
                      onChange={(e) =>
                        setSelectedTraveller(e.target.value)
                      }
                    >
                      <option value="">Select Traveller</option>
                      {travellers.map((traveller) => (
                        <option
                          key={traveller.name}
                          value={traveller.name}
                        >
                          {traveller.traveller_name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Document Type
                    <select
                      value={documentType}
                      onChange={(e) =>
                        setDocumentType(e.target.value)
                      }
                    >
                      {[
                        "Passport",
                        "Visa",
                        "CNIC",
                        "National ID",
                        "Birth Certificate",
                        "Passport Photo",
                        "Marriage Certificate",
                        "Vaccination Certificate",
                        "Travel Insurance",
                        "Flight Ticket",
                        "Hotel Voucher",
                        "Other",
                      ].map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Document Number
                    <input
                      value={documentNumber}
                      onChange={(e) =>
                        setDocumentNumber(e.target.value)
                      }
                      placeholder="Document number"
                    />
                  </label>

                  <label>
                    Issue Date
                    <input
                      type="date"
                      required={documentType === "Passport"}
                      value={issueDate}
                      onChange={(e) => setIssueDate(e.target.value)}
                    />
                  </label>

                  <label>
                    Expiry Date
                    <input
                      type="date"
                      required={documentType === "Passport"}
                      value={expiryDate}
                      min={issueDate || undefined}
                      onChange={(e) => setExpiryDate(e.target.value)}
                    />
                  </label>

                  <label>
                    Document File (PDF, JPG, PNG — Max 5 MB)
                    <input
                      type="file"
                      key={fileRevision}
                      required
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) =>
                        setDocumentFile(e.target.files?.[0] || null)
                      }
                    />
                  </label>

                  <button type="submit" disabled={uploading}>
                    {uploading ? "Uploading..." : "Upload Document"}
                  </button>

                  </fieldset>
                  {uploadMessage && (
                    <p role="status">{uploadMessage}</p>
                  )}
                </form>
              </div>

              {!travellers.length && (
                <p>No family members found.</p>
              )}
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}
