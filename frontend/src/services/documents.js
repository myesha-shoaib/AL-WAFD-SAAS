import api from "./api";

const DOCUMENT_FIELDS = [
  "name",
  "traveller_profile",
  "customer",
  "document_type",
  "document_number",
  "issue_date",
  "expiry_date",
  "issuing_country",
  "document_file",
  "verification_status",
  "remarks",
  "creation",
];

const DOCUMENT_TYPES = [
  "Passport", "Visa", "CNIC", "National ID",
  "Birth Certificate", "Travel Insurance",
  "Flight Ticket", "Hotel Voucher", "Other",
];

const DOCUMENT_STATUSES = [
  "Pending", "Under Review", "Verified", "Rejected", "Expired",
];

function buildDocumentFilters({
  search = "",
  documentType = "",
  verificationStatus = "",
  expiryFilter = "",
} = {}) {
  const filters = [];
  const orFilters = [];

  const term = String(search || "").trim();

  if (term) {
    const pattern = `%${term}%`;

    orFilters.push(
      ["name", "like", pattern],
      ["customer", "like", pattern],
      ["document_number", "like", pattern]
    );
  }

  if (documentType) {
    if (!DOCUMENT_TYPES.includes(documentType)) {
      throw new Error("Invalid document type.");
    }
    filters.push(["document_type", "=", documentType]);
  }

  if (verificationStatus) {
    if (!DOCUMENT_STATUSES.includes(verificationStatus)) {
      throw new Error("Invalid verification status.");
    }
    filters.push(["verification_status", "=", verificationStatus]);
  }

  const today = new Date();
  const localDate = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

  if (expiryFilter === "missing") {
    filters.push(["expiry_date", "is", "not set"]);
  } else if (expiryFilter === "expired") {
    filters.push(["expiry_date", "<", localDate(today)]);
  } else if (expiryFilter === "valid") {
    const future = new Date(today);
    future.setDate(future.getDate() + 30);
    filters.push(["expiry_date", ">", localDate(future)]);
  } else if (expiryFilter === "expiring") {
    const future = new Date(today);
    future.setDate(future.getDate() + 30);

    filters.push(["expiry_date", ">=", localDate(today)]);
    filters.push(["expiry_date", "<=", localDate(future)]);
  } else if (expiryFilter) {
    throw new Error("Invalid expiry filter.");
  }

  return { filters, orFilters };
}

export async function getDocuments({
  page = 1,
  pageSize = 10,
  search = "",
  documentType = "",
  verificationStatus = "",
  expiryFilter = "",
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.min(100, Math.max(1, Number(pageSize) || 10));

  const { filters, orFilters } = buildDocumentFilters({
    search, documentType, verificationStatus, expiryFilter,
  });

  const response = await api.get("/resource/Traveller Document", {
    params: {
      fields: JSON.stringify(DOCUMENT_FIELDS),
      filters: JSON.stringify(filters),
      ...(orFilters.length ? { or_filters: JSON.stringify(orFilters) } : {}),
      order_by: "creation desc",
      limit_start: (safePage - 1) * safePageSize,
      limit_page_length: safePageSize,
    },
  });

  return response.data.data || [];
}

export async function getDocumentCount(options = {}) {
  const { filters, orFilters } = buildDocumentFilters(options);

  const response = await api.get(
    "/method/al_wafd.api.document.get_filtered_document_count",
    {
      params: {
        filters: JSON.stringify(filters),
        or_filters: JSON.stringify(orFilters),
      },
    }
  );

  return Number(response.data.message || 0);
}

export async function uploadDocumentFile(file) {
  if (!file) {
    throw new Error("Please select a document file.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("is_private", "1");

  const response = await api.post(
    "/method/upload_file",
    formData
  );

  const fileUrl = response.data.message?.file_url;

  if (!fileUrl) {
    throw new Error("File uploaded but no file URL was returned.");
  }

  return fileUrl;
}

export async function createDocument(values) {
  if (!values.customer) {
    throw new Error("Customer is required.");
  }

  if (!values.document_type) {
    throw new Error("Document Type is required.");
  }

  if (!values.document_file) {
    throw new Error("Document File is required.");
  }

  const payload = {};

  for (const field of DOCUMENT_FIELDS) {
    if (field === "name" || field === "creation") continue;

    const value = values[field];

    if (value !== undefined && value !== null && value !== "") {
      payload[field] = value;
    }
  }

  const response = await api.post(
    "/resource/Traveller Document",
    payload
  );

  return response.data.data;
}


export async function searchDocumentTravellers(search = "") {
  const term = String(search || "").trim();

  const params = {
    fields: JSON.stringify([
      "name",
      "traveller_name",
      "customer",
    ]),
    limit_page_length: 20,
    order_by: "modified desc",
  };

  if (term) {
    params.or_filters = JSON.stringify([
      ["name", "like", `%${term}%`],
      ["traveller_name", "like", `%${term}%`],
    ]);
  }

  const response = await api.get(
    "/resource/Traveller Profile",
    { params }
  );

  return response.data.data || [];
}


export async function getDocument(name) {
  if (!name) throw new Error("Document ID is required.");

  const response = await api.get(
    `/resource/Traveller Document/${encodeURIComponent(name)}`
  );

  return response.data.data;
}

export async function updateDocumentStatus(name, status) {
  const allowed = [
    "Pending",
    "Under Review",
    "Verified",
    "Rejected",
    "Expired",
  ];

  if (!allowed.includes(status)) {
    throw new Error("Invalid verification status.");
  }

  const response = await api.put(
    `/resource/Traveller Document/${encodeURIComponent(name)}`,
    { verification_status: status }
  );

  return response.data.data;
}


export async function fetchDocumentFile(documentName) {
  if (!documentName) {
    throw new Error("Document ID is required.");
  }

  const response = await api.get(
    "/method/al_wafd.api.document.get_document_file",
    {
      params: {
        document_name: documentName,
      },
      responseType: "blob",
    }
  );

  const contentType =
    response.headers["content-type"] ||
    "application/octet-stream";

  if (contentType.includes("application/json")) {
    throw new Error("Document file could not be loaded.");
  }

  return response.data;
}


export async function getDocumentExpirySummary() {
  const response = await api.get(
    "/method/al_wafd.api.document.get_document_expiry_summary"
  );

  return response.data.message;
}


export async function updateDocumentDetails(name, values) {
  const allowed = [
    "document_number",
    "issue_date",
    "expiry_date",
    "issuing_country",
    "remarks",
  ];

  const payload = Object.fromEntries(
    allowed
      .filter((key) => Object.prototype.hasOwnProperty.call(values, key))
      .map((key) => [key, values[key]])
  );

  const response = await api.put(
    `/resource/Traveller Document/${encodeURIComponent(name)}`,
    payload
  );

  return response.data.data;
}
