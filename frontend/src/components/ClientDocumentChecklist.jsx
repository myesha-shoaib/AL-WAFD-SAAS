import { CheckCircle2, AlertTriangle, Clock, Upload } from "lucide-react";
import "./ClientDocumentChecklist.css";

export default function ClientDocumentChecklist({
  requirements = [],
  loading = false,
  error = false,
  onUpload,
}) {
  return (
    <div className="aw-document-checklist">
      <h4>Required Travel Documents</h4>

      {loading ? (
        <p>Checking document requirements...</p>
      ) : error ? (
        <p role="alert">
          Unable to load document requirements.
        </p>
      ) : !requirements.length ? (
        <p>No booking-specific documents requested.</p>
      ) : (
        requirements.map((item) => {
          const verified = item.status === "Verified";
          const pending =
            item.status === "Awaiting Verification";

          const Icon = verified
            ? CheckCircle2
            : pending
            ? Clock
            : AlertTriangle;

          return (
            <div
              key={`${item.booking}:${item.document_type}`}
              className={
                "aw-checklist-row " +
                (verified
                  ? "verified"
                  : pending
                  ? "pending"
                  : "missing")
              }
            >
              <Icon size={19} />

              <div className="aw-checklist-info">
                <strong>{item.document_type}</strong>
                <small>{item.booking}</small>
                <span>{item.status}</span>
              </div>

              {!verified && !pending && (
                item.upload_supported ? (
                  <button
                    type="button"
                    onClick={() =>
                      onUpload(item.document_type)
                    }
                  >
                    <Upload size={15} />
                    Upload
                  </button>
                ) : (
                  <small>Contact travel team</small>
                )
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
