import { useEffect, useRef, useState } from "react";
import {
  Mic,
  Square,
  Upload,
  AudioLines,
  Trash2,
  Check,
} from "lucide-react";

import api from "../services/api";
import "./AgentVoice.css";

const endpoint = "/method/al_wafd.api.agent_voice.";

export default function AgentVoice({
  customer,
  disabled,
  onTranscript,
}) {
  const [config, setConfig] = useState(null);
  const [audio, setAudio] = useState(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [consent, setConsent] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const inputRef = useRef(null);

  useEffect(() => {
    mountedRef.current = true;

    api.get(endpoint + "get_availability")
      .then(({ data }) => {
        if (mountedRef.current) {
          setConfig(data.message);
        }
      })
      .catch(() => {
        if (mountedRef.current) {
          setError("Unable to load Voice AI configuration.");
        }
      });

    return () => {
      mountedRef.current = false;

      clearInterval(timerRef.current);

      if (
        recorderRef.current &&
        recorderRef.current.state !== "inactive"
      ) {
        recorderRef.current.stop();
      }

      streamRef.current?.getTracks().forEach(
        (track) => track.stop()
      );
    };
  }, []);

  useEffect(() => {
    if (!audio) {
      setAudioUrl("");
      return;
    }

    const url = URL.createObjectURL(audio);

    setAudioUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [audio]);

  function stopRecording() {
    clearInterval(timerRef.current);

    if (
      recorderRef.current &&
      recorderRef.current.state !== "inactive"
    ) {
      recorderRef.current.stop();
    }

    streamRef.current?.getTracks().forEach(
      (track) => track.stop()
    );

    setRecording(false);
  }

  function selectAudio(file) {
    if (!file || !config) return;

    setError("");

    const extension =
      "." + file.name.split(".").pop().toLowerCase();

    if (!config.formats.includes(extension)) {
      setError("Unsupported audio format.");
      return;
    }

    if (file.size > config.max_bytes) {
      setError("Audio exceeds the permitted file size.");
      return;
    }

    setAudio(file);
    setConsent(false);
    setTranscript("");
  }

  async function startRecording() {
    if (
      disabled ||
      recording ||
      starting ||
      loading ||
      !customer
    ) return;

    if (
      !navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder
    ) {
      setError(
        "Microphone recording is unavailable. Use HTTPS or upload an audio file."
      );
      return;
    }

    setStarting(true);
    setError("");
    setAudio(null);
    setTranscript("");
    setConsent(false);
    setSeconds(0);

    try {
      const stream =
        await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });

      if (!mountedRef.current) {
        stream.getTracks().forEach(
          (track) => track.stop()
        );
        return;
      }

      streamRef.current = stream;

      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((type) =>
        MediaRecorder.isTypeSupported(type)
      );

      const recorder = mimeType
        ? new MediaRecorder(stream, {
            mimeType,
            audioBitsPerSecond: 64000,
          })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      const chunks = [];
      let totalBytes = 0;
      let exceeded = false;

      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;

        totalBytes += event.data.size;

        if (totalBytes > config.max_bytes) {
          exceeded = true;

          if (mountedRef.current) {
            stopRecording();
          }

          return;
        }

        chunks.push(event.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach(
          (track) => track.stop()
        );

        if (!mountedRef.current) return;

        setRecording(false);

        if (exceeded) {
          setError("Recording exceeded the file size limit.");
          return;
        }

        const type = recorder.mimeType || "audio/webm";

        const extension = type.includes("mp4")
          ? "m4a"
          : type.includes("ogg")
          ? "ogg"
          : "webm";

        const file = new File(
          chunks,
          `voice-note.${extension}`,
          { type }
        );

        if (file.size) selectAudio(file);
      };

      recorder.onerror = () => {
        if (mountedRef.current) {
          stopRecording();
          setError("Microphone recording failed.");
        }
      };

      recorder.start(500);

      setRecording(true);

      const startedAt = Date.now();

      timerRef.current = setInterval(() => {
        const elapsed = Math.floor(
          (Date.now() - startedAt) / 1000
        );

        setSeconds(elapsed);

        if (elapsed >= config.max_seconds) {
          stopRecording();
        }
      }, 250);

    } catch {
      streamRef.current?.getTracks().forEach(
        (track) => track.stop()
      );

      if (mountedRef.current) {
        setError(
          "Microphone access failed. Check browser permissions."
        );
      }
    } finally {
      if (mountedRef.current) {
        setStarting(false);
      }
    }
  }

  async function transcribe() {
    if (
      busyRef.current ||
      disabled ||
      recording ||
      starting ||
      !audio ||
      !consent ||
      !customer
    ) return;

    busyRef.current = true;

    setLoading(true);
    setError("");
    setTranscript("");

    const body = new FormData();

    body.append("audio", audio);
    body.append("customer", customer);
    body.append("privacy_confirmed", "1");

    try {
      const { data } = await api.post(
        endpoint + "transcribe",
        body,
        { timeout: 120000 }
      );

      if (mountedRef.current) {
        setTranscript(data.message.transcript);
      }

    } catch {
      if (mountedRef.current) {
        setError(
          "Transcription failed. Check the recording and try again."
        );
      }
    } finally {
      busyRef.current = false;

      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }

  const locked =
    disabled || loading || recording || starting;

  return (
    <div className="agent-voice">

      <div className="av-heading">
        <AudioLines size={21} />
        <div>
          <h4>Voice Note Assistant</h4>
          <p>Speak your travel requirements instead of typing.</p>
        </div>
      </div>

      {error && (
        <div className="ae-error" role="alert">
          {error}
        </div>
      )}

      {!config ? (
        <p>Checking voice availability...</p>
      ) : !config.enabled ? (
        <p className="av-notice">
          Voice AI is awaiting administrator activation.
        </p>
      ) : (
        <>
          <div className="av-actions">

            {recording ? (
              <button
                type="button"
                className="av-stop"
                onClick={stopRecording}
              >
                <Square size={16} />
                Stop Recording — {seconds}s
              </button>
            ) : (
              <button
                type="button"
                className="av-primary"
                disabled={locked || !customer}
                onClick={startRecording}
              >
                <Mic size={17} />
                {starting ? "Opening microphone..." : "Record Voice"}
              </button>
            )}

            <button
              type="button"
              className="ae-secondary"
              disabled={locked || !customer}
              onClick={() => inputRef.current?.click()}
            >
              <Upload size={16} />
              Upload Audio
            </button>

            <input
              ref={inputRef}
              type="file"
              accept=".webm,.wav,.mp3,.m4a,.mp4,.ogg,.mpeg"
              hidden
              onChange={(event) => {
                selectAudio(event.target.files?.[0]);
                event.target.value = "";
              }}
            />

          </div>

          <p className="av-limit">
            Maximum {config.max_seconds} seconds ·{" "}
            {Math.round(config.max_bytes / 1048576)} MB
          </p>

          {recording && (
            <div className="av-recording">
              <span />
              Recording in progress — {seconds}s
            </div>
          )}

          {audio && audioUrl && (
            <div className="av-preview">

              <audio controls src={audioUrl} />

              <button
                type="button"
                className="ae-secondary"
                disabled={locked}
                onClick={() => {
                  setAudio(null);
                  setTranscript("");
                  setConsent(false);
                }}
              >
                <Trash2 size={16} />
                Remove
              </button>

            </div>
          )}

          {audio && (
            <>
              <label className="aai-consent">
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={locked}
                  onChange={(event) =>
                    setConsent(event.target.checked)
                  }
                />

                <span>
                  I have reviewed this recording and confirm
                  that it contains no confidential personal
                  information and may be processed by the
                  configured AI provider.
                </span>
              </label>

              <button
                type="button"
                className="av-primary"
                disabled={locked || !consent}
                onClick={transcribe}
              >
                <AudioLines size={16} />
                {loading
                  ? "Transcribing..."
                  : "Generate Transcript"}
              </button>
            </>
          )}

          {transcript && (
            <div className="av-transcript">

              <h4>Review Transcription</h4>

              <textarea
                rows={6}
                value={transcript}
                disabled={locked}
                onChange={(event) =>
                  setTranscript(event.target.value)
                }
              />

              <button
                type="button"
                className="ae-primary"
                disabled={locked || !transcript.trim()}
                onClick={() => {
                  if (window.confirm(
                    "Use this transcript in the AI drafting assistant?"
                  )) {
                    onTranscript(transcript);
                  }
                }}
              >
                <Check size={16} />
                Use Transcript
              </button>

            </div>
          )}

        </>
      )}

    </div>
  );
}
