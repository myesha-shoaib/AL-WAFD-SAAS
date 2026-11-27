import { useEffect, useState } from "react";
import { FileText, Upload, RefreshCw, Eye, X, Save, ExternalLink, Download } from "lucide-react";
import {
  getDocuments,
  getDocumentCount,
  getDocumentExpirySummary,
  getDocument,
  updateDocumentStatus,
  updateDocumentDetails,
  fetchDocumentFile,
} from "../services/documents";
import { useAuth } from "../context/AuthContext";
import DocumentForm from "./DocumentForm";
import SearchableLink from "../components/forms/SearchableLink";
import "./Travellers.css";
import "./Documents.css";

export default function Documents() {
  const { canVerifyDocuments } = useAuth();
  const [documents, setDocuments] = useState([]);
  const [showUpload, setShowUpload] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [status, setStatus] = useState("Pending");
  const [savingStatus, setSavingStatus] = useState(false);
  const [editingDocument, setEditingDocument] = useState(false);
  const [savingDocument, setSavingDocument] = useState(false);
  const [editValues, setEditValues] = useState({});
  const [detailsError, setDetailsError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewType, setPreviewType] = useState("");
  const [fileLoading, setFileLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [expirySummary, setExpirySummary] = useState({
    valid: 0,
    expiring: 0,
    expired: 0,
    missing: 0,
  });
  const [expirySummaryError, setExpirySummaryError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [documentType, setDocumentType] = useState("");
  const [verificationStatus, setVerificationStatus] = useState("");
  const [expiryFilter, setExpiryFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);


  async function loadExpirySummary() {
    try {
      const summary = await getDocumentExpirySummary();
      setExpirySummary({
        valid: Number(summary?.valid || 0),
        expiring: Number(summary?.expiring || 0),
        expired: Number(summary?.expired || 0),
        missing: Number(summary?.missing || 0),
      });
      setExpirySummaryError("");
    } catch (err) {
      setExpirySummaryError(
        err.response?.data?.message ||
        err.message ||
        "Unable to load expiry summary."
      );
    }
  }

  async function loadDocuments(options = {}) {
    loadExpirySummary();
    setLoading(true);
    setError("");

    const currentPage = options.page ?? page;
    const currentPageSize = options.pageSize ?? pageSize;

    const filters = {
      page: currentPage,
      pageSize: currentPageSize,
      search: options.search ?? search,
      documentType: options.documentType ?? documentType,
      verificationStatus:
        options.verificationStatus ?? verificationStatus,
      expiryFilter: options.expiryFilter ?? expiryFilter,
    };

    try {
      const [records, count] = await Promise.all([
        getDocuments(filters),
        getDocumentCount(filters),
      ]);

      setDocuments(records);
      setTotal(count);
    } catch (err) {
      setError(
        err.response?.data?.exception ||
        err.response?.data?.message ||
        err.message ||
        "Unable to load documents."
      );
    } finally {
      setLoading(false);
    }
  }

  function applyFilters(overrides = {}) {
    const next = {
      search,
      documentType,
      verificationStatus,
      expiryFilter,
      pageSize,
      ...overrides,
      page: 1,
    };

    setSearch(next.search);
    setDocumentType(next.documentType);
    setVerificationStatus(next.verificationStatus);
    setExpiryFilter(next.expiryFilter);
    setPageSize(next.pageSize);
    setPage(1);

    loadDocuments(next);
  }

  function changePage(nextPage) {
    setPage(nextPage);
    loadDocuments({ page: nextPage });
  }

  function resetFilters() {
    applyFilters({
      search: "",
      documentType: "",
      verificationStatus: "",
      expiryFilter: "",
    });
  }

  async function saveDocumentDetails() {
    if (!selectedDocument || savingDocument) return;

    if (
      editValues.issue_date &&
      editValues.expiry_date &&
      editValues.expiry_date < editValues.issue_date
    ) {
      setDetailsError("Expiry date cannot be earlier than issue date.");
      return;
    }

    setSavingDocument(true);
    setDetailsError("");

    try {
      const updated = await updateDocumentDetails(
        selectedDocument.name,
        editValues
      );

      setSelectedDocument(updated);
      setEditingDocument(false);
      await loadDocuments();
    } catch (err) {
      setDetailsError(
        err.response?.data?.message ||
        err.message ||
        "Unable to update document."
      );
    } finally {
      setSavingDocument(false);
    }
  }

  async function openDetails(name) {
    setDetailsLoading(true);
    setDetailsError("");

    try {
      const document = await getDocument(name);
      setSelectedDocument(document);
      setEditingDocument(false);
      setEditValues({
        document_number: document.document_number || "",
        issue_date: document.issue_date || "",
        expiry_date: document.expiry_date || "",
        issuing_country: document.issuing_country || "",
        remarks: document.remarks || "",
      });
      setStatus(document.verification_status || "Pending");
    } catch (err) {
      setDetailsError(err.response?.data?.message || err.message);
    } finally {
      setDetailsLoading(false);
    }
  }


  async function handleFileAction(download = false) {
    if (!selectedDocument || fileLoading) return;

    setFileLoading(true);
    setDetailsError("");

    try {
      const blob = await fetchDocumentFile(selectedDocument.name);
      const url = URL.createObjectURL(blob);

      if (download) {
        const link = document.createElement("a");
        link.href = url;
        link.download =
          selectedDocument.document_file?.split("/").pop() ||
          "traveller-document";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(url);
        setPreviewType(blob.type);
      }
    } catch (err) {
      setDetailsError(err.message || "Unable to load file.");
    } finally {
      setFileLoading(false);
    }
  }

  function closeDetails() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl("");
    setPreviewType("");
    setSelectedDocument(null);
  }

  async function saveStatus() {
    if (!selectedDocument || savingStatus || !canVerifyDocuments) return;

    setSavingStatus(true);
    setDetailsError("");

    try {
      const updated = await updateDocumentStatus(
        selectedDocument.name,
        status
      );

      setSelectedDocument(updated);
      await loadDocuments();
    } catch (err) {
      setDetailsError(err.response?.data?.message || err.message);
    } finally {
      setSavingStatus(false);
    }
  }

  useEffect(() => {
    loadDocuments();
  }, []);

  return (
    <div className="travellers-page">
      <div className="travellers-header">
        <div>
          <div className="travellers-eyebrow">
            <FileText size={15} />
            TRAVEL OPERATIONS
          </div>
          <h1>Traveller Documents</h1>
          <p>Manage passports, visas and travel documents.</p>
        </div>

        <button
          type="button"
          className="travellers-refresh"
          onClick={() => setShowUpload(true)}
        >
          <Upload size={18} />
          Upload Document
        </button>
      </div>

      <div className="documents-expiry-cards">
        {[
          {
            key: "valid",
            label: "Valid Documents",
            description: "Expiry more than 30 days away",
            count: expirySummary.valid,
          },
          {
            key: "expiring",
            label: "Expiring Soon",
            description: "Expiring within 30 days",
            count: expirySummary.expiring,
          },
          {
            key: "expired",
            label: "Expired Documents",
            description: "Expiry date has passed",
            count: expirySummary.expired,
          },
          {
            key: "missing",
            label: "Missing Expiry Date",
            description: "Documents without an expiry date",
            count: expirySummary.missing,
          },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            className={`documents-expiry-card documents-expiry-${card.key} ${
              expiryFilter === card.key ? "is-active" : ""
            }`}
            onClick={() =>
              applyFilters({
                expiryFilter: expiryFilter === card.key ? "" : card.key,
              })
            }
          >
            <span>{card.label}</span>
            <strong>{card.count}</strong>
            <small>{card.description}</small>
          </button>
        ))}
      </div>

      {expirySummaryError && (
        <p className="documents-summary-error" role="alert">
          {expirySummaryError}
        </p>
      )}

      <section className="travellers-panel">
        <div className="travellers-toolbar">
          <div>
            <h2>Document Directory</h2>
            <p>Total Documents: {total}</p>
          </div>

          <button type="button" className="travellers-refresh" onClick={loadDocuments}>
            <RefreshCw size={17} />
            Refresh
          </button>
        </div>

        <div className="documents-filter-bar">
          <input
            type="search"
            placeholder="Search ID, customer, document number..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") applyFilters();
            }}
          />

          <select
            value={documentType}
            onChange={(event) =>
              applyFilters({ documentType: event.target.value })
            }
          >
            <option value="">All Document Types</option>
            {[
              "Passport", "Visa", "CNIC", "National ID",
              "Birth Certificate", "Travel Insurance",
              "Flight Ticket", "Hotel Voucher", "Other"
            ].map((type) => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>

          <select
            value={verificationStatus}
            onChange={(event) =>
              applyFilters({ verificationStatus: event.target.value })
            }
          >
            <option value="">All Statuses</option>
            {[
              "Pending", "Under Review", "Verified",
              "Rejected", "Expired"
            ].map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>

          <select
            value={expiryFilter}
            onChange={(event) =>
              applyFilters({ expiryFilter: event.target.value })
            }
          >
            <option value="">All Expiry Dates</option>
            <option value="valid">Valid (More Than 30 Days)</option>
            <option value="missing">Missing Expiry Date</option>
            <option value="expired">Expired</option>
            <option value="expiring">Expiring in 30 Days</option>
          </select>

          <button
            type="button"
            className="travellers-refresh"
            onClick={() => applyFilters()}
          >
            Search
          </button>

          <button
            type="button"
            className="travellers-refresh"
            onClick={resetFilters}
          >
            Reset
          </button>
        </div>

        {loading ? (
          <p>Loading documents...</p>
        ) : error ? (
          <p role="alert">{error}</p>
        ) : documents.length === 0 ? (
          <p>No documents uploaded yet.</p>
        ) : (
          <div className="documents-table-wrap">
            <table className="travellers-table documents-table">
              <thead>
                <tr>
                  <th>Document ID</th>
                  <th>Traveller</th>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Document Number</th>
                  <th>Expiry</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc.name}>
                    <td>{doc.name}</td>
                    <td>{doc.traveller_profile || "—"}</td>
                    <td>{doc.customer}</td>
                    <td>{doc.document_type}</td>
                    <td>{doc.document_number || "—"}</td>
                    <td>{doc.expiry_date || "—"}</td>
                    <td>{doc.verification_status || "Pending"}</td>
                    <td>
                      <button
                        type="button"
                        className="document-view-btn"
                        onClick={() => openDetails(doc.name)}
                        disabled={detailsLoading}
                      >
                        <Eye size={16} />
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="documents-pagination">
          <div>
            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={(event) =>
                applyFilters({ pageSize: Number(event.target.value) })
              }
            >
              {[10, 25, 50].map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </div>

          <div className="documents-pagination-controls">
            <span>
              Page {page} of {Math.max(1, Math.ceil(total / pageSize))}
            </span>
            <button
              type="button"
              disabled={loading || page <= 1}
              onClick={() => changePage(page - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={
                loading ||
                page >= Math.max(1, Math.ceil(total / pageSize))
              }
              onClick={() => changePage(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {detailsLoading && (
        <div className="document-notice">Loading document details...</div>
      )}

      {detailsError && !selectedDocument && (
        <div className="travellers-error" role="alert">{detailsError}</div>
      )}

      {selectedDocument && (
        <div
          className="traveller-modal-overlay"
          onClick={closeDetails}
        >
          <div
            className="traveller-modal traveller-form-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Document Details"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="traveller-modal-header">
              <div>
                <FileText size={22} />
                <h2>Document Details</h2>
              </div>
              <button
                type="button"
                onClick={closeDetails}
                disabled={savingStatus}
              >
                <X size={20} />
              </button>
            </div>

            <div className="document-edit-toolbar">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDocument(!editingDocument);
                      setDetailsError("");
                    }}
                    disabled={savingDocument}
                  >
                    {editingDocument ? "Cancel Edit" : "Edit Document"}
                  </button>
                </div>

                {editingDocument && (
                  <div className="document-edit-form">
                    {[
                      ["document_number", "Document Number", "text"],
                      ["issue_date", "Issue Date", "date"],
                      ["expiry_date", "Expiry Date", "date"],
                    ].map(([key, label, type]) => (
                      <label key={key}>
                        <span>{label}</span>
                        <input
                          type={type}
                          value={editValues[key] || ""}
                          onChange={(event) =>
                            setEditValues((previous) => ({
                              ...previous,
                              [key]: event.target.value,
                            }))
                          }
                        />
                      </label>
                    ))}

                    <SearchableLink
                      key={selectedDocument.name}
                      label="Issuing Country"
                      doctype="Country"
                      value={editValues.issuing_country || ""}
                      onChange={(value) =>
                        setEditValues((previous) => ({
                          ...previous,
                          issuing_country: value,
                        }))
                      }
                    />

                    <label className="document-edit-remarks">
                      <span>Remarks</span>
                      <textarea
                        rows="3"
                        value={editValues.remarks || ""}
                        onChange={(event) =>
                          setEditValues((previous) => ({
                            ...previous,
                            remarks: event.target.value,
                          }))
                        }
                      />
                    </label>

                    <button
                      type="button"
                      onClick={saveDocumentDetails}
                      disabled={savingDocument}
                    >
                      {savingDocument ? "Saving..." : "Save Changes"}
                    </button>
                  </div>
                )}

                <div className="document-details-grid">
              {[
                ["Document ID", selectedDocument.name],
                ["Traveller", selectedDocument.traveller_profile],
                ["Customer", selectedDocument.customer],
                ["Document Type", selectedDocument.document_type],
                ["Document Number", selectedDocument.document_number],
                ["Issue Date", selectedDocument.issue_date],
                ["Expiry Date", selectedDocument.expiry_date],
                ["Issuing Country", selectedDocument.issuing_country],
                ["Remarks", selectedDocument.remarks],
              ].map(([label, value]) => (
                <div className="document-detail" key={label}>
                  <span>{label}</span>
                  <strong>{value || "—"}</strong>
                </div>
              ))}
            </div>

            <div className="document-details-actions">
              <label className="traveller-form-field">
                <span>Verification Status</span>
                <select
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                  disabled={savingStatus || !canVerifyDocuments}
                >
                  {[
                    "Pending",
                    "Under Review",
                    "Verified",
                    "Rejected",
                    "Expired",
                  ].map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>

              {canVerifyDocuments && (
              <button
                type="button"
                className="travellers-refresh"
                onClick={saveStatus}
                disabled={savingStatus}
              >
                <Save size={17} />
                {savingStatus ? "Saving..." : "Save Status"}
              </button>
              )}
            </div>

            {detailsError && (
              <div className="travellers-error" role="alert">
                {detailsError}
              </div>
            )}

            {selectedDocument.document_file && (
              <div className="document-file-section">
                <div className="document-file-buttons">
                  <button
                    type="button"
                    className="travellers-refresh"
                    onClick={() => handleFileAction(false)}
                    disabled={fileLoading}
                  >
                    <Eye size={16} />
                    {fileLoading ? "Loading..." : "Preview File"}
                  </button>

                  <button
                    type="button"
                    className="document-view-btn"
                    onClick={() => handleFileAction(true)}
                    disabled={fileLoading}
                  >
                    <Download size={16} />
                    Download File
                  </button>
                </div>

                {previewUrl && (
                  <div className="document-preview">
                    {previewType.startsWith("image/") ? (
                      <img src={previewUrl} alt="Document preview" />
                    ) : previewType === "application/pdf" ? (
                      <iframe
                        src={previewUrl}
                        title="Document Preview"
                      />
                    ) : (
                      <p>Preview unavailable for this file type.</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {showUpload && (
        <DocumentForm
          onClose={() => setShowUpload(false)}
          onCreated={async () => {
            setShowUpload(false);
            await loadDocuments();
          }}
        />
      )}
    </div>
  );
}
