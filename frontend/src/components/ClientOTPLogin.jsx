import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Smartphone, ShieldCheck, ArrowRight } from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { requestClientOTP } from "../services/auth";

import "./ClientOTPLogin.css";

export default function ClientOTPLogin() {
  const navigate = useNavigate();
  const { loginWithOTP } = useAuth();

  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState("mobile");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = setTimeout(() => {
      setCooldown((previous) => Math.max(0, previous - 1));
    }, 1000);

    return () => clearTimeout(timer);
  }, [cooldown]);

  async function sendOTP(event) {
    event?.preventDefault();

    if (loading || cooldown > 0) return;

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const result = await requestClientOTP(mobile.trim());

      setStep("otp");
      setOtp("");
      setCooldown(result?.resend_after || 60);

      setMessage(
        "If your number is registered, a verification code will be sent via WhatsApp."
      );
    } catch {
      setError(
        "Unable to request a code. Please check your number or try again later."
      );
    } finally {
      setLoading(false);
    }
  }

  async function verifyOTP(event) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    try {
      await loginWithOTP(mobile.trim(), otp);

      navigate("/client", { replace: true });
    } catch {
      setError(
        "Invalid or expired verification code. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="aw-otp-login">
      <div className="aw-otp-icon">
        {step === "mobile"
          ? <Smartphone size={26} />
          : <ShieldCheck size={26} />}
      </div>

      <h2>
        {step === "mobile"
          ? "Sign in with WhatsApp"
          : "Verify your mobile number"}
      </h2>

      <p>
        {step === "mobile"
          ? "Enter your registered mobile number to access your travel account."
          : `Enter the six-digit verification code for ${mobile}.`}
      </p>

      {error && (
        <div className="aw-otp-error" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="aw-otp-message" role="status">
          {message}
        </div>
      )}

      {step === "mobile" ? (
        <form onSubmit={sendOTP}>
          <label htmlFor="client-mobile">
            Mobile Number
          </label>

          <input
            id="client-mobile"
            type="tel"
            autoComplete="tel"
            placeholder="+966 50 123 4567"
            value={mobile}
            onChange={(event) => setMobile(event.target.value)}
            required
            disabled={loading}
          />

          <small>Include your international country code.</small>

          <button type="submit" disabled={loading || cooldown > 0}>
            {loading
              ? "Sending..."
              : cooldown > 0
                ? `Try again in ${cooldown}s`
                : "Send WhatsApp Code"}
            <ArrowRight size={18} />
          </button>
        </form>
      ) : (
        <form onSubmit={verifyOTP}>
          <label htmlFor="client-otp">
            Verification Code
          </label>

          <input
            id="client-otp"
            className="aw-otp-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="000000"
            value={otp}
            onChange={(event) =>
              setOtp(event.target.value.replace(/\D/g, ""))
            }
            required
            disabled={loading}
          />

          <button
            type="submit"
            disabled={loading || otp.length !== 6}
          >
            {loading ? "Verifying..." : "Verify & Sign In"}
            <ArrowRight size={18} />
          </button>

          <button
            type="button"
            className="aw-otp-link"
            disabled={loading || cooldown > 0}
            onClick={sendOTP}
          >
            {cooldown > 0
              ? `Resend code in ${cooldown}s`
              : "Resend verification code"}
          </button>

          <button
            type="button"
            className="aw-otp-link"
            disabled={loading}
            onClick={() => {
              setStep("mobile");
              setOtp("");
              setMessage("");
              setError("");
            }}
          >
            Change mobile number
          </button>
        </form>
      )}
    </div>
  );
}
