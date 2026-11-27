import { BrandName, BrandLogo } from "../context/BrandingContext";
import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Plane,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import {
  getCurrentUser,
  getCurrentUserRoles,
} from "../services/auth";
import "./Login.css";
import ClientOTPLogin from "../components/ClientOTPLogin";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, user } = useAuth();

  const [loginMode, setLoginMode] = useState("staff");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();

    if (loading) return;

    setError("");
    setLoading(true);

    try {
      await login(username.trim(), password);

      const currentUser = await getCurrentUser();

      const roleData = await getCurrentUserRoles();

      const roles = roleData?.roles || [];

      const isStaff =
        currentUser === "Administrator" ||
        ["System Manager", "Travel Manager", "Travel Staff"]
          .some((role) => roles.includes(role));

      const destination = isStaff ? "/" : "/client";

      navigate(destination, { replace: true });
    } catch (err) {
      const message =
        err.response?.data?.message ||
        err.response?.data?._server_messages ||
        err.message ||
        "Unable to sign in. Please try again.";

      setError(
        typeof message === "string" &&
        message.includes("Unable to verify")
          ? "Login session could not be verified."
          : "Unable to sign in. Please check your credentials."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="aw-login">
      <div className="aw-login-glow aw-glow-one" />
      <div className="aw-login-glow aw-glow-two" />

      <div className="aw-login-container">
        <section className="aw-login-brand">
          <div className="aw-brand-logo">
            <BrandLogo fallback={<Plane size={28} strokeWidth={1.7} />} />
            <span><BrandName uppercase /></span>
          </div>

          <div className="aw-brand-content">
            <div className="aw-brand-label">
              TRAVEL MANAGEMENT PLATFORM
            </div>

            <h1>
              Every journey.
              <br />
              <span>One intelligent platform.</span>
            </h1>

            <p>
              Manage travellers, bookings, visas,
              payments and operations through one
              beautifully connected workspace.
            </p>

            <div className="aw-brand-feature">
              <ShieldCheck size={20} />
              <span>Secure enterprise workspace</span>
            </div>
          </div>

          <div className="aw-brand-footer">
            © {new Date().getFullYear()} <BrandName />.
            All rights reserved.
          </div>
        </section>

        <section className="aw-login-form-side">
          <div className="aw-login-card">
            <div className="aw-login-mobile-brand">
              <BrandLogo fallback={<Plane size={25} />} />
              <span><BrandName uppercase /></span>
            </div>

            <div className="aw-login-mode-switch">
              <button
                type="button"
                className={loginMode === "client" ? "active" : ""}
                aria-pressed={loginMode === "client"}
                disabled={loading}
                onClick={() => {
                  setError("");
                  setPassword("");
                  setLoginMode("client");
                }}
              >
                Client Login
              </button>

              <button
                type="button"
                className={loginMode === "staff" ? "active" : ""}
                aria-pressed={loginMode === "staff"}
                disabled={loading}
                onClick={() => {
                  setError("");
                  setLoginMode("staff");
                }}
              >
                Staff Login
              </button>
            </div>

            {loginMode === "client" ? (
              <ClientOTPLogin />
            ) : (
              <>
            <div className="aw-login-heading">
              <span className="aw-login-eyebrow">
                WELCOME BACK
              </span>

              <h2>Sign in to your workspace</h2>

              <p>
                Enter your credentials to continue.
              </p>
            </div>

            <form onSubmit={handleSubmit}>
              <label htmlFor="aw-username">
                Email or Username
              </label>

              <div className="aw-input-wrapper">
                <Mail size={19} />

                <input
                  id="aw-username"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter your username"
                  value={username}
                  onChange={(event) =>
                    setUsername(event.target.value)
                  }
                  required
                />
              </div>

              <label htmlFor="aw-password">
                Password
              </label>

              <div className="aw-input-wrapper">
                <LockKeyhole size={19} />

                <input
                  id="aw-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  required
                />

                <button
                  type="button"
                  className="aw-password-toggle"
                  onClick={() =>
                    setShowPassword(!showPassword)
                  }
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>

              {error && (
                <div className="aw-login-error" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="aw-login-submit"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <LoaderCircle
                      size={19}
                      className="aw-spin"
                    />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign In
                    <ArrowRight size={19} />
                  </>
                )}
              </button>
            </form>
              </>
            )}

            <div className="aw-login-security">
              <ShieldCheck size={16} />
              Protected by secure authentication
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
