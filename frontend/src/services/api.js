import axios from "axios";

const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
  headers: {
    Accept: "application/json",
  },
});

export async function getLoggedUser() {
  const response = await api.get(
    "/method/frappe.auth.get_logged_user"
  );

  return response.data.message;
}

export async function getBookings() {
  const response = await api.get("/resource/Travel Booking", {
    params: {
      fields: JSON.stringify([
        "name",
        "customer",
        "booking_status",
        "departure_date",
        "payment_status",
        "outstanding_amount",
      ]),
      limit_page_length: 20,
    },
  });

  return response.data.data;
}

export default api;
