import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Construction } from "lucide-react";

const titles = {
  travellers: "Traveller Management",
  enquiries: "Travel Enquiries",
  quotations: "Quotations",
  bookings: "Travel Bookings",
  visas: "Visa Management",
  documents: "Traveller Documents",
  invoices: "Sales Invoices",
  payments: "Payments",
  alerts: "Smart Alerts",
  reports: "Reports & Analytics",
  settings: "Settings"
};

export default function ModulePage() {
  const { module } = useParams();
  const title = titles[module] || "Module";

  return (
    <div className="module-page">
      <Link to="/" className="back-link"><ArrowLeft size={17} /> Dashboard</Link>

      <div className="module-card">
        <div className="module-icon"><Construction size={28} /></div>
        <h1>{title}</h1>
        <p>
          This module's React interface is being developed.
          Existing business logic remains available in Frappe.
        </p>
        <Link to="/" className="primary-button">Back to Dashboard</Link>
      </div>
    </div>
  );
}
