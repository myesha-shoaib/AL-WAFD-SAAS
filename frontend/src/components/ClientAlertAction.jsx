import { useNavigate } from "react-router-dom";
import {
  Upload,
  CreditCard,
  Plane,
  ArrowRight,
  FileText,
} from "lucide-react";

import "./ClientAlertAction.css";

export default function ClientAlertAction({ alert }) {
  const navigate = useNavigate();

  let action = null;

  switch (alert.alert_type) {
    case "Missing Document":
    case "Document Expiry":
      action = {
        label: alert.alert_type === "Missing Document"
          ? "Upload Document"
          : "Upload Replacement",
        icon: Upload,
        path: "/client?" + new URLSearchParams({
          action: "upload",
          traveller: alert.traveller_profile || "",
        }).toString(),
      };
      break;

    case "Payment Due":
      action = {
        label: "View Payments",
        icon: CreditCard,
        path: "/client/payments" + (
          alert.travel_booking
            ? "?booking=" + encodeURIComponent(alert.travel_booking)
            : ""
        ),
      };
      break;

    case "Visa Application Pending":
    case "Visa Expiry":
      action = {
        label: "View Visa Tracking",
        icon: FileText,
        path: "/client/tracking",
      };
      break;

    case "Booking Status Change": {
      const message = String(alert.message || "");

      if (
        alert.travel_enquiry ||
        /quotation|travel enquiry/i.test(message)
      ) {
        action = {
          label: /quotation/i.test(message)
            ? "View Quotation"
            : "View Enquiry",
          icon: FileText,
          path: "/client/enquiries",
        };
      } else if (
        alert.travel_booking &&
        /deposit threshold|fully settled/i.test(message)
      ) {
        action = {
          label: "View Payments",
          icon: CreditCard,
          path: "/client/payments?booking=" +
            encodeURIComponent(alert.travel_booking),
        };
      } else if (
        alert.travel_booking &&
        /visa application/i.test(message)
      ) {
        action = {
          label: "View Visa Tracking",
          icon: FileText,
          path: "/client/tracking",
        };
      } else if (
        alert.travel_booking &&
        /vouchers are ready/i.test(message)
      ) {
        action = {
          label: "View Vouchers",
          icon: Plane,
          path: "/client/vouchers",
        };
      } else if (alert.travel_booking) {
        action = {
          label: "View Booking",
          icon: Plane,
          path: "/client/tracking",
        };
      }
      break;
    }

    case "Travel Departure":
      action = {
        label: "View Itinerary & Vouchers",
        icon: Plane,
        path: "/client/vouchers",
      };
      break;

    default:
      return null;
  }

  const Icon = action.icon;

  return (
    <button
      type="button"
      className="aw-alert-action"
      onClick={() => navigate(action.path)}
    >
      <Icon size={17} />
      {action.label}
      <ArrowRight size={15} />
    </button>
  );
}
