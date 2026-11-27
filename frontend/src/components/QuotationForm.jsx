import { useEffect, useRef, useState } from "react";
import SearchableLink from "./forms/SearchableLink";
import {
  getQuotationEnquiry,
  saveDraftQuotation,
  submitQuotation,
  getFinanceRecord,
} from "../services/finance";

const emptyItem = () => ({
  item_code: "",
  qty: 1,
  rate: "",
});

export default function QuotationForm({
  initialEnquiry = "",
  onSaved,
}) {
  const [enquiryName, setEnquiryName] = useState(initialEnquiry);
  const [enquiry, setEnquiry] = useState(null);
  const [company, setCompany] = useState("");
  const [currency, setCurrency] = useState("SAR");
  const [validTill, setValidTill] = useState("");
  const [items, setItems] = useState([emptyItem()]);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  useEffect(() => {
    let active = true;
    setEnquiry(null);
    setSaved(null);
    setError("");

    if (!enquiryName) return;

    getQuotationEnquiry(enquiryName)
      .then((data) => {
        if (!active) return;

        if (!["New", "Under Review"].includes(data.enquiry_status)) {
          throw new Error("This enquiry is not eligible for a new quotation.");
        }

        if (data.quotation) {
          throw new Error("A quotation is already linked to this enquiry.");
        }

        setEnquiry(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });

    return () => {
      active = false;
    };
  }, [enquiryName]);

  function updateItem(index, field, value) {
    setItems((previous) =>
      previous.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  }

  const total = items.reduce(
    (sum, item) => sum + Number(item.qty) * Number(item.rate),
    0
  );

  async function saveDraft(event) {
    event.preventDefault();

    if (lock.current || saved) return;

    if (!enquiry || !company || !currency || !validTill) {
      setError("Complete all required quotation fields.");
      return;
    }

    if (
      !items.length ||
      items.some(
        (item) =>
          !item.item_code ||
          !Number.isFinite(Number(item.qty)) ||
          Number(item.qty) <= 0 ||
          item.rate === "" ||
          !Number.isFinite(Number(item.rate)) ||
          Number(item.rate) < 0
      )
    ) {
      setError("Select valid items, quantities and rates.");
      return;
    }

    lock.current = true;
    setBusy(true);
    setError("");

    try {
      const current = await getQuotationEnquiry(enquiry.name);

      if (
        current.quotation ||
        current.customer !== enquiry.customer ||
        !["New", "Under Review"].includes(current.enquiry_status)
      ) {
        throw new Error("Enquiry has changed. Reload before continuing.");
      }

      const quotation = await saveDraftQuotation({
        party_name: current.customer,
        custom_travel_enquiry: current.name,
        company,
        currency,
        valid_till: validTill,
        items: items.map((item) => ({
          item_code: item.item_code,
          qty: Number(item.qty),
          rate: Number(item.rate),
        })),
      });

      setSaved(quotation);
      onSaved?.();
    } catch (err) {
      setError(
        err.response?.data?.exception ||
        err.response?.data?.message ||
        err.message
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function handleSubmit() {
    if (!saved || saved.docstatus !== 0 || lock.current) return;

    if (!window.confirm(`Submit quotation ${saved.name}?`)) return;

    lock.current = true;
    setBusy(true);
    setError("");

    try {
      await submitQuotation(saved.name);

      const updated = await getFinanceRecord(
        "quotations",
        saved.name
      );

      setSaved(updated);
      onSaved?.();
    } catch (err) {
      setError(
        err.response?.data?.exception ||
        err.response?.data?.message ||
        err.message
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="finance-card quotation-form">
      <h2>Create Quotation</h2>
      <p>Prepare a quotation against a travel enquiry.</p>

      {error && (
        <div className="finance-error" role="alert">
          {error}
        </div>
      )}

      {saved ? (
        <div className="quotation-success">
          <h3>{saved.name}</h3>

          <p>
            Status: {saved.docstatus === 1 ? "Submitted" : "Draft"}
          </p>

          <p>Customer: {saved.party_name}</p>

          <h3>
            Grand Total: {saved.currency} {saved.grand_total}
          </h3>

          {saved.docstatus === 0 && (
            <button
              type="button"
              className="quotation-primary"
              disabled={busy}
              onClick={handleSubmit}
            >
              {busy ? "Submitting..." : "Submit Quotation"}
            </button>
          )}

          {saved.docstatus === 1 && (
            <strong>Quotation submitted successfully.</strong>
          )}
        </div>
      ) : (
        <form onSubmit={saveDraft}>
          <fieldset disabled={busy}>
            <div className="quotation-grid">
              <SearchableLink
                label="Travel Enquiry"
                doctype="Travel Enquiry"
                value={enquiryName}
                onChange={setEnquiryName}
                required
              />

              <label>
                Customer
                <input
                  value={enquiry?.customer || ""}
                  readOnly
                  placeholder="Automatically fetched"
                />
              </label>

              <SearchableLink
                label="Company"
                doctype="Company"
                value={company}
                onChange={setCompany}
                required
              />

              <SearchableLink
                label="Currency"
                doctype="Currency"
                value={currency}
                onChange={setCurrency}
                required
              />

              <label>
                Valid Till
                <input
                  type="date"
                  value={validTill}
                  onChange={(e) => setValidTill(e.target.value)}
                  required
                />
              </label>
            </div>

            <h3>Quotation Items</h3>

            {items.map((item, index) => (
              <div className="quotation-item" key={index}>
                <SearchableLink
                  label="Item"
                  doctype="Item"
                  value={item.item_code}
                  onChange={(value) =>
                    updateItem(index, "item_code", value)
                  }
                  required
                />

                <label>
                  Quantity
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={item.qty}
                    onChange={(e) =>
                      updateItem(index, "qty", e.target.value)
                    }
                    required
                  />
                </label>

                <label>
                  Rate
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={item.rate}
                    onChange={(e) =>
                      updateItem(index, "rate", e.target.value)
                    }
                    required
                  />
                </label>

                <label>
                  Amount
                  <input
                    readOnly
                    value={(
                      Number(item.qty) * Number(item.rate)
                    ).toFixed(2)}
                  />
                </label>

                <button
                  type="button"
                  disabled={items.length === 1}
                  onClick={() =>
                    setItems((previous) =>
                      previous.filter((_, i) => i !== index)
                    )
                  }
                >
                  Remove
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setItems((previous) => [...previous, emptyItem()])
              }
            >
              + Add Item
            </button>

            <div className="quotation-total">
              Estimated Subtotal: {currency} {total.toFixed(2)}
            </div>

            <p>Final taxes and totals are calculated by ERPNext.</p>

            <button
              type="submit"
              className="quotation-primary"
              disabled={!enquiry || busy}
            >
              {busy ? "Saving..." : "Save Draft Quotation"}
            </button>
          </fieldset>
        </form>
      )}
    </section>
  );
}
