import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  WandSparkles,
  Copy,
  ShieldCheck,
  Check,
} from "lucide-react";

import api from "../services/api";
import "./AgentAI.css";
import AgentVoice from "./AgentVoice";

const endpoint = "/method/al_wafd.api.agent_ai.";

const modes = [
  ["enquiry", "Enquiry Builder"],
  ["quotation", "Quotation Writer"],
  ["follow_up", "Follow-up Writer"],
];

const labels = {
  travel_type: "Travel Type",
  destination_country: "Destination",
  departure_date: "Departure Date",
  return_date: "Return Date",
  number_of_travellers: "Travellers",
  hotel_requirements: "Hotel Requirements",
  special_requirements: "Special Requirements",
};

export default function AgentAI({
  customer,
  disabled,
  onApply,
}) {
  const [config, setConfig] = useState(null);
  const [mode, setMode] = useState("enquiry");
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const busyRef = useRef(false);
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;

    api.get(endpoint + "get_availability")
      .then(({ data }) => {
        if (activeRef.current) {
          setConfig(data.message);
        }
      })
      .catch(() => {
        if (activeRef.current) {
          setError("Unable to load AI configuration.");
        }
      });

    return () => {
      activeRef.current = false;
    };
  }, []);

  async function generate() {
    if (
      busyRef.current ||
      disabled ||
      !customer ||
      !config?.enabled ||
      !confirmed ||
      !notes.trim()
    ) return;

    busyRef.current = true;
    setLoading(true);
    setError("");
    setMessage("");
    setResult(null);

    try {
      const { data } = await api.post(
        endpoint + "generate_draft",
        {
          customer,
          mode,
          notes,
          privacy_confirmed: 1,
        }
      );

      if (activeRef.current) {
        setResult(data.message);
      }
    } catch {
      if (activeRef.current) {
        setError(
          "Unable to generate draft. Check your notes and try again."
        );
      }
    } finally {
      busyRef.current = false;

      if (activeRef.current) {
        setLoading(false);
      }
    }
  }

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(result.draft);
      setMessage("Draft copied.");
    } catch {
      setError("Copy unavailable. Select and copy the text manually.");
    }
  }

  function applyDraft() {
    if (disabled || loading || result?.mode !== "enquiry") {
      return;
    }

    if (!window.confirm(
      "Apply these suggested values to the enquiry form?"
    )) return;

    onApply(result.draft);
    setMessage("Suggestions applied. Review before saving.");
    setResult(null);
  }

  return (
    <div className="agent-ai">

      <div className="aai-heading">
        <div className="aai-icon">
          <Sparkles size={23} />
        </div>

        <div>
          <h3>Al Wafd Agent AI</h3>
          <p>Your intelligent travel drafting assistant</p>
        </div>

        <span className="aai-badge">Human Review</span>
      </div>

      {error && (
        <div className="ae-error" role="alert">{error}</div>
      )}

      {!config ? (
        <p>Checking AI availability...</p>
      ) : !config.enabled ? (
        <div className="aai-notice">
          AI assistant is awaiting administrator activation.
          Manual enquiry creation remains available.
        </div>
      ) : !customer ? (
        <div className="aai-notice">
          Select an assigned customer to begin.
        </div>
      ) : (
        <>
          <div className="aai-modes">
            {modes.map(([key, label]) => (
              <button
                key={key}
                type="button"
                disabled={loading || disabled}
                className={mode === key ? "active" : ""}
                onClick={() => {
                  setMode(key);
                  setResult(null);
                  setMessage("");
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <AgentVoice
            key={customer}
            customer={customer}
            disabled={disabled || loading}
            onTranscript={(text) => {
              if (text.length > config.max_input_length) {
                setError(
                  "Transcript exceeds the AI notes limit. Shorten it in the voice assistant first."
                );
                return;
              }

              if (notes.trim() && !window.confirm(
                "Replace the existing AI notes with this transcript?"
              )) return;

              setMode("enquiry");
              setNotes(text);
              setResult(null);
              setConfirmed(false);
              setMessage("");
              setError("");
            }}
          />

          <textarea
            rows={5}
            value={notes}
            disabled={loading || disabled}
            maxLength={config.max_input_length}
            placeholder={
              mode === "enquiry"
                ? "Example: Umrah for 4 travellers, Saudi Arabia, 10-day trip, hotel near Haram..."
                : "Enter the verified information for your message..."
            }
            onChange={(event) => {
              setNotes(event.target.value);
              setResult(null);
              setConfirmed(false);
              setMessage("");
            }}
          />

          <div className="aai-count">
            {notes.length}/{config.max_input_length}
          </div>

          <label className="aai-consent">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={loading || disabled}
              onChange={(event) =>
                setConfirmed(event.target.checked)
              }
            />

            <span>
              I confirm these notes contain no personal identifiers,
              passport, banking or confidential customer information
              and may be processed by the configured AI provider.
            </span>
          </label>

          <button
            type="button"
            className="aai-generate"
            disabled={
              loading ||
              disabled ||
              !confirmed ||
              !notes.trim()
            }
            onClick={generate}
          >
            <WandSparkles size={17} />
            {loading ? "Preparing Draft..." : "Generate Draft"}
          </button>

          {result && (
            <div className="aai-result">

              <h4><Sparkles size={16} /> AI Suggested Draft</h4>

              {result.mode === "enquiry" ? (
                <>
                  <div className="aai-result-grid">
                    {Object.entries(result.draft).map(
                      ([key, value]) => (
                        <div key={key}>
                          <small>{labels[key] || key}</small>
                          <p>{String(value)}</p>
                        </div>
                      )
                    )}
                  </div>

                  <button
                    type="button"
                    className="ae-primary"
                    disabled={disabled || loading}
                    onClick={applyDraft}
                  >
                    <Check size={16} />
                    Apply to Enquiry
                  </button>
                </>
              ) : (
                <>
                  <textarea
                    rows={8}
                    value={result.draft}
                    disabled={disabled}
                    onChange={(event) =>
                      setResult({
                        ...result,
                        draft: event.target.value,
                      })
                    }
                  />

                  <button
                    type="button"
                    className="ae-secondary"
                    disabled={disabled}
                    onClick={copyDraft}
                  >
                    <Copy size={16} />
                    Copy Message
                  </button>
                </>
              )}

              <p className="aai-disclaimer">
                Review all AI-generated information before use.
              </p>
            </div>
          )}

          {message && (
            <p role="status" className="ae-success">{message}</p>
          )}
        </>
      )}

      <div className="aai-security">
        <ShieldCheck size={16} />
        AI prepares drafts only. Nothing is saved or sent automatically.
      </div>

    </div>
  );
}
