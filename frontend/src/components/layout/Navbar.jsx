import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Menu,
  Search,
  Bell,
  ChevronDown,
  LogOut,
  UserRound,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";

export default function Navbar({ toggleSidebar, toggleMobile }) {
  const { user, fullName, logout } = useAuth();
  const navigate = useNavigate();

  const [profileOpen, setProfileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const profileRef = useRef(null);

  const username = user || "User";
  const displayName =
    fullName ||
    (username.includes("@")
      ? username.split("@")[0]
      : username);

  const initials = displayName
    .split(/[._\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "U";

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target)
      ) {
        setProfileOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setProfileOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);
    setLogoutError("");

    try {
      await logout();
      setProfileOpen(false);
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
      setLogoutError("Logout failed. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          className="icon-button desktop-menu"
          onClick={toggleSidebar}
          aria-label="Toggle sidebar"
        >
          <Menu size={21} />
        </button>

        <button
          className="icon-button mobile-menu"
          onClick={toggleMobile}
          aria-label="Open menu"
        >
          <Menu size={21} />
        </button>

        <div className="breadcrumb">
          <span>Workspace</span>
          <span className="breadcrumb-divider">/</span>
          <strong>Overview</strong>
        </div>
      </div>

      <div className="topbar-right">
        <div className="search-box">
          <Search size={17} />
          <span>Search workspace...</span>
          <kbd>⌘ K</kbd>
        </div>

        <button
          className="icon-button notification-button"
          aria-label="Notifications"
        >
          <Bell size={20} />
        </button>

        <div className="profile-wrapper" ref={profileRef}>
          <button
            type="button"
            className="profile profile-trigger"
            onClick={() => setProfileOpen(!profileOpen)}
            aria-expanded={profileOpen}
            aria-haspopup="menu"
          >
            <div className="avatar">{initials}</div>

            <div className="profile-details">
              <strong>{displayName}</strong>
              <span>Workspace User</span>
            </div>

            <ChevronDown
              size={15}
              className={profileOpen ? "profile-chevron-open" : ""}
            />
          </button>

          {profileOpen && (
            <div className="profile-dropdown" role="menu">
              <div className="profile-dropdown-header">
                <div className="avatar">{initials}</div>

                <div>
                  <strong>{displayName}</strong>
                  <span>{username}</span>
                </div>
              </div>

              <div className="profile-dropdown-divider" />

              <div className="profile-dropdown-label">
                <UserRound size={16} />
                Signed in to Al Wafd
              </div>

              {logoutError && (
                <div className="profile-logout-error" role="alert">
                  {logoutError}
                </div>
              )}

              <button
                type="button"
                className="profile-logout-button"
                onClick={handleLogout}
                disabled={loggingOut}
                role="menuitem"
              >
                <LogOut size={17} />
                {loggingOut ? "Signing out..." : "Sign Out"}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
