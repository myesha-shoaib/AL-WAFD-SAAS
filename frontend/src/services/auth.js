import axios from "axios";
import api from "./api";

export async function login(username, password) {
  const response = await axios.post(
    "/api/method/login",
    {
      usr: username,
      pwd: password,
    },
    {
      withCredentials: true,
      headers: {
        "Content-Type": "application/json",
      },
    }
  );

  return response.data;
}

export async function getCurrentUser() {
  const response = await api.get(
    "/method/frappe.auth.get_logged_user"
  );

  return response.data.message;
}

export async function logout() {
  await api.post("/method/logout");
}

export async function getCurrentUserProfile() {
  const response = await api.get(
    "/method/frappe.client.get_value",
    {
      params: {
        doctype: "User",
        filters: JSON.stringify({
          name: await getCurrentUser(),
        }),
        fieldname: JSON.stringify([
          "full_name",
        ]),
      },
    }
  );

  return response.data.message;
}


export async function getCurrentUserRoles() {
  const response = await api.get(
    "/method/al_wafd.api.auth.get_current_user_roles"
  );

  return response.data.message;
}


export async function requestClientOTP(mobileNumber) {
  const response = await axios.post(
    "/api/method/al_wafd.api.client_otp.request_otp",
    {
      mobile_number: mobileNumber,
    },
    {
      withCredentials: true,
    }
  );

  return response.data.message;
}


export async function verifyClientOTP(mobileNumber, otp) {
  const response = await axios.post(
    "/api/method/al_wafd.api.client_otp.verify_otp",
    {
      mobile_number: mobileNumber,
      otp: otp,
    },
    {
      withCredentials: true,
    }
  );

  return response.data.message;
}
