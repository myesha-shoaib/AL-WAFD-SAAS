import { BrandName, BrandLogo } from "../../context/BrandingContext";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard, Users, ClipboardList, FileText,
  CalendarCheck, Plane, ShieldCheck, FolderOpen,
  Receipt, CreditCard, Bell, BarChart3, Settings,
  ChevronLeft, ChevronRight
} from "lucide-react";

const menu = [
  { label: "Dashboard", path: "/", icon: LayoutDashboard },
  { label: "Travellers", path: "/travellers", icon: Users },
  { label: "Enquiries", path: "/enquiries", icon: ClipboardList },
  { label: "Quotations", path: "/quotations", icon: FileText },
  { label: "Bookings", path: "/bookings", icon: CalendarCheck },
  { label: "Visa Management", path: "/visas", icon: ShieldCheck },
  { label: "Documents", path: "/documents", icon: FolderOpen },
  { label: "Invoices", path: "/invoices", icon: Receipt },
  { label: "Payments", path: "/payments", icon: CreditCard },
  { label: "Smart Alerts", path: "/alerts", icon: Bell },
  { label: "Reports", path: "/reports", icon: BarChart3 },
  { label: "Settings", path: "/settings", icon: Settings },
];

export default function Sidebar({ collapsed, mobileOpen, closeMobile }) {
  return (
    <aside className={`sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
      <div className="brand">
        <div className="brand-icon"><BrandLogo fallback={<Plane size={22} />} /></div>
        {(!collapsed || mobileOpen) && (
          <div className="brand-text">
            <strong><BrandName uppercase /></strong>
            <span>TRAVEL MANAGEMENT</span>
          </div>
        )}
      </div>

      <div className="sidebar-label">
        {(!collapsed || mobileOpen) && "MAIN MENU"}
      </div>

      <nav className="sidebar-nav">
        {menu.map(({ label, path, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/"}
            title={label}
            onClick={closeMobile}
            className={({ isActive }) =>
              `nav-item ${isActive ? "active" : ""}`
            }
          >
            <Icon size={19} strokeWidth={1.8} />
            {(!collapsed || mobileOpen) && <span>{label}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        {(!collapsed || mobileOpen) && (
          <>
            <strong><BrandName /></strong>
            <span>Management System</span>
          </>
        )}
      </div>
    </aside>
  );
}
