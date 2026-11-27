import OperationsPage from "../components/OperationsPage";

const config = {
  "doctype": "Travel Booking",
  "title": "Travel Bookings",
  "fields": [
    "booking_date",
    "customer",
    "traveller_profile",
    "travel_enquiry",
    "destination_country",
    "departure_date",
    "return_date",
    "number_of_travellers",
    "booking_status",
    "quotation",
    "currency",
    "package_amount",
    "payment_due_date",
    "required_deposit_amount",
    "custom_hotel_confirmation_status",
    "custom_voucher_readiness_status"
  ],
  "columns": [
    "name",
    "customer",
    "destination_country",
    "booking_status",
    "payment_status",
    "outstanding_amount"
  ]
};

export default function TravelBookings() {
  return <OperationsPage config={config} />;
}
