import OperationsPage from "../components/OperationsPage";

const config = {
  "doctype": "Travel Enquiry",
  "title": "Travel Enquiries",
  "fields": [
    "enquiry_date",
    "customer",
    "traveller_profile",
    "travel_type",
    "destination_country",
    "departure_date",
    "return_date",
    "number_of_travellers",
    "enquiry_status",
    "estimated_budget",
    "special_requirements",
    "quotation",
    "enquiry_source"
  ],
  "columns": [
    "name",
    "customer",
    "travel_type",
    "destination_country",
    "enquiry_status"
  ]
};

export default function TravelEnquiries() {
  return <OperationsPage config={config} />;
}
