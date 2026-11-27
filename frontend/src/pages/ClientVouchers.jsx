import { useEffect, useState } from "react";
import api from "../services/api";
import ClientItinerary from "../components/ClientItinerary";

export default function ClientVouchers() {
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    api.get("/method/al_wafd.api.client_vouchers.my_vouchers")
      .then((response) => {
        if (active) setVouchers(response.data.message || []);
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.message || err.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function downloadVoucher(name) {
    try {
      const response = await api.get(
        "/method/al_wafd.api.client_vouchers.download_voucher",
        {
          params: { voucher_name: name },
          responseType: "blob",
        }
      );

      const blob = new Blob([response.data], {
        type: response.headers["content-type"] || "application/octet-stream",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      const disposition = response.headers["content-disposition"] || "";

      const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      const plain = disposition.match(/filename="?([^";]+)"?/i);

      let filename = plain?.[1]?.trim() || "";

      if (encoded) {
        try {
          filename = decodeURIComponent(encoded[1]);
        } catch {
          // Preserve the plain filename.
        }
      }

      const mime = blob.type.split(";")[0].trim().toLowerCase();

      const extensions = {
        "application/pdf": "pdf",
        "image/png": "png",
        "image/jpeg": "jpg",
        "image/webp": "webp",
      };

      if (!filename) {
        filename = `${name}.${extensions[mime] || "bin"}`;
      }

      link.download = filename.replace(/[\\/:*?"<>|\x00-\x1F]/g, "_");
      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      alert("Unable to download voucher.");
    }
  }

  return (
    <div className="responsive-client-page" style={{ padding: 24 }}>
      <h1>Vouchers &amp; Itinerary</h1>

      <ClientItinerary />

      <h2>My Travel Vouchers</h2>

      {loading ? (
        <p>Loading vouchers...</p>
      ) : error ? (
        <p role="alert" style={{ color: "red" }}>{error}</p>
      ) : vouchers.length === 0 ? (
        <p>No issued vouchers available.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Voucher</th>
                <th>Booking</th>
                <th>Type</th>
                <th>Provider</th>
                <th>Service Date</th>
                <th>File</th>
              </tr>
            </thead>
            <tbody>
              {vouchers.map((voucher) => (
                <tr key={voucher.name}>
                  <td>{voucher.voucher_number || voucher.name}</td>
                  <td>{voucher.travel_booking}</td>
                  <td>{voucher.voucher_type}</td>
                  <td>{voucher.provider || "-"}</td>
                  <td>{voucher.service_date || "-"}</td>
                  <td>
                    <button onClick={() => downloadVoucher(voucher.name)}>
                      Download
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
