import api from "./api";

const configs = {
  quotations: {
    doctype: "Quotation",
    fields: ["name", "party_name", "transaction_date", "valid_till", "grand_total", "currency", "status", "docstatus"],
  },
  invoices: {
    doctype: "Sales Invoice",
    fields: ["name", "customer", "posting_date", "due_date", "grand_total", "outstanding_amount", "currency", "status", "docstatus"],
  },
  payments: {
    doctype: "Payment Entry",
    fields: ["name", "party", "posting_date", "payment_type", "paid_amount", "received_amount", "docstatus"],
  },
};

export function getFinanceConfig(module) {
  return configs[module];
}

export async function listFinanceRecords(module, search = "") {
  const config = configs[module];
  if (!config) throw new Error("Invalid financial module.");

  const response = await api.get(
    `/resource/${encodeURIComponent(config.doctype)}`,
    {
      params: {
        fields: JSON.stringify(config.fields),
        ...(search.trim()
          ? { filters: JSON.stringify([["name", "like", `%${search.trim()}%`]]) }
          : {}),
        order_by: "modified desc",
        limit_page_length: 100,
      },
    }
  );

  return response.data.data || [];
}

export async function getFinanceRecord(module, name) {
  const config = configs[module];
  if (!config) throw new Error("Invalid financial module.");

  const response = await api.get(
    `/resource/${encodeURIComponent(config.doctype)}/${encodeURIComponent(name)}`
  );

  return response.data.data;
}


export async function getExistingBookingInvoice(bookingName) {
  const response = await api.post(
    "/method/al_wafd.api.payment.get_existing_booking_invoice",
    { booking_name: bookingName }
  );

  return response.data.message || null;
}

export async function saveDraftBookingInvoice(invoice) {
  const existing = await getExistingBookingInvoice(
    invoice.custom_travel_booking
  );

  if (existing) return existing;

  const {
    booking_required_deposit,
    booking_payment_due_date,
    ...payload
  } = invoice;

  const response = await api.post("/resource/Sales Invoice", payload);
  return response.data.data;
}

export async function prepareBookingInvoice(bookingName) {
  const response = await api.post(
    "/method/al_wafd.api.payment.make_sales_invoice_from_booking",
    { booking_name: bookingName }
  );
  return response.data.message;
}


export async function submitSalesInvoice(name) {
  const invoice = await getFinanceRecord("invoices", name);

  if (invoice.docstatus !== 0) {
    throw new Error("Only Draft Sales Invoices can be submitted.");
  }

  const response = await api.post(
    "/method/frappe.client.submit",
    {
      doc: JSON.stringify(invoice)
    }
  );

  return response.data.message;
}


export async function getQuotationEnquiry(name) {
  const response = await api.get(
    `/resource/Travel Enquiry/${encodeURIComponent(name)}`
  );
  return response.data.data;
}

export async function saveDraftQuotation(values) {
  const response = await api.post("/resource/Quotation", {
    ...values,
    doctype: "Quotation",
    quotation_to: "Customer",
    docstatus: 0,
  });

  return response.data.data;
}

export async function submitQuotation(name) {
  const quotation = await getFinanceRecord("quotations", name);

  if (quotation.docstatus !== 0) {
    throw new Error("Only Draft Quotations can be submitted.");
  }

  const response = await api.post(
    "/method/frappe.client.submit",
    {
      doc: JSON.stringify(quotation),
    }
  );

  return response.data.message;
}



 // AL WAFD STAFF PAYMENT SERVICES

export async function preparePaymentFromInvoice(invoiceName) {
  const response = await api.post(
    "/method/al_wafd.api.payment.prepare_payment_from_invoice",
    {
      invoice_name: invoiceName
    }
  );

  return response.data.message;
}

export async function saveDraftPayment(values) {
  const response = await api.post(
    "/method/al_wafd.api.payment.save_staff_payment",
    values
  );

  return response.data.message;
}

export async function submitPaymentEntry(name) {
  const response = await api.post(
    "/method/al_wafd.api.payment.submit_staff_payment",
    {
      payment_name: name
    }
  );

  return response.data.message;
}

export async function getStaffPaymentOptions(invoiceName) {
  const response = await api.post(
    "/method/al_wafd.api.payment.get_staff_payment_options",
    {
      invoice_name: invoiceName
    }
  );

  return response.data.message;
}


export async function getInvoicePaymentHistory(invoiceName) {
  const response = await api.post(
    "/method/al_wafd.api.payment.get_invoice_payment_history",
    {
      invoice_name: invoiceName
    }
  );

  return response.data.message;
}

// AL WAFD STAFF PAYMENT RECEIPT

export async function getStaffPaymentReceipt(paymentName) {
  const response = await api.get(
    "/method/al_wafd.api.payment_receipt.download_staff_receipt",
    {
      params: {
        payment_name: paymentName,
      },
      responseType: "blob",
      timeout: 60000,
    }
  );

  const blob = response.data;

  if (
    !(blob instanceof Blob) ||
    !blob.type.includes("application/pdf")
  ) {
    throw new Error("Invalid receipt response.");
  }

  const signature = await blob.slice(0, 5).text();

  if (signature !== "%PDF-") {
    throw new Error("Invalid PDF document.");
  }

  return blob;
}


export async function cancelStaffPayment(paymentName, reason) {
  const response = await api.post(
    "/method/al_wafd.api.payment.cancel_staff_payment",
    {
      payment_name: paymentName,
      reason,
    }
  );

  return response.data.message;
}
