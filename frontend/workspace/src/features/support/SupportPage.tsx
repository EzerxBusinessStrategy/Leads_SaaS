"use client";

import { useEffect, useState, type FormEvent } from "react";
import { tenantApi, TenantApiError } from "../workspace/tenant-api";

type Ticket = {
  id: string;
  subject: string;
  description: string;
  category: string;
  status: string;
  priority: string;
  requesterName: string;
  assignee: string;
  createdAt: string;
  updatedAt: string;
};

type TicketEvent = { id: string; occurredAt: string; actor: string; action: string; detail: string };
type TicketDetail = Ticket & { events: TicketEvent[] };

export function SupportPage({ notify }: { notify: (message: string) => void }) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState<TicketDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [composing, setComposing] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const body = await tenantApi<{ tickets: Ticket[] }>("/api/tenant/support");
      setTickets(body.tickets);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Support tickets could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openTicket = async (code: string) => {
    try {
      const body = await tenantApi<{ ticket: TicketDetail }>(`/api/tenant/support/${encodeURIComponent(code)}`);
      setSelected(body.ticket);
    } catch (openError) {
      notify(openError instanceof Error ? openError.message : "The ticket could not be opened.");
    }
  };

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const body = await tenantApi<{ ticket: TicketDetail }>("/api/tenant/support", {
        method: "POST",
        body: {
          subject: String(data.get("subject") ?? ""),
          description: String(data.get("description") ?? ""),
          category: String(data.get("category") ?? "Other"),
          priority: String(data.get("priority") ?? "normal"),
        },
      });
      setComposing(false);
      setSelected(body.ticket);
      await load();
      notify(`${body.ticket.id} opened`);
    } catch (createError) {
      notify(createError instanceof TenantApiError ? createError.message : "The ticket could not be opened.");
    } finally {
      setBusy(false);
    }
  };

  const reply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const body = await tenantApi<{ ticket: TicketDetail }>(
        `/api/tenant/support/${encodeURIComponent(selected.id)}/replies`,
        { method: "POST", body: { note: String(data.get("note") ?? "") } },
      );
      setSelected(body.ticket);
      event.currentTarget.reset();
      await load();
      notify("Reply saved");
    } catch (replyError) {
      notify(replyError instanceof TenantApiError ? replyError.message : "The reply could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel">
      <div className="records-toolbar">
        <p>{loading ? "Loading tickets from the platform queue." : `${tickets.length} ticket${tickets.length === 1 ? "" : "s"}`}</p>
        <button className="primary-button" type="button" onClick={() => setComposing(true)}>
          Open ticket
        </button>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {composing && (
        <form className="settings-form-grid" onSubmit={(event) => void create(event)}>
          <label className="field">
            <span>Subject</span>
            <input name="subject" required maxLength={160} />
          </label>
          <label className="field">
            <span>Category</span>
            <select name="category" defaultValue="Technical">
              <option>Billing</option>
              <option>Onboarding</option>
              <option>Access</option>
              <option>Technical</option>
              <option>Other</option>
            </select>
          </label>
          <label className="field">
            <span>Priority</span>
            <select name="priority" defaultValue="normal">
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
          </label>
          <label className="field">
            <span>Description</span>
            <textarea name="description" required maxLength={2000} rows={4} />
          </label>
          <div>
            <button className="primary-button" type="submit" disabled={busy}>
              {busy ? "Saving…" : "Submit ticket"}
            </button>
            <button type="button" onClick={() => setComposing(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ticket</th>
              <th>Subject</th>
              <th>Status</th>
              <th>Priority</th>
              <th>Assignee</th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((ticket) => (
              <tr key={ticket.id}>
                <td>
                  <button type="button" onClick={() => void openTicket(ticket.id)}>
                    {ticket.id}
                  </button>
                </td>
                <td>{ticket.subject}</td>
                <td>{ticket.status}</td>
                <td>{ticket.priority}</td>
                <td>{ticket.assignee}</td>
              </tr>
            ))}
            {!loading && tickets.length === 0 && (
              <tr>
                <td colSpan={5}>No tickets yet. Open a ticket to reach platform support.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {selected && (
        <article className="panel">
          <h3>
            {selected.id} · {selected.subject}
          </h3>
          <p>{selected.description}</p>
          <ol>
            {selected.events.map((event) => (
              <li key={event.id}>
                <strong>{event.action}</strong> · {event.actor}: {event.detail}
              </li>
            ))}
          </ol>
          {selected.status !== "closed" && (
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
  );
}
