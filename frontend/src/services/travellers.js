import api from "./api";

const TRAVELLER_FIELDS = [
  "name",
  "traveller_name",
  "customer",
  "date_of_birth",
  "gender",
  "nationality",
  "passport_number",
  "passport_expiry_date",
  "mobile_number",
  "email_address",
  "creation",
];

// STEP 152-F.7 — Multi-field Traveller Search
function getSearchFilters(search) {
  const term = String(search || "").trim();

  if (!term) return [];

  return [
    ["name", "like", `%${term}%`],
    ["traveller_name", "like", `%${term}%`],
    ["customer", "like", `%${term}%`],
    ["passport_number", "like", `%${term}%`],
  ];
}

export async function getTravellers({
  page = 1,
  pageSize = 10,
  search = "",
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.min(100, Math.max(1, Number(pageSize) || 10));

  const response = await api.get("/resource/Traveller Profile", {
    params: {
      fields: JSON.stringify(TRAVELLER_FIELDS),
      or_filters: JSON.stringify(getSearchFilters(search)),
      order_by: "creation desc",
      limit_start: (safePage - 1) * safePageSize,
      limit_page_length: safePageSize,
    },
  });

  return response.data.data || [];
}

export async function getTravellerCount(search = "") {
  const term = String(search || "").trim();

  if (!term) {
    const response = await api.get("/method/frappe.client.get_count", {
      params: {
        doctype: "Traveller Profile",
      },
    });

    return Number(response.data.message || 0);
  }

  // Count matching records using paginated Frappe list requests.
  // This avoids passing unsupported or_filters to get_count.
  let count = 0;
  const batchSize = 500;

  while (true) {
    const response = await api.get("/resource/Traveller Profile", {
      params: {
        fields: JSON.stringify(["name"]),
        or_filters: JSON.stringify(getSearchFilters(term)),
        limit_start: count,
        limit_page_length: batchSize,
      },
    });

    const records = response.data.data || [];
    count += records.length;

    if (records.length < batchSize) break;
  }

  return count;
}

export async function getTraveller(name) {
  if (!name) {
    throw new Error("Traveller ID is required.");
  }

  const response = await api.get(
    `/resource/Traveller Profile/${encodeURIComponent(name)}`
  );

  return response.data.data;
}

// STEP 152-E.2 — Create Traveller API
export async function createTraveller(values) {
  const travellerName = String(values.traveller_name || "").trim();
  const customer = String(values.customer || "").trim();

  if (!travellerName) {
    throw new Error("Traveller Name is required.");
  }

  if (!customer) {
    throw new Error("Customer is required.");
  }

  const payload = {
    traveller_name: travellerName,
    customer,
  };

  const optionalFields = [
    "date_of_birth",
    "gender",
    "nationality",
    "passport_number",
    "passport_issue_date",
    "passport_expiry_date",
    "passport_issuing_country",
    "mobile_number",
    "email_address",
    "whatsapp_number",
    "emergency_contact_name",
    "emergency_contact_number",
    "emergency_contact_relationship",
  ];

  for (const field of optionalFields) {
    const value = values[field];

    if (value !== undefined && value !== null && value !== "") {
      payload[field] = value;
    }
  }

  const response = await api.post(
    "/resource/Traveller Profile",
    payload
  );

  return response.data.data;
}

// STEP 152-E.2C — Search Customer / Country
export async function searchLinkRecords(doctype, search = "", limit = 20) {
  const allowedDoctypes = {
    "Company": "company_name",
    "Item": "item_name",

    Customer: "customer_name",
    Country: "country_name",
    "Traveller Profile": "name",
    "Travel Enquiry": "name",
    "Travel Booking": "name",
    Quotation: "name",
    Currency: "name",
  };

  const searchField = allowedDoctypes[doctype];

  if (!searchField) {
    throw new Error("Unsupported Link DocType.");
  }

  const filters = [];

  if (search.trim()) {
    filters.push([
      searchField,
      "like",
      `%${search.trim()}%`,
    ]);
  }

  const response = await api.get(
    `/resource/${encodeURIComponent(doctype)}`,
    {
      params: {
        fields: JSON.stringify(["name", searchField]),
        filters: JSON.stringify(filters),
        limit_page_length: Math.min(
          50,
          Math.max(1, Number(limit) || 20)
        ),
        order_by: "modified desc",
      },
    }
  );

  return response.data.data || [];
}

// STEP 152-F.3 — Update Existing Traveller
export async function updateTraveller(name, values) {
  if (!name) {
    throw new Error("Traveller ID is required.");
  }

  const travellerName = String(values.traveller_name || "").trim();
  const customer = String(values.customer || "").trim();

  if (!travellerName) {
    throw new Error("Traveller Name is required.");
  }

  if (!customer) {
    throw new Error("Customer is required.");
  }

  const fields = [
    "traveller_name",
    "customer",
    "date_of_birth",
    "gender",
    "nationality",
    "passport_number",
    "passport_issue_date",
    "passport_expiry_date",
    "passport_issuing_country",
    "mobile_number",
    "email_address",
    "whatsapp_number",
    "emergency_contact_name",
    "emergency_contact_number",
    "emergency_contact_relationship",
  ];

  const payload = {};

  for (const field of fields) {
    payload[field] = values[field] ?? "";
  }

  payload.traveller_name = travellerName;
  payload.customer = customer;

  const response = await api.put(
    `/resource/Traveller Profile/${encodeURIComponent(name)}`,
    payload
  );

  return response.data.data;
}
