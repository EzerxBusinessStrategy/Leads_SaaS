"use client";

import { useState } from "react";

export function InvoiceViewerDialog({
  invoiceNumber,
  html,
  email,
  sending,
  error,
  onEmailChange,
  onSend,
  onDownload,
  onClose,
}: {
  invoiceNumber: string;
  html: string;
  email: string;
  sending: boolean;
  error: string;
  onEmailChange: (value: string) => void;
  onSend: () => void;
  onDownload: () => void;
  onClose: () => void;
}) {
  return (
    <div className="overlay dialog-overlay" role="presentation" onClick={onClose}>
      <section
        className="action-dialog invoice-viewer-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="invoice-viewer-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="panel-heading">
          <div>
            <h2 id="invoice-viewer-title">{invoiceNumber}</h2>
            <p>Review the generated invoice, download it, or send it to an email address.</p>
          </div>
          <button className="quiet-button" type="button" onClick={onClose}>
            Close
          </button>
        </div>
        <iframe
          className="invoice-viewer-frame"
          title={`${invoiceNumber} preview`}
          sandbox=""
          srcDoc={html}
        />
        <div className="invoice-send-row">
          <label className="field-label">
            Send to email
            <input
              type="email"
              value={email}
              onChange={(event) => onEmailChange(event.target.value)}
              placeholder="billing@company.example"
            />
          </label>
          <button className="secondary-button" type="button" onClick={onDownload}>
            Download
          </button>
          <button className="primary-button" type="button" disabled={sending} onClick={onSend}>
            {sending ? "Sending…" : "Send"}
          </button>
        </div>
        {error && (
          <p className="setting-form-error" role="alert">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}

export async function fetchInvoicePreview(invoiceNumber: string) {
  const response = await fetch(`/api/platform/invoices/${encodeURIComponent(invoiceNumber)}`, {
    cache: "no-store",
  });
  if (response.status === 401) {
    window.location.replace("/login");
    throw new Error("Sign-in required.");
  }
  const body: unknown = await response.json();
  if (!response.ok || !body || typeof body !== "object" || !("html" in body) || typeof body.html !== "string") {
    const message =
      body && typeof body === "object" && "message" in body && typeof body.message === "string"
        ? body.message
        : "Invoice preview is unavailable.";
    throw new Error(message);
  }
  const invoice =
    "invoice" in body && body.invoice && typeof body.invoice === "object"
      ? (body.invoice as { adminEmail?: unknown; number?: unknown })
      : {};
  return {
    html: body.html,
    email: typeof invoice.adminEmail === "string" ? invoice.adminEmail : "",
    number: typeof invoice.number === "string" ? invoice.number : invoiceNumber,
  };
}

export async function downloadInvoiceFile(invoiceNumber: string) {
  const response = await fetch(`/api/platform/invoices/${encodeURIComponent(invoiceNumber)}/download`, {
    cache: "no-store",
  });
  if (response.status === 401) {
    window.location.replace("/login");
    throw new Error("Sign-in required.");
  }
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      body && typeof body === "object" && "message" in body && typeof body.message === "string"
        ? body.message
        : "Invoice download is unavailable.";
    throw new Error(message);
  }
  const blob = await response.blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${invoiceNumber}.html`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export async function sendInvoiceEmail(invoiceNumber: string, email: string) {
  const response = await fetch(`/api/platform/invoices/${encodeURIComponent(invoiceNumber)}/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (response.status === 401) {
    window.location.replace("/login");
    throw new Error("Sign-in required.");
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      body && typeof body === "object" && "message" in body && typeof body.message === "string"
        ? body.message
        : "The invoice email could not be sent.";
    throw new Error(message);
  }
}

export function InvoiceRowActions({
  invoiceNumber,
  onView,
  onDownload,
  onSend,
}: {
  invoiceNumber: string;
  onView: (invoiceNumber: string) => void;
  onDownload: (invoiceNumber: string) => void;
  onSend: (invoiceNumber: string) => void;
}) {
  return (
    <div className="invoice-row-actions">
      <button
        className="icon-button"
        type="button"
        aria-label={`View invoice ${invoiceNumber}`}
        title="View invoice"
        onClick={(event) => {
          event.stopPropagation();
          onView(invoiceNumber);
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
      <button
        className="icon-button"
        type="button"
        aria-label={`Download invoice ${invoiceNumber}`}
        title="Download invoice"
        onClick={(event) => {
          event.stopPropagation();
          onDownload(invoiceNumber);
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
        </svg>
      </button>
      <button
        className="icon-button"
        type="button"
        aria-label={`Send invoice ${invoiceNumber}`}
        title="Send invoice"
        onClick={(event) => {
          event.stopPropagation();
          onSend(invoiceNumber);
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      </button>
    </div>
  );
}

export function useInvoiceActions(setToast: (message: string) => void) {
  const [viewer, setViewer] = useState<{ number: string; html: string; email: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const openViewer = async (invoiceNumber: string) => {
    setError("");
    try {
      const preview = await fetchInvoicePreview(invoiceNumber);
      setViewer(preview);
    } catch (loadError: unknown) {
      setToast(loadError instanceof Error ? loadError.message : "Invoice preview is unavailable.");
    }
  };

  const download = async (invoiceNumber: string) => {
    try {
      await downloadInvoiceFile(invoiceNumber);
      setToast("Invoice downloaded.");
    } catch (downloadError: unknown) {
      setToast(downloadError instanceof Error ? downloadError.message : "Invoice download is unavailable.");
    }
  };

  const send = async () => {
    if (!viewer) return;
    setSending(true);
    setError("");
    try {
      await sendInvoiceEmail(viewer.number, viewer.email);
      setToast(`Invoice sent to ${viewer.email}.`);
    } catch (sendError: unknown) {
      setError(sendError instanceof Error ? sendError.message : "The invoice email could not be sent.");
    } finally {
      setSending(false);
    }
  };

  return { viewer, setViewer, sending, error, openViewer, download, send };
}
