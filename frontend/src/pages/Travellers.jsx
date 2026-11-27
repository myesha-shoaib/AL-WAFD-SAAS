import { useEffect, useState } from "react";
import {
  Users,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Eye,
  AlertCircle,
  ShieldCheck,
} from "lucide-react";

import {
  getTravellers,
  getTravellerCount,
  getTraveller,
} from "../services/travellers";

import TravellerForm from "./TravellerForm";
import "./Travellers.css";

const PAGE_SIZE = 10;

function getPassportStatus(expiryDate) {
  if (!expiryDate) {
    return { label: "Not Provided", type: "neutral" };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const expiry = new Date(`${expiryDate}T00:00:00`);

  if (Number.isNaN(expiry.getTime())) {
    return { label: "Unknown", type: "neutral" };
  }

  const days = Math.ceil(
    (expiry.getTime() - today.getTime()) / 86400000
  );

  if (days < 0) {
    return { label: "Expired", type: "danger" };
  }

  if (days <= 180) {
    return { label: "Expiring Soon", type: "warning" };
  }

  return { label: "Valid", type: "success" };
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(`${value}T12:00:00`);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}

export default function Travellers() {
  const [travellers, setTravellers] = useState([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selected, setSelected] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  const [refreshKey, setRefreshKey] = useState(0);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingTraveller, setEditingTraveller] = useState(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const [records, count] = await Promise.all([
          getTravellers({
            page,
            pageSize: PAGE_SIZE,
            search,
          }),
          getTravellerCount(search),
        ]);

        if (!active) return;

        setTravellers(records);
        setTotal(count);
      } catch (err) {
        if (!active) return;

        console.error("Traveller API error:", err);
        setError(
          err.response?.data?.message ||
          "Unable to load travellers."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    const timer = setTimeout(load, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [page, search, refreshKey]);

  async function viewTraveller(name) {
    setSelected(null);
    setDetailsError("");
    setDetailsLoading(true);

    try {
      const result = await getTraveller(name);
      setSelected(result);
    } catch (err) {
      setDetailsError(
        err.response?.data?.message ||
        "Unable to load traveller details."
      );
    } finally {
      setDetailsLoading(false);
    }
  }

  const totalPages = Math.max(
    1,
    Math.ceil(total / PAGE_SIZE)
  );

  return (
    <div className="travellers-page">
      <div className="travellers-header">
        <div>
          <div className="travellers-eyebrow">
            <Users size={15} />
            TRAVEL OPERATIONS
          </div>

          <h1>Traveller Management</h1>

          <p>
            Manage traveller profiles and monitor passport validity.
          </p>
        </div>

        <button
          type="button"
          className="travellers-refresh"
          onClick={() => setShowAddForm(true)}
        >
          + Add Traveller
        </button>

        <button
          className="travellers-refresh"
          type="button"
          onClick={() => setRefreshKey((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={18} />
          Refresh
        </button>
      </div>

      <div className="travellers-summary">
        <div>
          <span>Total Travellers</span>
          <strong>{loading ? "..." : total}</strong>
        </div>

        <div className="travellers-summary-icon">
          <Users size={25} />
        </div>
      </div>

      <section className="travellers-panel">
        <div className="travellers-toolbar">
          <div>
            <h2>Traveller Directory</h2>
            <p>All registered traveller profiles</p>
          </div>

          <div className="travellers-search">
            <Search size={18} />

            <input
              type="search"
              placeholder="Search traveller..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        {error && (
          <div className="travellers-error" role="alert">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        <div className="travellers-table-wrap">
          <table className="travellers-table">
            <thead>
              <tr>
                <th>TRAVELLER</th>
                <th>CUSTOMER</th>
                <th>NATIONALITY</th>
                <th>PASSPORT</th>
                <th>EXPIRY</th>
                <th>STATUS</th>
                <th>ACTION</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="travellers-empty">
                    Loading travellers...
                  </td>
                </tr>
              ) : travellers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="travellers-empty">
                    No travellers found.
                  </td>
                </tr>
              ) : (
                travellers.map((traveller) => {
                  const status = getPassportStatus(
                    traveller.passport_expiry_date
                  );

                  return (
                    <tr key={traveller.name}>
                      <td>
                        <div className="traveller-identity">
                          <div className="traveller-avatar">
                            {traveller.traveller_name
                              ?.charAt(0)
                              .toUpperCase() || "T"}
                          </div>

                          <div>
                            <strong>
                              {traveller.traveller_name}
                            </strong>
                            <span>{traveller.name}</span>
                          </div>
                        </div>
                      </td>

                      <td>{traveller.customer || "—"}</td>

                      <td>{traveller.nationality || "—"}</td>

                      <td>
                        {traveller.passport_number || "—"}
                      </td>

                      <td>
                        {formatDate(
                          traveller.passport_expiry_date
                        )}
                      </td>

                      <td>
                        <span
                          className={`traveller-status ${status.type}`}
                        >
                          {status.label}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          className="traveller-view"
                          onClick={() =>
                            viewTraveller(traveller.name)
                          }
                        >
                          <Eye size={17} />
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="travellers-pagination">
          <span>
            {total === 0
              ? "0 records"
              : `${(page - 1) * PAGE_SIZE + 1}–${Math.min(
                  page * PAGE_SIZE,
                  total
                )} of ${total}`}
          </span>

          <div>
            <button
              type="button"
              disabled={page === 1 || loading}
              onClick={() => setPage((value) => value - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={18} />
            </button>

            <span>
              Page {page} of {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((value) => value + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {showAddForm && (
        <TravellerForm
          onClose={() => setShowAddForm(false)}
          onCreated={() => {
            setShowAddForm(false);
            setPage(1);
            setSearch("");
            setRefreshKey((value) => value + 1);
          }}
        />
      )}

      {editingTraveller && (
        <TravellerForm
          traveller={editingTraveller}
          onClose={() => setEditingTraveller(null)}
          onUpdated={(updated) => {
            setEditingTraveller(null);
            setSelected(null);
            setRefreshKey((value) => value + 1);
            viewTraveller(updated.name);
          }}
        />
      )}

      {(selected || detailsLoading || detailsError) && !editingTraveller && (
        <div
          className="traveller-modal-overlay"
          onClick={() => {
            setSelected(null);
            setDetailsError("");
            setDetailsLoading(false);
          }}
        >
          <div
            className="traveller-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Traveller Details"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="traveller-modal-header">
              <div>
                <ShieldCheck size={24} />
                <h2>Traveller Details</h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  setDetailsError("");
                  setDetailsLoading(false);
                }}
              >
                ✕
              </button>
            </div>

            {detailsLoading ? (
              <p>Loading details...</p>
            ) : detailsError ? (
              <p role="alert">{detailsError}</p>
            ) : selected ? (
              <>
                <div className="traveller-form-actions">
                  <button
                    type="button"
                    onClick={() => setEditingTraveller(selected)}
                  >
                    Edit Traveller
                  </button>
                </div>

                <div className="traveller-details-grid">
                {[
                  ["Traveller ID", selected.name],
                  ["Full Name", selected.traveller_name],
                  ["Customer", selected.customer],
                  ["Date of Birth", formatDate(selected.date_of_birth)],
                  ["Gender", selected.gender],
                  ["Nationality", selected.nationality],
                  ["Passport Number", selected.passport_number],
                  ["Passport Expiry", formatDate(selected.passport_expiry_date)],
                  ["Mobile", selected.mobile_number],
                  ["Email", selected.email_address],
                  ["WhatsApp", selected.whatsapp_number],
                  ["Emergency Contact", selected.emergency_contact_name],
                  ["Emergency Number", selected.emergency_contact_number],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>{value || "—"}</strong>
                  </div>
                ))}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
