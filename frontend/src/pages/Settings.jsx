import { useEffect, useState } from "react";
import api from "../services/api";
import "./../components/Finance.css";

export default function Settings() {
  const [user, setUser] = useState("");
  const [roles, setRoles] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [versions, setVersions] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const results = await Promise.allSettled([
          api.get("/method/al_wafd.api.auth.get_current_user_roles"),
          api.get("/resource/Company", {
            params: {
              fields: JSON.stringify([
                "name",
                "company_name",
                "country",
                "default_currency",
              ]),
              limit_page_length: 100,
            },
          }),
          api.get("/method/frappe.utils.change_log.get_versions"),
        ]);

        if (!active) return;

        if (results[0].status === "fulfilled") {
          const data = results[0].value.data.message || {};
          setUser(data.user || "");
          setRoles(data.roles || []);
        }

        if (results[1].status === "fulfilled") {
          setCompanies(results[1].value.data.data || []);
        }

        if (results[2].status === "fulfilled") {
          setVersions(Object.values(results[2].value.data.message || {}));
        }

        const failed = results.filter(
          (result) => result.status === "rejected"
        );

        if (failed.length) {
          setError(
            "Some settings could not be loaded. Check your permissions."
          );
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="finance-page">
      <div className="finance-heading">
        <p>AL WAFD / ADMINISTRATION</p>
        <h1>Settings</h1>
      </div>

      {error && <div className="finance-error">{error}</div>}

      {loading ? (
        <p>Loading settings...</p>
      ) : (
        <>
          <div className="finance-card">
            <h2>My Account</h2>

            <div className="finance-detail-grid">
              <div className="finance-detail">
                <span>Logged-in User</span>
                <strong>{user || "—"}</strong>
              </div>

              <div className="finance-detail">
                <span>Assigned Roles</span>
                <strong>{roles.join(", ") || "—"}</strong>
              </div>
            </div>
          </div>

          <div className="finance-card" style={{ marginTop: 20 }}>
            <h2>Agency / Company Profiles</h2>

            <div className="finance-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Country</th>
                    <th>Currency</th>
                  </tr>
                </thead>

                <tbody>
                  {companies.map((company) => (
                    <tr key={company.name}>
                      <td>{company.company_name || company.name}</td>
                      <td>{company.country || "—"}</td>
                      <td>{company.default_currency || "—"}</td>
                    </tr>
                  ))}

                  {!companies.length && (
                    <tr>
                      <td colSpan="3">No accessible companies found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="finance-card" style={{ marginTop: 20 }}>
            <h2>System Versions</h2>
            <div className="finance-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Application</th>
                    <th>Version</th>
                    <th>Branch</th>
                  </tr>
                </thead>
                <tbody>
                  {versions.map((app) => (
                    <tr key={app.title}>
                      <td>{app.title}</td>
                      <td>{app.version || "—"}</td>
                      <td>{app.branch || "—"}</td>
                    </tr>
                  ))}
                  {!versions.length && (
                    <tr>
                      <td colSpan="3">Version information unavailable.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="finance-card" style={{ marginTop: 20 }}>
            <h2>User & Role Management</h2>
            <p>
              User creation, permissions and role assignments are managed
              through Frappe's existing User and Role Permission Manager.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
