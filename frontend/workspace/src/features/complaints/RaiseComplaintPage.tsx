"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  complaintCategories,
  complaintStatusLabel,
  complaintStatusTone,
  complaintStatuses,
  formatComplaintTime,
} from "./complaint-model";

type PublicCompany = { name: string; slug: string };
type PublicComplaint = {
  id: string;
  leadCode: string | null;
  subject: string;
  category: string;
  status: string;
  resolutionNote: string;
  createdAt: string;
  updatedAt: string;
  events: Array<{ id: string; occurredAt: string; actor: string; action: string; detail: string }>;
};

async function publicApi<T>(path: string, options: { method?: "GET" | "POST"; body?: unknown } = {}): Promise<T> {
  const response = await fetch(path, {
    method: options.method ?? "GET",
    cache: "no-store",
    ...(options.body === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(options.body) }),
  });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // The generic message below covers empty or non-JSON error responses.
  }
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
        ? payload.message
        : "The complaint service is unavailable. Try again.";
    throw new Error(message);
  }
  return payload as T;
}

export function RaiseComplaintPage({ slug }: { slug: string }) {
  const [company, setCompany] = useState<PublicCompany | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [createdCode, setCreatedCode] = useState("");
  const [trackedEmail, setTrackedEmail] = useState("");
  const [trackedLeadCode, setTrackedLeadCode] = useState("");
  const [tracked, setTracked] = useState<PublicComplaint | null>(null);
  const [mode, setMode] = useState<"raise" | "track">("raise");
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void publicApi<{ company: PublicCompany }>(`/api/public/complaints/${encodeURIComponent(slug)}`)
      .then((body) => {
        if (!cancelled) setCompany(body.company);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "This complaint page is not available.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "");
    const leadCode = String(data.get("leadCode") ?? "").trim().toUpperCase();
    setBusy(true);
    setError("");
    try {
      const body = await publicApi<{ complaint: { id: string } }>(
        `/api/public/complaints/${encodeURIComponent(slug)}`,
        {
          method: "POST",
          body: {
            name: String(data.get("name") ?? ""),
            email,
            leadCode,
            phone: String(data.get("phone") ?? ""),
            subject: String(data.get("subject") ?? ""),
            description: String(data.get("description") ?? ""),
            category: String(data.get("category") ?? "Other"),
            companyWebsite: String(data.get("companyWebsite") ?? ""),
          },
        },
      );
      setCreatedCode(body.complaint.id);
      setCopiedCode(false);
      setTrackedEmail(email);
      setTrackedLeadCode(leadCode);
      setMode("track");
      form.reset();
      try {
        const trackedBody = await publicApi<{ complaint: PublicComplaint }>(
          `/api/public/complaints/${encodeURIComponent(slug)}/status`,
          { method: "POST", body: { code: body.complaint.id, email, leadCode } },
        );
        setTracked(trackedBody.complaint);
      } catch {
        setTracked(null);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "The complaint could not be submitted.");
    } finally {
      setBusy(false);
    }
  };

  const checkStatus = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "");
    const leadCode = String(data.get("leadCode") ?? trackedLeadCode).trim().toUpperCase();
    setBusy(true);
    setError("");
    try {
      const body = await publicApi<{ complaint: PublicComplaint }>(
        `/api/public/complaints/${encodeURIComponent(slug)}/status`,
        {
          method: "POST",
          body: {
            code: String(data.get("code") ?? createdCode),
            email,
            leadCode,
          },
        },
      );
      setTrackedEmail(email);
      setTrackedLeadCode(leadCode);
      setTracked(body.complaint);
    } catch (statusError) {
      setTracked(null);
      setError(statusError instanceof Error ? statusError.message : "The complaint could not be loaded.");
    } finally {
      setBusy(false);
    }
  };

  const reply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!tracked) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const body = await publicApi<{ complaint: PublicComplaint }>(
        `/api/public/complaints/${encodeURIComponent(slug)}/replies`,
        {
          method: "POST",
          body: {
            code: tracked.id,
            email: trackedEmail,
            leadCode: trackedLeadCode || tracked.leadCode || "",
            note: String(data.get("note") ?? ""),
          },
        },
      );
      setTracked(body.complaint);
      form.reset();
    } catch (replyError) {
      setError(replyError instanceof Error ? replyError.message : "The reply could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const statusIndex = tracked
    ? complaintStatuses.findIndex((status) => status === tracked.status)
    : -1;

  return (
    <main className="raise-complaint-page">
      <header className="raise-complaint-hero">
        <p className="raise-complaint-kicker">Lead support</p>
        <h1>{company ? `${company.name} complaint desk` : "Raise a complaint"}</h1>
        <p>
          Send a complaint or query to the company with your lead ID, then track the reply with that ID, the complaint number, and email.
        </p>
      </header>

      {loading && <p className="raise-complaint-status">Loading the complaint desk.</p>}
      {error && company && (
        <p className="form-error raise-complaint-alert" role="alert">
          {error}
        </p>
      )}
      {createdCode && (
        <p className="raise-complaint-success" role="status">
          Complaint {createdCode} was submitted. Keep this number and your lead ID to check progress.
          <button
            type="button"
            className="raise-complaint-copy"
            onClick={() => {
              void navigator.clipboard.writeText(createdCode).then(
                () => setCopiedCode(true),
                () => setCopiedCode(false),
              );
            }}
          >
            {copiedCode ? "Copied" : "Copy number"}
          </button>
        </p>
      )}

      {!loading && !company && (
        <section className="raise-complaint-card">
          <h2>Complaint desk unavailable</h2>
          <p>{error || "This company page cannot accept or track complaints right now. Try again later."}</p>
        </section>
      )}

      {company && (
        <>
          <div className="raise-complaint-tabs" role="tablist" aria-label="Complaint actions">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "raise"}
              className={mode === "raise" ? "active" : ""}
              onClick={() => setMode("raise")}
            >
              Raise a complaint
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "track"}
              className={mode === "track" ? "active" : ""}
              onClick={() => setMode("track")}
            >
              Track a complaint
            </button>
          </div>

          {mode === "raise" ? (
            <section className="raise-complaint-card">
              <h2>Tell the company what happened</h2>
              <p>Your lead ID is required. Tracking cannot continue without it.</p>
              <form key="raise" className="settings-form-grid" onSubmit={(event) => void submit(event)}>
                <label className="field">
                  <span>Lead ID</span>
                  <input name="leadCode" required maxLength={16} placeholder="LD-000001" autoComplete="off" />
                </label>
                <label className="field">
                  <span>Your name</span>
                  <input name="name" required maxLength={100} autoComplete="name" />
                </label>
                <label className="field">
                  <span>Email</span>
                  <input name="email" type="email" required maxLength={254} autoComplete="email" />
                </label>
                <label className="field">
                  <span>Phone</span>
                  <input name="phone" maxLength={40} autoComplete="tel" />
                </label>
                <label className="field">
                  <span>Category</span>
                  <select name="category" defaultValue="Service">
                    {complaintCategories.map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Subject</span>
                  <input name="subject" required maxLength={160} />
                </label>
                <label className="field full-span">
                  <span>Complaint</span>
                  <textarea name="description" required maxLength={2000} rows={5} />
                </label>
                <label className="raise-complaint-honeypot" aria-hidden="true">
                  <span>Company website</span>
                  <input name="companyWebsite" tabIndex={-1} autoComplete="off" />
                </label>
                <button className="primary-button" type="submit" disabled={busy}>
                  {busy ? "Sending…" : "Submit complaint"}
                </button>
              </form>
            </section>
          ) : (
            <section className="raise-complaint-card">
              <h2>Check progress</h2>
              <p>Enter the lead ID used on the complaint. Tracking is refused without it.</p>
              <form key="track" className="settings-form-grid" onSubmit={(event) => void checkStatus(event)}>
                <label className="field">
                  <span>Lead ID</span>
                  <input
                    name="leadCode"
                    required
                    maxLength={16}
                    defaultValue={trackedLeadCode}
                    placeholder="LD-000001"
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  <span>Complaint number</span>
                  <input name="code" required defaultValue={createdCode} placeholder="CMP-000001" />
                </label>
                <label className="field">
                  <span>Email used on the complaint</span>
                  <input name="email" type="email" required maxLength={254} defaultValue={trackedEmail} />
                </label>
                <button className="primary-button" type="submit" disabled={busy}>
                  Check status
                </button>
              </form>
              {tracked && (
                <article className="raise-complaint-track">
                  <header>
                    <div>
                      <p className="raise-complaint-kicker">
                        {tracked.id}
                        {tracked.leadCode ? ` · ${tracked.leadCode}` : ""}
                      </p>
                      <h3>{tracked.subject}</h3>
                    </div>
                    <span className={`status-chip ${complaintStatusTone(tracked.status)}`}>
                      {complaintStatusLabel(tracked.status)}
                    </span>
                  </header>
                  <ol className="raise-complaint-steps">
                    {complaintStatuses.map((status, index) => (
                      <li
                        key={status}
                        className={
                          tracked.status === "closed"
                            ? "done"
                            : index < statusIndex
                              ? "done"
                              : index === statusIndex
                                ? "current"
                                : ""
                        }
                      >
                        {complaintStatusLabel(status)}
                      </li>
                    ))}
                  </ol>
                  <p>
                    Last updated {formatComplaintTime(tracked.updatedAt)}
                    {tracked.resolutionNote ? ` · ${tracked.resolutionNote}` : ""}
                  </p>
                  <ol className="complaints-timeline">
                    {tracked.events.map((event) => (
                      <li key={event.id}>
                        <strong>{event.action}</strong>
                        <span>
                          {event.actor} · {formatComplaintTime(event.occurredAt)}
                        </span>
                        <p>{event.detail}</p>
                      </li>
                    ))}
                  </ol>
                  {tracked.status !== "closed" && (
                    <form onSubmit={(event) => void reply(event)}>
                      <label className="field">
                        <span>Reply</span>
                        <textarea name="note" required maxLength={400} rows={3} />
                      </label>
                      <button className="primary-button" type="submit" disabled={busy}>
                        Send reply
                      </button>
                    </form>
                  )}
                </article>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
