import { useState } from "react";
import {
  UsersRound,
  FileText,
  ClipboardList,
  Plane,
  CreditCard,
  Bell,
  ShieldCheck,
  FolderOpen,
} from "lucide-react";

import "./AgentTravelFile.css";

const sections = [
  {
    key: "travellers",
    label: "Travellers",
    icon: UsersRound,
    columns: [
      ["traveller_name", "Traveller"],
      ["family_relationship", "Relationship"],
      ["passport_expiry_date", "Passport Expiry"],
    ],
  },
  {
    key: "enquiries",
    label: "Enquiries",
    icon: FileText,
    columns: [
      ["name", "Enquiry"],
      ["destination_country", "Destination"],
      ["departure_date", "Departure"],
      ["number_of_travellers", "Travellers"],
      ["enquiry_status", "Status"],
    ],
  },
  {
    key: "quotations",
    label: "Quotations",
    icon: ClipboardList,
    columns: [
      ["name", "Quotation"],
      ["custom_travel_enquiry", "Enquiry"],
      ["valid_till", "Valid Until"],
      ["currency", "Currency"],
      ["grand_total", "Total"],
      ["status", "Status"],
    ],
  },
  {
    key: "bookings",
    label: "Bookings",
    icon: Plane,
    columns: [
      ["name", "Booking"],
      ["destination_country", "Destination"],
      ["departure_date", "Departure"],
      ["return_date", "Return"],
      ["booking_status", "Status"],
      ["payment_status", "Payment"],
    ],
  },
  {
    key: "visas",
    label: "Visas",
    icon: ShieldCheck,
    columns: [
      ["name", "Application"],
      ["visa_country", "Country"],
      ["visa_type", "Visa Type"],
      ["submission_date", "Submitted"],
      ["expected_decision_date", "Expected Decision"],
      ["visa_status", "Status"],
      ["custom_visa_issued", "Issued"],
    ],
  },
  {
    key: "documents",
    label: "Documents",
    icon: FolderOpen,
    columns: [
      ["traveller_profile", "Traveller"],
      ["document_type", "Document"],
      ["expiry_date", "Expiry"],
      ["verification_status", "Verification"],
    ],
  },
  {
    key: "invoices",
    label: "Payments",
    icon: CreditCard,
    columns: [
      ["name", "Invoice"],
      ["currency", "Currency"],
      ["grand_total", "Invoice Total"],
      ["outstanding_amount", "Outstanding"],
      ["due_date", "Due Date"],
      ["status", "Status"],
    ],
  },
  {
    key: "alerts",
    label: "Alerts",
    icon: Bell,
    columns: [
      ["alert_type", "Alert"],
      ["travel_booking", "Booking"],
      ["priority", "Priority"],
      ["due_date", "Due Date"],
      ["status", "Status"],
    ],
  },
];

function renderValue(key, value) {
  if (key === "custom_visa_issued") {
    return Number(value) === 1 ? "Yes" : "No";
  }

  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (
    ["grand_total", "outstanding_amount"].includes(key)
  ) {
    return Number(value).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  return String(value);
}

export default function AgentTravelFile({ data }) {
  const [activeTab, setActiveTab] = useState("enquiries");

  const section = sections.find(
    (item) => item.key === activeTab
  );

  const records = data?.[activeTab] || [];

  return (
    <div className="agent-travel-file">

      <div className="atf-heading">
        <div>
          <h3>Customer Travel File</h3>
          <p>Authorized travel records and progress</p>
        </div>

        <span className="atf-secure">
          <ShieldCheck size={15} />
          Read Only
        </span>
      </div>

      <div className="atf-tabs">
        {sections.map((item) => {
          const Icon = item.icon;

          return (
            <button
              type="button"
              key={item.key}
              className={
                activeTab === item.key ? "active" : ""
              }
              onClick={() => setActiveTab(item.key)}
            >
              <Icon size={16} />
              {item.label}
              <span>{data?.[item.key]?.length || 0}</span>
            </button>
          );
        })}
      </div>

      <div className="atf-content">

        <h4>{section.label}</h4>

        {records.length === 0 ? (
          <div className="atf-empty">
            <FolderOpen size={34} />
            <h4>No records available</h4>
            <p>
              Authorized {section.label.toLowerCase()}
              {" "}will appear here.
            </p>
          </div>
        ) : (
          <div className="atf-table-wrap">
            <table className="atf-table">
              <thead>
                <tr>
                  {section.columns.map(([key, label]) => (
                    <th key={key}>{label}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {records.map((row, index) => (
                  <tr key={row.name || index}>
                    {section.columns.map(([key]) => (
                      <td key={key}>
                        {renderValue(key, row[key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="atf-note">
          Showing up to 100 authorized records per section.
          Booking and visa confirmations remain under staff control.
        </p>

      </div>
    </div>
  );
}
