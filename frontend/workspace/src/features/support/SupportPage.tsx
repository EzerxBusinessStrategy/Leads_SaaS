"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { tenantApi, TenantApiError } from "../workspace/tenant-api";
import {
  filterSupportTickets,
  formatSupportTime,
  supportCategories,
  supportCounts,
  supportPriorityLabel,
  supportPriorityTone,
  supportStatusLabel,
  supportStatusTone,
} from "./support-model";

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
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [priority, setPriority] = useState("all");
  const [category, setCategory] = useState("all");
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selected?.id ?? null;

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const body = await tenantApi<{ tickets: Ticket[] }>("/api/tenant/support");
      setTickets(body.tickets);
      const selectedId = selectedIdRef.current;
      if (!selectedId || !body.tickets.some((ticket) => ticket.id === selectedId)) {
        setSelected(null);
        return;
      }
      try {
        const detail = await tenantApi<{ ticket: TicketDetail }>(
          `/api/tenant/support/${encodeURIComponent(selectedId)}`,
        );
        setSelected(detail.ticket);
      } catch {
        setSelected((current) => (current?.id === selectedId ? current : null));
      }
    } catch (loadError) {
      setTickets([]);
      setError(loadError instanceof Error ? loadError.message : "Support tickets could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!selected && !composing) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (composing) {
        setComposing(false);
        return;
      }
      setSelected(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [composing, selected]);

  const counts = supportCounts(tickets);
  const visible = useMemo(
    () => filterSupportTickets(tickets, { search, status, priority, category }),
    [category, priority, search, status, tickets],
  );
  const filtersActive =
    search.trim() !== "" || status !== "all" || priority !== "all" || category !== "all";

  const clearFilters = () => {
    setSearch("");
    setStatus("all");
    setPriority("all");
    setCategory("all");
  };

  const openTicket = async (code: string) => {
    try {
      const body = await tenantApi<{ ticket: TicketDetail }>(`/api/tenant/support/${encodeURIComponent(code)}`);
      setSelected(body.ticket);
      setComposing(false);
    } catch (openError) {
      notify(openError instanceof Error ? openError.message : "The ticket could not be opened.");
    }
  };

  const activateRow = (code: string, event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      void openTicket(code);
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
      selectedIdRef.current = body.ticket.id;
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
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    try {
      const body = await tenantApi<{ ticket: TicketDetail }>(
        `/api/tenant/support/${encodeURIComponent(selected.id)}/replies`,
        { method: "POST", body: { note: String(data.get("note") ?? "") } },
      );
      setSelected(body.ticket);
      form.reset();
      await load();
      notify("Reply saved");
    } catch (replyError) {
      notify(replyError instanceof TenantApiError ? replyError.message : "The reply could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="help-center-workspace">
      <div className="help-center-command">
        <p>
          {loading
            ? "Loading Super Admin tickets."
            : error
              ? "The live queue is unavailable."
              : `${counts.all} ${counts.all === 1 ? "ticket" : "tickets"} on the platform queue`}
        </p>
        <div className="help-center-command-actions">
          <button className="help-center-secondary" type="button" onClick={() => void load()} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          <button
            className="primary-button"
            type="button"
            onClick={() => {
              setComposing(true);
              setSelected(null);
            }}
          >
            Raise complaint or query
          </button>
        </div>
      </div>

      <section className="help-center-metrics" aria-label="Help center queue counts">
        {(
          [
            ["all", "All", counts.all],
            ["open", "Open", counts.open],
            ["waiting", "Waiting", counts.waiting],
            ["resolved", "Resolved", counts.resolved],
            ["closed", "Closed", counts.closed],
          ] as const
        ).map(([value, label, count]) => (
          <button
            key={value}
            type="button"
            className={status === value ? "active" : ""}
            aria-pressed={status === value}
            onClick={() => setStatus(value)}
          >
            <span>{label}</span>
            <strong>{loading || error ? "—" : count}</strong>
          </button>
        ))}
      </section>

      {composing ? (
        <section className="panel help-center-compose" aria-labelledby="help-center-compose-title">
          <div className="help-center-compose-heading">
            <div>
              <p className="help-center-kicker">New request</p>
              <h2 id="help-center-compose-title">Raise a complaint or query</h2>
              <p>Super Admin receives this ticket on the platform queue and can reply here.</p>
            </div>
            <button className="help-center-secondary" type="button" onClick={() => setComposing(false)}>
              Cancel
            </button>
          </div>
          <form className="help-center-compose-grid" onSubmit={(event) => void create(event)}>
            <label className="field help-center-compose-subject">
              <span>Subject</span>
              <input name="subject" required maxLength={160} autoFocus />
            </label>
            <label className="field">
              <span>Category</span>
              <select name="category" defaultValue="Technical">
                {supportCategories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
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
            <label className="field help-center-compose-description">
              <span>Description</span>
              <textarea name="description" required maxLength={2000} rows={5} />
            </label>
            <div className="help-center-form-actions">
              <button className="primary-button" type="submit" disabled={busy}>
                {busy ? "Sending…" : "Send to Super Admin"}
              </button>
              <button className="help-center-secondary" type="button" onClick={() => setComposing(false)}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="panel help-center-board">
        <div className="help-center-toolbar">
          <label className="field">
            <span>Search tickets</span>
            <input
              type="search"
              value={search}
              maxLength={80}
              placeholder="Ticket, subject, or assignee"
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">All categories</option>
              {supportCategories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Priority</span>
            <select value={priority} onChange={(event) => setPriority(event.target.value)}>
              <option value="all">All priorities</option>
              <option value="high">High</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </select>
          </label>
          <div className="help-center-toolbar-actions">
            <button className="help-center-secondary" type="button" onClick={clearFilters} disabled={!filtersActive}>
              Clear filters
            </button>
          </div>
        </div>
        <p className="help-center-result-count">
          {loading
            ? "Loading tickets sent to Super Admin."
            : `${visible.length} matching ${visible.length === 1 ? "ticket" : "tickets"}`}
        </p>
        {error ? (
          <p className="form-error help-center-banner" role="alert">
            {error}
          </p>
        ) : null}
        <div className={`help-center-split${selected ? " has-detail" : ""}`}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((ticket) => (
                  <tr
                    key={ticket.id}
                    className={selected?.id === ticket.id ? "selected" : ""}
                    tabIndex={0}
                    aria-label={`Open ${ticket.id}, ${ticket.subject}`}
                    onClick={() => void openTicket(ticket.id)}
                    onKeyDown={(event) => activateRow(ticket.id, event)}
                  >
                    <td data-label="Ticket">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          void openTicket(ticket.id);
                        }}
                      >
                        {ticket.id}
                      </button>
                      <small>{ticket.subject}</small>
                    </td>
                    <td data-label="Category">{ticket.category}</td>
                    <td data-label="Status">
                      <span className={`status-chip ${supportStatusTone(ticket.status)}`}>
                        {supportStatusLabel(ticket.status)}
                      </span>
                    </td>
                    <td data-label="Priority">
                      <span className={`status-chip ${supportPriorityTone(ticket.priority)}`}>
                        {supportPriorityLabel(ticket.priority)}
                      </span>
                    </td>
                    <td data-label="Updated">{formatSupportTime(ticket.updatedAt)}</td>
                  </tr>
                ))}
                {loading ? (
                  <tr>
                    <td colSpan={5}>Loading help center tickets.</td>
                  </tr>
                ) : null}
                {!loading && visible.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      {error
                        ? "The help center queue could not be loaded."
                        : tickets.length === 0
                          ? "No tickets yet. Raise a complaint or query to reach Super Admin."
                          : "No tickets match these filters."}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <aside className="help-center-detail" aria-live="polite">
            {!selected ? (
              <div className="help-center-detail-empty">
                <h3>{error ? "Queue unavailable" : "Select a ticket"}</h3>
                <p>
                  {error
                    ? "Ticket history cannot be opened until the live queue is available."
                    : "Open a ticket to read Super Admin replies and continue the conversation."}
                </p>
              </div>
            ) : (
              <>
                <header>
                  <div>
                    <p className="help-center-kicker">{selected.id}</p>
                    <h3>{selected.subject}</h3>
                  </div>
                  <div className="help-center-detail-status">
                    <span className={`status-chip ${supportStatusTone(selected.status)}`}>
                      {supportStatusLabel(selected.status)}
                    </span>
                    <button className="help-center-secondary" type="button" onClick={() => setSelected(null)}>
                      Close
                    </button>
                  </div>
                </header>
                <dl className="help-center-meta">
                  <div>
                    <dt>Requester</dt>
                    <dd>{selected.requesterName}</dd>
                  </div>
                  <div>
                    <dt>Assignee</dt>
                    <dd>{selected.assignee}</dd>
                  </div>
                  <div>
                    <dt>Category</dt>
                    <dd>{selected.category}</dd>
                  </div>
                  <div>
                    <dt>Priority</dt>
                    <dd>{supportPriorityLabel(selected.priority)}</dd>
                  </div>
                  <div>
                    <dt>Opened</dt>
                    <dd>{formatSupportTime(selected.createdAt)}</dd>
                  </div>
                  <div>
                    <dt>Updated</dt>
                    <dd>{formatSupportTime(selected.updatedAt)}</dd>
                  </div>
                </dl>
                <p className="help-center-description">{selected.description}</p>
                <ol className="help-center-timeline">
                  {selected.events.map((event) => (
                    <li key={event.id}>
                      <strong>{event.action}</strong>
                      <span>
                        {event.actor} · {formatSupportTime(event.occurredAt)}
                      </span>
                      <p>{event.detail}</p>
                    </li>
                  ))}
                </ol>
                {selected.status !== "closed" ? (
                  <form className="help-center-reply" onSubmit={(event) => void reply(event)}>
                    <label className="field">
                      <span>Reply to Super Admin</span>
                      <textarea name="note" required maxLength={400} rows={3} />
                    </label>
                    <button className="primary-button" type="submit" disabled={busy}>
                      {busy ? "Sending…" : "Send reply"}
                    </button>
                  </form>
                ) : (
                  <p className="help-center-closed">This ticket is closed. Super Admin can reopen it from the platform queue.</p>
                )}
              </>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}
