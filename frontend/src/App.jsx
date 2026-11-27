import Settings from "./pages/Settings";
import SmartAlerts from "./pages/SmartAlerts";
import Reports from "./pages/Reports";
import Quotations from "./pages/Quotations";
import SalesInvoices from "./pages/SalesInvoices";
import Payments from "./pages/Payments";
import TravelEnquiries from "./pages/TravelEnquiries";
import TravelBookings from "./pages/TravelBookings";
import VisaApplications from "./pages/VisaApplications";
import { useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";

import Sidebar from "./components/layout/Sidebar";
import Navbar from "./components/layout/Navbar";
import Dashboard from "./pages/Dashboard";
import Travellers from "./pages/Travellers";
import Documents from "./pages/Documents";
import ModulePage from "./pages/ModulePage";
import Login from "./pages/Login";
import { useAuth } from "./context/AuthContext";

import ClientDashboard from "./pages/ClientDashboard";
import AgentDashboard from "./pages/AgentDashboard";
import ClientAlerts from "./pages/ClientAlerts";
import ClientPayments from "./pages/ClientPayments";
import ClientVouchers from "./pages/ClientVouchers";
import ClientTracking from "./pages/ClientTracking";
import ClientEnquiries from "./pages/ClientEnquiries";
import "./App.css";

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="auth-loading">
        <div className="auth-loading-spinner" />
        <p>Loading your workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        state={{ from: location }}
        replace
      />
    );
  }

  return children;
}

function ClientRoute({ children }) {
  const { user, roles, rolesLoading, loading } = useAuth();

  if (loading || rolesLoading) {
    return <div className="auth-loading">Checking client access...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const staffRoles = [
    "System Manager",
    "Travel Manager",
    "Travel Staff",
  ];

  const isStaff =
    user === "Administrator" ||
    staffRoles.some((role) => roles.includes(role));

  if (isStaff) {
    return <Navigate to="/" replace />;
  }

  if (roles.includes("Agent Portal")) {
    return <Navigate to="/agent" replace />;
  }

  return children;
}

function StaffRoute({ children }) {
  const { user, roles, rolesLoading, loading } = useAuth();

  if (loading || rolesLoading) {
    return <div className="auth-loading">Checking access...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const staffRoles = [
    "System Manager",
    "Travel Manager",
    "Travel Staff",
  ];

  const isStaff =
    user === "Administrator" ||
    staffRoles.some((role) => roles.includes(role));

  if (!isStaff) {
    return (
      <Navigate
        to={roles.includes("Agent Portal") ? "/agent" : "/client"}
        replace
      />
    );
  }

  return children;
}


function AgentRoute({ children }) {
  const { user, roles, rolesLoading, loading } = useAuth();

  if (loading || rolesLoading) {
    return (
      <div className="auth-loading">
        Checking agent access...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const isStaff =
    user === "Administrator" ||
    ["System Manager", "Travel Manager", "Travel Staff"]
      .some((role) => roles.includes(role));

  if (isStaff) {
    return <Navigate to="/" replace />;
  }

  if (!roles.includes("Agent Portal")) {
    return <Navigate to="/client" replace />;
  }

  return children;
}

function Workspace() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        closeMobile={() => setMobileOpen(false)}
      />

      {mobileOpen && (
        <div
          className="mobile-overlay"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className={`app-main ${collapsed ? "collapsed" : ""}`}>
        <Navbar
          toggleSidebar={() => setCollapsed(!collapsed)}
          toggleMobile={() => setMobileOpen(true)}
        />

        <main className="page-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/travellers" element={<Travellers />} />
            <Route path="/documents" element={<Documents />} />
            <Route path="/enquiries" element={<TravelEnquiries />} />
        <Route path="/bookings" element={<TravelBookings />} />
        <Route path="/visas" element={<VisaApplications />} />
        <Route path="/quotations" element={<Quotations />} />
        <Route path="/invoices" element={<SalesInvoices />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/alerts" element={<SmartAlerts />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/:module" element={<ModulePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function LoginRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="auth-loading">
        <div className="auth-loading-spinner" />
        <p>Checking session...</p>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  return <Login />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />

      <Route
        path="/agent"
        element={
          <ProtectedRoute>
            <AgentRoute>
              <AgentDashboard />
            </AgentRoute>
          </ProtectedRoute>
        }
      />

      <Route
        path="/client/tracking"
        element={
          <ProtectedRoute>
            <ClientRoute>
              <ClientTracking />
            </ClientRoute>
          </ProtectedRoute>
        }
      />

      <Route
        path="/client/vouchers"
        element={
          <ProtectedRoute>
            <ClientRoute>
              <ClientVouchers />
            </ClientRoute>
          </ProtectedRoute>
        }
      />

      <Route
        path="/client/payments"
        element={
          <ProtectedRoute>
            <ClientRoute>
              <ClientPayments />
            </ClientRoute>
          </ProtectedRoute>
        }
      />

      <Route
        path="/client/alerts"
        element={
          <ProtectedRoute>
            <ClientRoute>
              <ClientAlerts />
            </ClientRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/client/enquiries"
        element={
          <ProtectedRoute>
            <ClientRoute>
              <ClientEnquiries />
            </ClientRoute>
          </ProtectedRoute>
        }
      />

      <Route
        path="/client"
        element={
          <ProtectedRoute>
            <ClientRoute>
              <ClientDashboard />
            </ClientRoute>
          </ProtectedRoute>
        }
      />

      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <StaffRoute>
              <Workspace />
            </StaffRoute>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}
