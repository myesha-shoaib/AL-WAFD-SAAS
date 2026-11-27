import api from "./api";

async function getRecords(doctype, fields, options = {}) {
  const response = await api.get(
    `/resource/${encodeURIComponent(doctype)}`,
    {
      params: {
        fields: JSON.stringify(fields),
        limit_page_length: options.limit || 100,
        ...(options.filters
          ? { filters: JSON.stringify(options.filters) }
          : {}),
        ...(options.orderBy
          ? { order_by: options.orderBy }
          : {}),
      },
    }
  );

  return response.data.data || [];
}

async function getCount(doctype, filters = []) {
  const response = await api.get(
    "/method/frappe.client.get_count",
    {
      params: {
        doctype,
        filters: JSON.stringify(filters),
      },
    }
  );

  return response.data.message ?? 0;
}

export async function getDashboardData() {
  const today = new Date().toLocaleDateString("en-CA");

  const [
    totalBookings,
    confirmedBookings,
    upcomingDepartures,
    bookings,
    visaApplications,
    activeAlerts,
  ] = await Promise.all([
    getCount("Travel Booking"),

    getCount("Travel Booking", [
      ["booking_status", "=", "Confirmed"],
    ]),

    getCount("Travel Booking", [
      ["departure_date", ">=", today],
      ["departure_date", "<=", addDays(today, 30)],
      ["booking_status", "in", ["Confirmed", "In Progress"]],
    ]),

    getRecords(
      "Travel Booking",
      [
        "name",
        "customer",
        "destination_country",
        "departure_date",
        "booking_status",
        "outstanding_amount",
        "currency",
        "creation",
      ],
      {
        limit: 100,
        orderBy: "creation desc",
      }
    ),

    getCount("Visa Application"),

    getCount("Smart Alert", [
      ["status", "not in", ["Resolved", "Cancelled"]],
    ]),
  ]);

  const outstandingPayments = bookings.reduce(
    (total, booking) =>
      total + Number(booking.outstanding_amount || 0),
    0
  );

  return {
    totalBookings,
    confirmedBookings,
    upcomingDepartures,
    outstandingPayments,
    recentBookings: bookings.slice(0, 10),
    visaApplications,
    activeAlerts,
  };
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T12:00:00`);
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("en-CA");
}

export async function getMonthlyBookingAnalytics() {
  const now = new Date();
  const months = [];

  for (let i = 5; i >= 0; i--) {
    const firstDay = new Date(
      now.getFullYear(),
      now.getMonth() - i,
      1
    );

    const nextMonth = new Date(
      firstDay.getFullYear(),
      firstDay.getMonth() + 1,
      1
    );

    const formatLocalDate = (date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    };

    months.push({
      month: firstDay.toLocaleDateString("en-US", {
        month: "short",
      }),
      year: firstDay.getFullYear(),
      filters: [
        ["booking_date", ">=", formatLocalDate(firstDay)],
        ["booking_date", "<", formatLocalDate(nextMonth)],
      ],
    });
  }

  const counts = await Promise.all(
    months.map((item) =>
      getCount("Travel Booking", item.filters)
    )
  );

  return months.map((item, index) => ({
    month: item.month,
    year: item.year,
    bookings: Number(counts[index] || 0),
  }));
}
