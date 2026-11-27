import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  X,
  Send,
  MessageCircle,
  Bot,
  UserRound,
  ShieldCheck,
  LoaderCircle,
  ArrowUpRight,
} from "lucide-react";

import { Link } from "react-router-dom";
import api from "../services/api";
import "./AskAlWafd.css";

const suggestions = [
  "What is my booking status?",
  "Has my visa been issued?",
  "How much payment is outstanding?",
  "When does my passport expire?",
  "Which documents are missing?",
  "What is my travel itinerary?",
];

export default function AskAlWafd() {
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState(null);
  const [configLoading, setConfigLoading] = useState(false);
  const [configError, setConfigError] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const bottomRef = useRef(null);
  const busyRef = useRef(false);

  const assistantName = config?.assistant_name || "Ask Al Wafd";
  const maxLength = config?.max_question_length || 1000;

  const supportUrl =
    /^https:\/\/wa\.me\/[1-9]\d{7,14}$/.test(
      config?.support_url || ""
    )
      ? config.support_url
      : null;

  useEffect(() => {
    if (!open) return;

    let active = true;

    setConfigLoading(true);
    setConfigError(false);

    api.get("/method/al_wafd.api.ai_assistant.get_availability")
      .then((response) => {
        if (active) setConfig(response.data.message || {});
      })
      .catch(() => {
        if (active) {
          setConfig(null);
          setConfigError(true);
        }
      })
      .finally(() => {
        if (active) setConfigLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [messages, sending, open]);

  async function ask(value) {
    const text = String(value || "").trim();

    if (
      !text ||
      busyRef.current ||
      !config?.enabled ||
      configLoading ||
      configError ||
      text.length > maxLength
    ) return;

    busyRef.current = true;

    setSending(true);
    setError("");
    setQuestion("");

    setMessages((previous) => [
      ...previous,
      {
        role: "user",
        content: text,
      },
    ]);

    try {
      const response = await api.post(
        "/method/al_wafd.api.ai_assistant.ask",
        { question: text }
      );

      const result = response.data.message || {};

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          paymentUrl:
            result.payment_url === "/client/payments"
              ? "/client/payments"
              : null,
          content:
            result.answer ||
            "Please contact the Al Wafd team for assistance.",
        },
      ]);
    } catch {
      setError(
        "Unable to get an answer. Please try again later or contact our team."
      );
      setQuestion(text);
    } finally {
      busyRef.current = false;
      setSending(false);
    }
  }

  return (
    <div className="aw-ai">

      {!open && (
        <button
          type="button"
          className="aw-ai-launcher"
          onClick={() => setOpen(true)}
          aria-label="Open Ask Al Wafd"
        >
          <Sparkles size={22} />
          <span>Ask Al Wafd</span>
        </button>
      )}

      {open && (
        <section
          className="aw-ai-panel"
          role="region"
          aria-label={assistantName}
        >

          <header className="aw-ai-header">
            <div className="aw-ai-avatar">
              <Sparkles size={24} />
            </div>

            <div className="aw-ai-header-text">
              <h3>{assistantName}</h3>
              <span>Your personal travel assistant</span>
            </div>

            <button
              type="button"
              className="aw-ai-close"
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
            >
              <X size={21} />
            </button>
          </header>

          <div className="aw-ai-security">
            <ShieldCheck size={15} />
            Read-only access to your travel file
          </div>

          <div className="aw-ai-body">

            {messages.length === 0 && (
              <div className="aw-ai-welcome">
                <div className="aw-ai-welcome-icon">
                  <Bot size={32} />
                </div>

                <h3>How can I help you?</h3>

                <p>
                  Ask about your bookings, visas, payments,
                  documents and upcoming travel.
                </p>

                <div className="aw-ai-suggestions">
                  {suggestions.map((item) => (
                    <button
                      type="button"
                      key={item}
                      disabled={
                        !config?.enabled ||
                        configLoading ||
                        sending
                      }
                      onClick={() => ask(item)}
                    >
                      {item}
                      <ArrowUpRight size={14} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div aria-live="polite">
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`aw-ai-message ${message.role}`}
                >
                  <div className="aw-ai-message-avatar">
                    {message.role === "user"
                      ? <UserRound size={17} />
                      : <Bot size={17} />}
                  </div>

                  <div className="aw-ai-bubble">
                    {message.content}

                    {message.role === "assistant" &&
                      message.paymentUrl === "/client/payments" && (
                        <Link
                          to="/client/payments"
                          className="aw-ai-handover"
                          style={{ marginTop: 12 }}
                          onClick={() => setOpen(false)}
                        >
                          View Payments
                          <ArrowUpRight size={14} />
                        </Link>
                      )}
                  </div>
                </div>
              ))}

              {sending && (
                <div className="aw-ai-thinking">
                  <LoaderCircle size={17} />
                  Preparing your answer...
                </div>
              )}
            </div>

            {configLoading && (
              <div className="aw-ai-notice">
                Connecting to assistant...
              </div>
            )}

            {configError && (
              <div className="aw-ai-notice" role="alert">
                Unable to connect to the assistant.
              </div>
            )}

            {!configLoading &&
              !configError &&
              config &&
              !config.enabled && (
                <div className="aw-ai-notice">
                  The AI assistant is currently unavailable.
                  Please contact the Al Wafd team for assistance.
                </div>
              )}

            {error && (
              <div className="aw-ai-notice" role="alert">
                {error}
              </div>
            )}

            <div ref={bottomRef} />

          </div>

          <footer className="aw-ai-footer">

            {supportUrl && (
              <a
                className="aw-ai-handover"
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={17} />
                Talk to our team on WhatsApp
                <ArrowUpRight size={14} />
              </a>
            )}

            <form
              className="aw-ai-input"
              onSubmit={(event) => {
                event.preventDefault();
                ask(question);
              }}
            >
              <input
                type="text"
                value={question}
                maxLength={maxLength}
                placeholder="Ask about your travel..."
                aria-label="Your question"
                disabled={
                  !config?.enabled ||
                  configLoading ||
                  sending
                }
                onChange={(event) =>
                  setQuestion(event.target.value)
                }
              />

              <button
                type="submit"
                aria-label="Send question"
                disabled={
                  !question.trim() ||
                  !config?.enabled ||
                  configLoading ||
                  sending
                }
              >
                <Send size={18} />
              </button>
            </form>

            <p className="aw-ai-disclaimer">
              AI may make mistakes. Relevant travel information is
              processed by our AI provider. Do not share passwords,
              OTPs, identity numbers or bank details.
            </p>

          </footer>
        </section>
      )}
    </div>
  );
}
