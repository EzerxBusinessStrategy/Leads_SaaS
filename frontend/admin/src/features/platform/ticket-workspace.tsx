"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatIstDateTime, formatSupportStatus } from "./tenant-history";
import {
  parsePlatformTicketDetail,
  ticketCategories,
  ticketSummary,
  type PlatformSupportTicket,
  type PlatformSupportTicketDetail,
  type TicketTenantOption,
} from "./ticket-directory";

export function TicketKpis({ tickets }: { tickets: PlatformSupportTicket[] }) {
  const summary = ticketSummary(tickets);
  return (
    <div className="backup-kpi-grid" aria-label="Support ticket summary">
      <TicketKpi label="Open" value={String(summary.open)} note="Tickets that still need a first response or active work." />
      <TicketKpi label="Waiting" value={String(summary.waiting)} note="Tickets paused until the company replies." />
      <TicketKpi
        label="Unassigned"
        value={String(summary.unassigned)}
        note="Open or waiting tickets without an owner."
        tone={summary.unassigned > 0 ? "warning" : "ready"}
      />
      <TicketKpi
        label="Resolved"
        value={String(summary.resolved)}
        note="Resolved or closed tickets in the current list."
        tone="ready"
      />
    </div>
  );
}

export function TicketCreateDialog({
  tenants,
  onClose,
  onCreated,
}: {
  tenants: TicketTenantOption[];
  onClose: () => void;
  onCreated: (ticketId: string) => void;
}) {
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? "");
  const selected = tenants.find((tenant) => tenant.id === tenantId) ?? null;
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<(typeof ticketCategories)[number]>("Other");
  const [priority, setPriority] = useState<"low" | "normal" | "high">("normal");
  const [requesterName, setRequesterName] = useState(selected?.adminName ?? "");
  const [requesterEmail, setRequesterEmail] = useState(selected?.adminEmail ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!selected) return;
    setRequesterName(selected.adminName);
    setRequesterEmail(selected.adminEmail);
  }, [selected]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  const canSave = Boolean(
    tenants.length && tenantId && subject.trim() && description.trim() && requesterName.trim() && requesterEmail.trim(),
  );

  const submit = async () => {
    if (!canSave || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/platform/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          subject,
          description,
          category,
          priority,
          requesterName,
          requesterEmail,
        }),
      });
      const body: unknown = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const detail = parsePlatformTicketDetail(body);
      if (!response.ok || !detail) {
        throw new Error(messageOf(body, "The ticket could not be created."));
      }
      onCreated(detail.id);
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : "The ticket could not be created.");
      setBusy(false);
    }
  };

  return (
    <div className="overlay dialog-overlay" role="presentation">
      <section className="action-dialog ticket-dialog" role="dialog" aria-modal="true" aria-labelledby="ticket-create-title">
        <h2 id="ticket-create-title">New support ticket</h2>
        <p>Choose the company, describe the request, and save. Tenant business records stay closed.</p>
        {!tenants.length ? (
          <p className="form-error">Create a company before opening a support ticket.</p>
        ) : (
          <>
            <label>
              Company
              <select value={tenantId} onChange={(event) => setTenantId(event.target.value)}>
                {tenants.map((tenant) => (
                  <option key={tenant.id} value={tenant.id}>
                    {tenant.name} · {tenant.tenantCode}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Subject
              <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={160} />
            </label>
            <label>
              Request details
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={2000}
                rows={4}
              />
            </label>
            <div className="ticket-dialog-grid">
              <label>
                Category
                <select value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>
                  {ticketCategories.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Priority
                <select value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)}>
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
              </label>
            </div>
            <div className="ticket-dialog-grid">
              <label>
                Requester
                <input value={requesterName} onChange={(event) => setRequesterName(event.target.value)} maxLength={160} />
              </label>
              <label>
                Requester email
                <input
                  type="email"
                  value={requesterEmail}
                  onChange={(event) => setRequesterEmail(event.target.value)}
                  maxLength={254}
                />
              </label>
            </div>
          </>
        )}
        {error && <p className="form-error">{error}</p>}
        <div className="dialog-foot">
          <button className="quiet-button" type="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="primary-button" type="button" disabled={!canSave || busy} onClick={() => void submit()}>
            {busy ? "Creating…" : "Create ticket"}
          </button>
        </div>
      </section>
    </div>
  );
}

export function TicketLiveDetail({
  ticketId,
}: {
  ticketId: string;
}) {
  const [ticket, setTicket] = useState<PlatformSupportTicketDetail | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setState("loading");
    setError("");
    try {
      const response = await fetch(`/api/platform/tickets/${encodeURIComponent(ticketId)}`, { cache: "no-store" });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const body: unknown = await response.json();
      const detail = parsePlatformTicketDetail(body);
      if (!response.ok || !detail) throw new Error(messageOf(body, "Ticket was not found."));
      setTicket(detail);
      setState("ready");
    } catch (loadError: unknown) {
      setTicket(null);
      setState("error");
      setError(loadError instanceof Error ? loadError.message : "Ticket was not found.");
    }
  };

  useEffect(() => {
    void load();
  }, [ticketId]);

  const update = async (payload: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/platform/tickets/${encodeURIComponent(ticketId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body: unknown = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const detail = parsePlatformTicketDetail(body);
      if (!response.ok || !detail) throw new Error(messageOf(body, "The ticket could not be updated."));
      setTicket(detail);
      setNote("");
    } catch (updateError: unknown) {
      setError(updateError instanceof Error ? updateError.message : "The ticket could not be updated.");
    } finally {
      setBusy(false);
    }
  };

  const nextActions = useMemo(() => {
    if (!ticket) return [];
    if (ticket.status === "closed") return [{ label: "Reopen", status: "open", tone: "primary" as const }];
    if (ticket.status === "resolved") {
      return [
        { label: "Reopen", status: "open", tone: "secondary" as const },
        { label: "Close", status: "closed", tone: "primary" as const },
      ];
    }
    return [
      {
        label: ticket.status === "waiting" ? "Mark open" : "Mark waiting",
        status: ticket.status === "waiting" ? "open" : "waiting",
        tone: "secondary" as const,
      },
      { label: "Close", status: "closed", tone: "secondary" as const },
      { label: "Resolve", status: "resolved", tone: "primary" as const },
    ];
  }, [ticket]);

  if (state === "loading") {
    return (
      <main className="page-content">
        <p className="tenant-module-empty">Loading the support ticket.</p>
      </main>
    );
  }

  if (!ticket) {
    return (
      <main className="page-content">
        <div className="detail-back">
          <Link href="/super-admin/tickets">‹ Support Tickets</Link>
        </div>
        <strong>Ticket unavailable</strong>
        <p>{error || "Ticket was not found."}</p>
      </main>
    );
  }

  const facts = [
    ["Company", ticket.company],
    ["Requester", ticket.requesterName],
    ["Email", ticket.requesterEmail],
    ["Category", ticket.category],
    ["Opened", formatIstDateTime(ticket.createdAt)],
    ["Updated", formatIstDateTime(ticket.updatedAt)],
    ["Closed", ticket.closedAt ? formatIstDateTime(ticket.closedAt) : "—"],
  ] as const;

  return (
    <main className="page-content detail-page ticket-detail-page">
      <div className="detail-back">
        <Link href="/super-admin/tickets">‹ Support Tickets</Link>
        <span>/</span>
        <span>{ticket.id}</span>
      </div>
      <section className="panel ticket-heading-panel">
        <div className="resource-heading">
          <span className="resource-avatar" aria-hidden="true">
            {ticket.id.slice(-2)}
          </span>
          <div className="resource-title">
            <div className="resource-title-meta">
              <span>Support ticket</span>
              <span className={`ticket-status ticket-status-${ticket.status}`}>{formatSupportStatus(ticket.status)}</span>
            </div>
            <h1>{ticket.subject}</h1>
            <p>
              {ticket.id} · {ticket.company} · Tenant ID {ticket.tenantCode}
            </p>
          </div>
          <div className="resource-actions ticket-actions">
            {nextActions.map((action) => (
              <button
                key={action.label}
                className={action.tone === "primary" ? "primary-button" : "secondary-button"}
                type="button"
                disabled={busy}
                aria-busy={busy}
                onClick={() => void update({ status: action.status })}
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      </section>
      {error && (
        <p className="form-error ticket-error" role="alert">
          {error}
        </p>
      )}
      <div className="ticket-detail-grid">
        <section className="panel ticket-request-panel">
          <div className="panel-heading">
            <div>
              <h3>Request</h3>
              <p>Company request details. Tenant business records stay closed.</p>
            </div>
          </div>
          <div className="ticket-request-body">
            <p className="ticket-request-copy">{ticket.description}</p>
            <dl className="ticket-facts">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <div className="ticket-controls">
              <label>
                Priority
                <select
                  value={ticket.priority}
                  disabled={busy}
                  onChange={(event) => void update({ priority: event.target.value })}
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
              </label>
              <label>
                Assignee
                <select
                  value={ticket.assignee === "Unassigned" ? "Unassigned" : "Super Admin"}
                  disabled={busy}
                  onChange={(event) => void update({ assignee: event.target.value })}
                >
                  <option value="Unassigned">Unassigned</option>
                  <option value="Super Admin">Super Admin</option>
                </select>
              </label>
            </div>
            <div className="ticket-composer">
              <label htmlFor="ticket-note">Add a note</label>
              <textarea
                id="ticket-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={400}
                rows={3}
                placeholder="Write a short update for this ticket."
              />
              <div className="ticket-composer-foot">
                <span>{note.trim().length}/400</span>
                <button
                  className="primary-button"
                  type="button"
                  disabled={busy || !note.trim()}
                  onClick={() => void update({ note })}
                >
                  Save note
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function TicketKpi({
  label,
  value,
  note,
  tone = "neutral",
}: {
  label: string;
  value: string;
  note: string;
  tone?: "neutral" | "ready" | "warning";
}) {
  return (
    <article className={`backup-kpi ${tone === "neutral" ? "" : `backup-kpi-${tone}`}`}>
      <span className="backup-kpi-label">{label}</span>
      <strong className="backup-kpi-value">{value}</strong>
      <p className="backup-kpi-note">{note}</p>
    </article>
  );
}

function messageOf(value: unknown, fallback: string) {
  return value && typeof value === "object" && "message" in value && typeof value.message === "string"
    ? value.message
    : fallback;
}
