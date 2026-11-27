import PaymentHistory from "./PaymentHistory";
import StaffPaymentForm from "./StaffPaymentForm";
import SalesInvoiceDetail from "./SalesInvoiceDetail";
import SearchableLink from "./forms/SearchableLink";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  getFinanceConfig,
  listFinanceRecords,
  getFinanceRecord,
  submitSalesInvoice,
  prepareBookingInvoice,
  getExistingBookingInvoice,
  saveDraftBookingInvoice,
} from "../services/finance";
import QuotationForm from "./QuotationForm";
import { submitQuotation } from "../services/finance";
import "./Finance.css";

export default function FinancePage({ module, title }) {
  const config = getFinanceConfig(module);
  const [records, setRecords] = useState([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submittingInvoice, setSubmittingInvoice] = useState(false);

  // AL WAFD RECEIVE PAYMENT ACTION
  const [paymentInvoice, setPaymentInvoice] = useState(null);


  const [searchParams] = useSearchParams();
  const [showQuotationForm, setShowQuotationForm] = useState(false);

  useEffect(() => {
    setShowQuotationForm(
      module === "quotations" && Boolean(searchParams.get("enquiry"))
    );
  }, [module, searchParams]);
  const [bookingName, setBookingName] = useState("");
  const [invoicePreview, setInvoicePreview] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [savedInvoice, setSavedInvoice] = useState(null);



  async function refresh(query = search) {
    setLoading(true);
    setError("");
    try {
      setRecords(await listFinanceRecords(module, query));
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setSelected(null);
    setPaymentInvoice(null);
    setSearch("");
    refresh("");
  }, [module]);

  useEffect(() => {
    if (module !== "invoices") return;

    const booking = searchParams.get("booking");
    if (booking) setBookingName(booking);
  }, [module, searchParams]);


  async function handleSaveDraftInvoice() {
    if (!invoicePreview || savingDraft || savedInvoice || preparing) return;

    const booking = invoicePreview.custom_travel_booking;

    if (!booking || booking !== bookingName.trim()) {
      setError("Booking ID changed. Prepare the invoice again.");
      return;
    }

    if (!window.confirm(
      `Save draft Sales Invoice for booking ${booking}?`
    )) return;

    setSavingDraft(true);
    setError("");

    try {
      // Check existing invoices before attempting creation.
      const draft = await saveDraftBookingInvoice(invoicePreview);

      setSavedInvoice(draft);
      setInvoicePreview(null);
      await refresh("");

    } catch (err) {
      setError(
        err.response?.data?.exception ||
        err.response?.data?.message ||
        err.message ||
        "Unable to save invoice."
      );
    } finally {
      setSavingDraft(false);
    }
  }

  // AL WAFD EXISTING INVOICE UI
  async function handlePrepareInvoice() {
    if (!bookingName.trim() || preparing || savingDraft) return;

    setPreparing(true);
    setError("");
    setInvoicePreview(null);
    setSavedInvoice(null);

    try {
      const existing = await getExistingBookingInvoice(
        bookingName.trim()
      );

      if (existing) {
        setSavedInvoice(existing);
        return;
      }

      const invoice = await prepareBookingInvoice(bookingName.trim());
      setInvoicePreview(invoice);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to prepare invoice."
      );
    } finally {
      setPreparing(false);
    }
  }


  async function handleSubmitInvoice() {
    if (module !== "invoices" || !selected || selected.docstatus !== 0) {
      return;
    }

    if (!window.confirm(
      `Submit Sales Invoice ${selected.name}? This will post accounting entries.`
    )) return;

    setSubmittingInvoice(true);
    setError("");

    try {
      // Reload to avoid submitting stale document data.
      const current = await getFinanceRecord("invoices", selected.name);

      if (current.docstatus !== 0) {
        throw new Error("Invoice is no longer in Draft status.");
      }

      await submitSalesInvoice(current.name);

      const updated = await getFinanceRecord("invoices", current.name);
      setSelected(updated);
      await refresh("");

      window.alert(`Sales Invoice ${current.name} submitted successfully.`);
    } catch (err) {
      setError(
        err.response?.data?._server_messages ||
        err.response?.data?.message ||
        err.message ||
        "Invoice submission failed."
      );
    } finally {
      setSubmittingInvoice(false);
    }
  }

  async function handleSubmitQuotation() {
    if (!selected || selected.docstatus !== 0 || submittingInvoice) return;
    if (!window.confirm(`Submit quotation ${selected.name}?`)) return;

    setSubmittingInvoice(true);
    setError("");

    try {
      await submitQuotation(selected.name);
      setSelected(await getFinanceRecord("quotations", selected.name));
      await refresh("");
    } catch (err) {
      setError(err.response?.data?.exception || err.message);
    } finally {
      setSubmittingInvoice(false);
    }
  }

  async function openRecord(name) {
    setError("");
    try {
      setSelected(await getFinanceRecord(module, name));
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  const formatMoney = (value, currency) => {
    if (value === null || value === undefined) return "—";

    const amount = Number(value);

    if (!Number.isFinite(amount)) return String(value);

    return `${currency || ""} ${amount.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`.trim();
  };

  const display = (value) => {
    if (value === null || value === undefined || value === "") return "—";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  };

  return (
    <div className="finance-page">
      <div className="finance-heading">
        <p>AL WAFD / FINANCE</p>
        <h1>{title}</h1>
      </div>

      {error && <div className="finance-error" role="alert">{error}</div>}

      {selected ? (
        <div className="finance-card">
          <div className="finance-card-heading">
            {module !== "invoices" && <h2>{selected.name}</h2>}
            {module === "invoices" && selected.docstatus === 0 && (
              <button
                type="button"
                className="si-primary-action"
                disabled={submittingInvoice}
                onClick={handleSubmitInvoice}
              >
                {submittingInvoice ? "Submitting..." : "Submit Invoice"}
              </button>
            )}
            {module === "quotations" && selected.docstatus === 0 && (
              <button
                type="button"
                disabled={submittingInvoice}
                onClick={handleSubmitQuotation}
              >
                {submittingInvoice ? "Submitting..." : "Submit Quotation"}
              </button>
            )}

            {module === "invoices" &&
              Number(selected.docstatus) === 1 &&
              !Number(selected.is_return || 0) &&
              !Number(selected.is_pos || 0) &&
              selected.custom_travel_booking &&
              Number(selected.outstanding_amount) > 0 && (
                <button
                  type="button"
                  className="si-primary-action"
                  disabled={Boolean(paymentInvoice)}
                  onClick={() => setPaymentInvoice(selected)}
                >
                  Receive Payment
                </button>
              )}

            <button disabled={Boolean(paymentInvoice)} onClick={() => {
              setPaymentInvoice(null);
              setSelected(null);
            }}>Back to List</button>
          </div>
          {module === "invoices" ? (
            <>
              {paymentInvoice && (
                <StaffPaymentForm
                  key={paymentInvoice.name}
                  invoice={paymentInvoice}
                  onClose={() => setPaymentInvoice(null)}
                  onSubmitted={async () => {
                    setPaymentInvoice(null);
                    await refresh("");
                    await openRecord(selected.name);
                  }}
                />
              )}

              <>
                  <SalesInvoiceDetail invoice={selected} />

                  {selected.custom_travel_booking &&
                    selected.docstatus !== 0 && (
                      <PaymentHistory
                        key={selected.name}
                        invoice={selected}
                      />
                    )}
                </>
            </>
          ) : (
            <>
          <div className="finance-detail-grid">
            {Object.entries(selected)
              .filter(([key, value]) =>
                !key.startsWith("_") &&
                !["items", "taxes", "references", "payments"].includes(key) &&
                value !== null &&
                typeof value !== "object"
              )
              .map(([key, value]) => (
                <div key={key} className="finance-detail">
                  <span>{key.replaceAll("_", " ")}</span>
                  <strong>{display(value)}</strong>
                </div>
              ))}
          </div>

          {["items", "taxes", "references", "payments"].map((key) =>
            Array.isArray(selected[key]) && selected[key].length > 0 ? (
              <div key={key} className="finance-child-table">
                <h3>{key.replaceAll("_", " ")}</h3>
                <div className="finance-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        {Object.keys(selected[key][0])
                          .filter((field) => !field.startsWith("_"))
                          .slice(0, 8)
                          .map((field) => <th key={field}>{field.replaceAll("_", " ")}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {selected[key].map((row, index) => (
                        <tr key={row.name || index}>
                          {Object.keys(selected[key][0])
                            .filter((field) => !field.startsWith("_"))
                            .slice(0, 8)
                            .map((field) => <td key={field}>{display(row[field])}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null
          )}
            </>
          )}
        </div>
      ) : (
        <>
          {module === "quotations" && (
            <>
              <div className="finance-toolbar">
                <button
                  type="button"
                  onClick={() => setShowQuotationForm((value) => !value)}
                >
                  {showQuotationForm ? "Close Form" : "+ New Quotation"}
                </button>
              </div>

              {showQuotationForm && (
                <QuotationForm
                  key={searchParams.get("enquiry") || "new"}
                  initialEnquiry={searchParams.get("enquiry") || ""}
                  onSaved={() => refresh("")}
                />
              )}
            </>
          )}

          {module === "invoices" && (
            <div className="finance-card" style={{ marginBottom: 20 }}>
              <h2>Prepare Sales Invoice from Booking</h2>

              <div className="si-prepare-toolbar">
                <SearchableLink
                  label="Travel Booking"
                  doctype="Travel Booking"
                  value={bookingName}
                  disabled={preparing || savingDraft}
                  onChange={(value) => {
                    setBookingName(value);
                    setInvoicePreview(null);
                    setSavedInvoice(null);
                    setError("");
                  }}
                />

                <button
                  type="button"
                  disabled={preparing || savingDraft || !bookingName.trim()}
                  onClick={handlePrepareInvoice}
                >
                  {preparing ? "Preparing..." : "Prepare Invoice"}
                </button>
              </div>


              {savedInvoice && (
                <div style={{ marginTop: 16 }}>
                  <strong>Sales Invoice: {savedInvoice.name}</strong>
                  <p>
                    Status: {Number(savedInvoice.docstatus) === 0
                      ? "Draft (Not Submitted)"
                      : savedInvoice.status || "Submitted"}
                  </p>
                  <p>
                    Grand Total: {formatMoney(
                      savedInvoice.grand_total,
                      savedInvoice.currency
                    )}
                  </p>
                  <p>
                    Due Date: {savedInvoice.due_date || "Not Set"}
                  </p>
                  <button
                    type="button"
                    onClick={() => openRecord(savedInvoice.name)}
                  >
                    View Existing Invoice
                  </button>
                </div>
              )}

              {invoicePreview && !savedInvoice && (
                <div style={{ marginTop: 20 }}>
                  <h3>Invoice Preview</h3>

                  <p><strong>Customer:</strong> {invoicePreview.customer}</p>
                  <p><strong>Company:</strong> {invoicePreview.company}</p>
                  <p><strong>Booking:</strong> {invoicePreview.custom_travel_booking}</p>
                  <p><strong>Currency:</strong> {invoicePreview.currency}</p>

                  <p>
                    <strong>Required Deposit:</strong>{" "}
                    {formatMoney(
                      invoicePreview.booking_required_deposit,
                      invoicePreview.currency
                    )}
                  </p>

                  <p>
                    <strong>Payment Due Date:</strong>{" "}
                    {invoicePreview.booking_payment_due_date
                      || invoicePreview.due_date
                      || "Not Set"}
                  </p>

                  <div className="finance-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th>Quantity</th>
                          <th>Rate</th>
                          <th>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(invoicePreview.items || []).map((item, index) => (
                          <tr key={index}>
                            <td>{item.item_name}</td>
                            <td>{item.qty}</td>
                            <td>{formatMoney(item.rate, invoicePreview.currency)}</td>
                            <td>{formatMoney(item.amount, invoicePreview.currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <h3>
                    Grand Total: {formatMoney(invoicePreview.grand_total, invoicePreview.currency)}
                  </h3>


                  <button
                    type="button"
                    disabled={savingDraft || preparing || Boolean(savedInvoice)}
                    onClick={handleSaveDraftInvoice}
                    style={{ marginTop: 16 }}
                  >
                    {savingDraft ? "Saving..." : "Save Draft Invoice"}
                  </button>

                  <p style={{ marginTop: 12 }}>
                    This is a preview only. No Sales Invoice has been saved or submitted.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="finance-toolbar">
            <input
              value={search}
              placeholder="Search by document number..."
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") refresh();
              }}
            />
            <button onClick={() => refresh()}>Search</button>
            <button onClick={() => {
              setSearch("");
              refresh("");
            }}>Reset</button>
          </div>

          <div className="finance-table-wrap">
            <table>
              <thead>
                <tr>
                  {config.fields.map((field) => (
                    <th key={field}>{field.replaceAll("_", " ")}</th>
                  ))}
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.name}>
                    {config.fields.map((field) => (
                      <td key={field}>
                        {module === "invoices" &&
                        ["grand_total", "outstanding_amount"].includes(field)
                          ? formatMoney(record[field], record.currency)
                          : display(record[field])}
                      </td>
                    ))}
                    <td>
                      <button onClick={() => openRecord(record.name)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
                {!records.length && (
                  <tr>
                    <td colSpan={config.fields.length + 1}>
                      {loading ? "Loading..." : "No records found."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
