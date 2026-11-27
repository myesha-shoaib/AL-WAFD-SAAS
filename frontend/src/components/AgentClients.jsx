import { useEffect, useState } from "react";
import {
  UsersRound,
  Search,
  ArrowRight,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";

import api from "../services/api";
import "./AgentClients.css";
import AgentTravelFile from "./AgentTravelFile";

export default function AgentClients() {
  const [clients, setClients] = useState([]);
  const [total, setTotal] = useState(0);
  const [start, setStart] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const pageLength = 50;

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError("");
    setClients([]);

    api.get("/method/al_wafd.api.agent_customers.my_customers", {
      params: {
        start,
        page_length: pageLength,
      },
    })
      .then(({ data }) => {
        if (!active) return;

        setClients(data.message?.customers || []);
        setTotal(data.message?.total || 0);
      })
      .catch(() => {
        if (active) {
          setError("Unable to retrieve your assigned clients.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [start, refresh]);

  async function openClient(customer) {
    setDetailLoading(true);
    setDetailError("");
    setSelected(null);

    try {
      const { data } = await api.get(
        "/method/al_wafd.api.agent_travel_file.get_customer_file",
        { params: { customer } }
      );

      setSelected(data.message);
    } catch {
      setDetailError("Customer details are unavailable.");
    } finally {
      setDetailLoading(false);
    }
  }

  const filtered = clients.filter((client) =>
    `${client.customer_name} ${client.customer}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <section className="agent-clients">

      <div className="agent-clients-header">
        <div>
          <h2>My Clients</h2>
          <p>Customers assigned to your agency</p>
        </div>

        <button
          className="agent-refresh"
          onClick={() => setRefresh((value) => value + 1)}
          aria-label="Refresh clients"
        >
          <RefreshCw size={17} />
        </button>
      </div>

      <div className="agent-client-search">
        <Search size={18} />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search clients on this page..."
          aria-label="Search clients"
        />
      </div>

      {loading && <p>Loading your clients...</p>}

      {error && <p role="alert">{error}</p>}

      {!loading && !error && total === 0 && (
        <div className="agent-client-empty">
          <UsersRound size={40} />
          <h3>No clients assigned yet</h3>
          <p>
            Your assigned customers will appear here.
            Contact your travel manager for assistance.
          </p>
        </div>
      )}

      {!loading && !error && total > 0 && (
        <>
          <div className="agent-client-table-wrap">
            <table className="agent-client-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Customer ID</th>
                  <th>Assigned On</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filtered.map((client) => (
                  <tr key={client.customer}>
                    <td>
                      <strong>{client.customer_name}</strong>
                    </td>
                    <td>{client.customer}</td>
                    <td>{client.assignment_date}</td>
                    <td>
                      <button
                        className="agent-view-client"
                        disabled={detailLoading}
                        onClick={() => openClient(client.customer)}
                      >
                        View Client
                        <ArrowRight size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filtered.length === 0 && (
              <p>No matching clients on this page.</p>
            )}
          </div>

          <div className="agent-pagination">
            <span>
              {start + 1}–{Math.min(start + pageLength, total)}
              {" "}of {total} clients
            </span>

            <button
              disabled={start === 0}
              onClick={() =>
                setStart(Math.max(0, start - pageLength))
              }
              aria-label="Previous page"
            >
              <ChevronLeft size={18} />
            </button>

            <button
              disabled={start + pageLength >= total}
              onClick={() => setStart(start + pageLength)}
              aria-label="Next page"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </>
      )}

      {detailLoading && <p>Loading customer details...</p>}
      {detailError && <p role="alert">{detailError}</p>}

      {selected && (
        <div className="agent-client-detail">
          <div className="agent-clients-header">
            <div>
              <h3>{selected.customer_name}</h3>
              <p>{selected.customer}</p>
            </div>

            <button
              className="agent-refresh"
              onClick={() => setSelected(null)}
              aria-label="Close customer details"
            >
              <X size={18} />
            </button>
          </div>

          <AgentTravelFile key={selected.customer} data={selected} />
        </div>
      )}

    </section>
  );
}
