import OperationsPage from "../components/OperationsPage";

const config = {
  "doctype": "Visa Application",
  "title": "Visa Applications",
  "fields": [
    "application_date",
    "customer",
    "traveller_profile",
    "travel_booking",
    "visa_country",
    "visa_type",
    "visa_reference_number",
    "submission_date",
    "expected_decision_date",
    "visa_expiry_date",
    "custom_visa_issued",
    "visa_status"
  ],
  "columns": [
    "name",
    "customer",
    "visa_country",
    "visa_type",
    "visa_status"
  ]
};

export default function VisaApplications() {
  return <OperationsPage config={config} />;
}
