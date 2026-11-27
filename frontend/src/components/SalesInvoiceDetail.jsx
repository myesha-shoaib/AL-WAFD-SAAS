import { useEffect, useState } from "react";
import api from "../services/api";

export default function SalesInvoiceDetail({ invoice }) {
  const [booking, setBooking] = useState(null);
  const [bookingError, setBookingError] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);

  const bookingName = invoice.custom_travel_booking;
  const currency = invoice.currency;
  const isDraft = Number(invoice.docstatus) === 0;

  useEffect(() => {
    let active = true;

    setBooking(null);
    setBookingError(false);
    setBookingLoading(Boolean(bookingName));

    if (!bookingName) return;

    api.get(
      `/resource/Travel Booking/${encodeURIComponent(bookingName)}`
    )
      .then((response) => {
        if (active) setBooking(response.data.data);
      })
      .catch(() => {
        if (active) setBookingError(true);
      })
      .finally(() => {
        if (active) setBookingLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bookingName, invoice.modified]);

  function money(value) {
    if (value === null || value === undefined || value === "") {
      return "—";
    }

    const amount = Number(value);

    if (!Number.isFinite(amount)) return "—";

    return `${currency || ""} ${amount.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`.trim();
  }

  function date(value) {
    if (!value) return "—";

    const parsed = new Date(`${value}T00:00:00`);

    if (Number.isNaN(parsed.getTime())) return value;

    return parsed.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  const status = isDraft
    ? "Draft"
    : Number(invoice.docstatus) === 2
      ? "Cancelled"
      : invoice.status || "Submitted";

  const deposit = booking?.required_deposit_amount;

  const depositCurrencyMatches =
    booking?.currency === currency;

  const details = [
    ["Customer", invoice.customer_name || invoice.customer],
    ["Travel Booking", bookingName],
    ["Company", invoice.company],
    ["Posting Date", date(invoice.posting_date)],
    ["Due Date", date(invoice.due_date)],
    ["Currency", currency],
  ];

  return (
    <div className="sales-invoice-detail">

      <div className="si-overview">
        <div>
          <span className="si-eyebrow">SALES INVOICE</span>
          <h2>{invoice.name}</h2>
        </div>

        <span className={`si-status si-status-${
          status.toLowerCase().replaceAll(" ", "-")
        }`}>
          {status}
        </span>
      </div>

      {isDraft && (
        <div className="si-notice">
          This invoice is a draft. Accounting entries have not
          been posted.
        </div>
      )}

      <div className="si-section">
        <h3>Invoice Information</h3>

        <div className="finance-detail-grid">
          {details.map(([label, value]) => (
            <div className="finance-detail" key={label}>
              <span>{label}</span>
              <strong>{value || "—"}</strong>
            </div>
          ))}
        </div>
      </div>

      <div className="si-section">
        <h3>Invoice Items</h3>

        <div className="finance-table-wrap">
          <table className="si-items">
            <thead>
              <tr>
                <th>#</th>
                <th>Item</th>
                <th>Quantity</th>
                <th>UOM</th>
                <th>Rate</th>
                <th>Amount</th>
              </tr>
            </thead>

            <tbody>
              {(invoice.items || []).map((item, index) => (
                <tr key={item.name || index}>
                  <td>{index + 1}</td>
                  <td>
                    <strong>
                      {item.item_name || item.item_code}
                    </strong>
                    <small>{item.item_code}</small>
                  </td>
                  <td>{item.qty}</td>
                  <td>{item.uom || "—"}</td>
                  <td>{money(item.rate)}</td>
                  <td>{money(item.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="si-section">
        <h3>Financial Summary</h3>

        <div className="si-summary">

          <div className="si-summary-row">
            <span>Net Total</span>
            <strong>{money(invoice.net_total)}</strong>
          </div>

          <div className="si-summary-row">
            <span>Taxes &amp; Charges</span>
            <strong>
              {money(invoice.total_taxes_and_charges)}
            </strong>
          </div>

          <div className="si-summary-row si-grand-total">
            <span>Grand Total</span>
            <strong>{money(invoice.grand_total)}</strong>
          </div>

          <div className="si-summary-row">
            <span>Required Booking Deposit</span>
            <strong>
              {bookingLoading
                ? "Loading..."
                : bookingError
                  ? "Unavailable"
                  : !depositCurrencyMatches && booking
                    ? "Currency mismatch / unavailable"
                    : money(deposit)}
            </strong>
          </div>

          <div className="si-summary-row">
            <span>Allocated Advance</span>
            <strong>{money(invoice.total_advance)}</strong>
          </div>

          <div className="si-summary-row si-outstanding">
            <span>
              {isDraft
                ? "Draft Outstanding Amount"
                : "Outstanding Amount"}
            </span>
            <strong>{money(invoice.outstanding_amount)}</strong>
          </div>

        </div>

        <p className="si-footnote">
          Required deposit is a booking requirement, not
          confirmation of received payment.
        </p>
      </div>

      {(invoice.payment_schedule || []).length > 0 && (
        <div className="si-section">
          <h3>Payment Schedule</h3>

          <div className="finance-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Due Date</th>
                  <th>Invoice Portion</th>
                  <th>Payment Amount</th>
                </tr>
              </thead>

              <tbody>
                {invoice.payment_schedule.map((row, index) => (
                  <tr key={row.name || index}>
                    <td>{date(row.due_date)}</td>
                    <td>{row.invoice_portion}%</td>
                    <td>{money(row.payment_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  );
}
