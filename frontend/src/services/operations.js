import api from "./api";

export async function listRecords(doctype, fields, search = "") {
  const filters = search
    ? JSON.stringify([["name", "like", `%${search}%`]])
    : undefined;

  const response = await api.get(
    `/resource/${encodeURIComponent(doctype)}`,
    {
      params: {
        fields: JSON.stringify(fields),
        ...(filters ? { filters } : {}),
        order_by: "modified desc",
        limit_page_length: 100,
      },
    }
  );

  return response.data.data || [];
}

export async function getRecord(doctype, name) {
  const response = await api.get(
    `/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`
  );
  return response.data.data;
}

export async function saveRecord(doctype, values, name = null) {
  const endpoint = `/resource/${encodeURIComponent(doctype)}`;

  const response = name
    ? await api.put(
        `${endpoint}/${encodeURIComponent(name)}`,
        values
      )
    : await api.post(endpoint, values);

  return response.data.data;
}
