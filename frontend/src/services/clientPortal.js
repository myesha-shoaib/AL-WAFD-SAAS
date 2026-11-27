import api from "./api";

export async function getMyFamily() {
  const response = await api.get(
    "/method/al_wafd.api.client_portal.my_family"
  );

  return response.data.message;
}


export async function uploadClientDocument(formData) {
  const response = await api.post(
    "/method/al_wafd.api.client_documents.upload_document",
    formData
  );
  return response.data.message;
}

export async function downloadClientDocument(documentName) {
  const response = await api.get(
    "/method/al_wafd.api.client_documents.download_document",
    {
      params: { document_name: documentName },
      responseType: "blob",
    }
  );
  return response.data;
}

export async function getMyEnquiries() {
  const response = await api.get(
    "/method/al_wafd.api.client_enquiry.my_enquiries"
  );
  return response.data.message;
}

export async function getMyEnquiryDetails(enquiryName) {
  const response = await api.get(
    "/method/al_wafd.api.client_enquiry.get_enquiry_details",
    { params: { enquiry_name: enquiryName } }
  );
  return response.data.message;
}

export async function createClientEnquiry(payload) {
  const response = await api.post(
    "/method/al_wafd.api.client_enquiry.create_enquiry",
    payload
  );
  return response.data.message;
}

export async function getClientQuotation(enquiryName) {
  const response = await api.get(
    "/method/al_wafd.api.client_quotation.my_quotation",
    { params: { enquiry_name: enquiryName } }
  );
  return response.data.message;
}

export async function respondToClientQuotation(enquiryName, response, remarks = "", quotationName) {
  const result = await api.post(
    "/method/al_wafd.api.client_quotation.respond_to_quotation",
    {
      enquiry_name: enquiryName,
      quotation_name: quotationName,
      response,
      remarks,
    }
  );
  return result.data.message;
}


export async function addFamilyMember(payload) {
  const response = await api.post(
    "/method/al_wafd.api.client_portal.add_family_member",
    payload
  );

  return response.data.message;
}


export async function updateFamilyMember(payload) {
  const response = await api.post(
    "/method/al_wafd.api.client_portal.update_family_member",
    payload
  );

  return response.data.message;
}


export async function getFamilyCountries() {
  const response = await api.get(
    "/method/al_wafd.api.client_portal.get_family_countries"
  );

  return response.data.message;
}


export async function markClientQuotationViewed(
  enquiryName,
  quotationName
) {
  const response = await api.post(
    "/method/al_wafd.api.client_quotation.mark_quotation_viewed",
    {
      enquiry_name: enquiryName,
      quotation_name: quotationName,
    }
  );

  return response.data.message;
}
