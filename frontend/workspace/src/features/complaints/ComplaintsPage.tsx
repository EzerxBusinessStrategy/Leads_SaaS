"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { tenantApi, TenantApiError } from "../workspace/tenant-api";
import {
  complaintAssignees,
  complaintCategories,
  complaintCounts,
  complaintLeadLabel,
  complaintStatusLabel,
  complaintStatusTone,
  complaintStatuses,
  filterComplaints,
  formatComplaintTime,
  sortComplaintsNewest,
} from "./complaint-model";

type Complaint = {
  id: string;
  subject: string;
  description: string;
  category: string;
  status: string;
  complainantName: string;
  complainantEmail: string;
  complainantPhone: string;
  leadCode: string | null;
  leadName: string | null;
  assignee: string;
  resolutionNote: string;
  createdAt: string;
  updatedAt: string;
};

type ComplaintEvent = {
  id: string;
  occurredAt: string;
  actor: string;
  action: string;
  detail: string;
  visibility: "public" | "internal";
};

type ComplaintDetail = Complaint & { events: ComplaintEvent[] };

const pageSize = 10;

export function ComplaintsPage({
  notify,
  intakePath,
  currentUserName,
}: {
  notify: (message: string) => void;
  intakePath: string;
  currentUserName: string;
}) {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [selected, setSelected] = useState<ComplaintDetail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [assignee, setAssignee] = useState("all");
  const [page, setPage] = useState(1);
  const intakeUrl = typeof window === "undefined" ? intakePath : `${window.location.origin}${intakePath}`;

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const body = await tenantApi<{ complaints: Complaint[]; intakePath: string }>("/api/tenant/complaints");
      setComplaints(body.complaints);
      setSelected((current) =>
        current ? (body.complaints.some((complaint) => complaint.id === current.id) ? current : null) : null,
      );
    } catch (loadError) {
      setComplaints([]);
      setError(loadError instanceof Error ? loadError.message : "Complaints could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(
    () =>
      sortComplaintsNewest(
        filterComplaints(complaints, { search, status: "all", category, assignee, currentUserName }),
      ),
    [complaints, search, category, assignee, currentUserName],
  );
  const visible = useMemo(
    () => filterComplaints(filtered, { search: "", status, category: "all" }),
    [filtered, status],
  );
  const counts = complaintCounts(filtered);
  const assignees = useMemo(() => complaintAssignees(complaints), [complaints]);
  const filtersActive = search.trim() !== "" || status !== "all" || category !== "all" || assignee !== "all";
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [search, status, category, assignee]);

  const openComplaint = async (code: string) => {
    try {
      const body = await tenantApi<{ complaint: ComplaintDetail }>(
        `/api/tenant/complaints/${encodeURIComponent(code)}`,
      );
      setSelected(body.complaint);
    } catch (openError) {
      notify(openError instanceof Error ? openError.message : "The complaint could not be opened.");
    }
  };

  const saveUpdate = async (patch: Record<string, string>) => {
    if (!selected) return;
    setBusy(true);
    try {
      const body = await tenantApi<{ complaint: ComplaintDetail }>(
        `/api/tenant/complaints/${encodeURIComponent(selected.id)}`,
        { method: "PATCH", body: patch },
      );
      setSelected(body.complaint);
      await load();
      notify("Complaint updated");
    } catch (updateError) {
      notify(updateError instanceof TenantApiError ? updateError.message : "The complaint could not be updated.");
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
      const body = await tenantApi<{ complaint: ComplaintDetail }>(
        `/api/tenant/complaints/${encodeURIComponent(selected.id)}/replies`,
        { method: "POST", body: { note: String(data.get("note") ?? "") } },
      );
      setSelected(body.complaint);
      event.currentTarget.reset();
      await load();
      notify("Reply sent to the lead");
    } catch (replyError) {
      notify(replyError instanceof TenantApiError ? replyError.message : "The reply could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const update = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const data = new FormData(event.currentTarget);
    await saveUpdate({
      status: String(data.get("status") ?? selected.status),
      assignee: String(data.get("assignee") ?? selected.assignee),
      resolutionNote: String(data.get("resolutionNote") ?? ""),
      note: String(data.get("note") ?? ""),
    });
  };

  const copyLink = () => {
    void navigator.clipboard.writeText(intakeUrl).then(
      () => notify("Lead complaint link copied"),
      () => notify(intakeUrl),
    );
  };

  return (
    <div className="complaints-workspace">
      <section className="complaints-share panel">
        <div>
          <p className="complaints-kicker">Lead intake</p>
          <h2>Share the complaint page with leads</h2>
          <p>Leads do not sign in. They raise and track complaints on this public company link with their lead ID.</p>
          <a className="complaints-intake-url" href={intakePath} target="_blank" rel="noreferrer">
            {intakeUrl}
          </a>
        </div>
        <div className="complaints-share-actions">
          <button className="primary-button" type="button" onClick={copyLink}>
            Copy link
          </button>
          <a className="complaints-secondary-link" href={intakePath} target="_blank" rel="noreferrer">
            Open page
          </a>
          <button type="button" onClick={() => void load()} disabled={loading}>
            Refresh
          </button>
        </div>
      </section>

      <section className="complaints-metrics" aria-label="Complaint queue counts">
        {(
          [
            ["all", "All", counts.all],
            ["open", "Open", counts.open],
            ["in_progress", "In progress", counts.in_progress],
            ["waiting", "Waiting", counts.waiting],
            ["resolved", "Resolved", counts.resolved],
            ["closed", "Closed", counts.closed],
          ] as const
        ).map(([value, label, count]) => (
          <button
            key={value}
            type="button"
            className={status === value ? "active" : ""}
            onClick={() => setStatus(value)}
          >
            <span>{label}</span>
            <strong>{loading || error ? "—" : count}</strong>
          </button>
        ))}
      </section>

      <section className="panel complaints-board">
        <div className="complaints-filters">
          <label className="field">
            <span>Search</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Code, lead, email, or subject"
            />
          </label>
          <label className="field">
            <span>Category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">All categories</option>
              {complaintCategories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Owner</span>
            <select value={assignee} onChange={(event) => setAssignee(event.target.value)}>
              <option value="all">All owners</option>
              <option value="unassigned">Unassigned</option>
              <option value="mine">Assigned to me</option>
              {assignees
                .filter((name) => name !== "Unassigned")
                .map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
            </select>
          </label>
          {filtersActive && (
            <button
              className="complaints-clear-filters"
              type="button"
              onClick={() => {
                setSearch("");
                setStatus("all");
                setCategory("all");
                setAssignee("all");
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        {!loading && !error && (
          <p className="complaints-result-count">
            {visible.length} {visible.length === 1 ? "complaint" : "complaints"}
            {status !== "all" ? ` · ${complaintStatusLabel(status)}` : ""}
          </p>
        )}
        {error && (
          <p className="form-error complaints-banner" role="alert">
            {error}
          </p>
        )}
        <div className={`complaints-split${selected ? " has-detail" : ""}`}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Complaint</th>
                  <th>Lead</th>
                  <th>Status</th>
                  <th>Assignee</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((complaint) => (
                  <tr
                    key={complaint.id}
                    className={selected?.id === complaint.id ? "selected" : ""}
                    tabIndex={0}
                    onClick={() => void openComplaint(complaint.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        void openComplaint(complaint.id);
                      }
                    }}
                  >
                    <td>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          void openComplaint(complaint.id);
                        }}
                      >
                        {complaint.id}
                      </button>
                      <small>{complaint.subject}</small>
                    </td>
                    <td>
                      {complaintLeadLabel(complaint)}
                      <small>{complaint.category}</small>
                    </td>
                    <td>
                      <span className={`status-chip ${complaintStatusTone(complaint.status)}`}>
                        {complaintStatusLabel(complaint.status)}
                      </span>
                    </td>
                    <td>{complaint.assignee}</td>
                    <td>{formatComplaintTime(complaint.updatedAt)}</td>
                  </tr>
                ))}
                {!loading && visible.length === 0 && (
                  <tr>
                    <td colSpan={5}>
                      {error
                        ? "The complaint queue could not be loaded."
                        : complaints.length === 0
                          ? "No lead complaints yet. Share the public link so a lead can raise one."
                          : "No complaints match these filters."}
                    </td>
                  </tr>
                )}
                {loading && (
                  <tr>
                    <td colSpan={5}>Loading lead complaints.</td>
                  </tr>
                )}
              </tbody>
            </table>
            {visible.length > pageSize && (
              <div className="complaints-pagination">
                <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                  Previous
                </button>
                <span>
                  Page {currentPage} of {pageCount}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= pageCount}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </div>

          <aside className="complaints-detail" aria-live="polite">
            {!selected ? (
              <div className="complaints-detail-empty">
                <h3>{error ? "Queue unavailable" : "Select a complaint"}</h3>
                <p>
                  {error
                    ? "Complaint records cannot be opened until the live queue is available."
                    : "Open a complaint to reply to the lead, assign an owner, and track resolution."}
                </p>
              </div>
            ) : (
              <>
                <header>
                  <div>
                    <p className="complaints-kicker">{selected.id}</p>
                    <h3>{selected.subject}</h3>
                  </div>
                  <span className={`status-chip ${complaintStatusTone(selected.status)}`}>
                    {complaintStatusLabel(selected.status)}
                  </span>
                </header>
                <dl className="complaints-meta">
                  <div>
                    <dt>Lead</dt>
                    <dd>{complaintLeadLabel(selected)}</dd>
                  </div>
                  <div>
                    <dt>Contact</dt>
                    <dd>
                      {selected.complainantName}
                      <br />
                      {selected.complainantEmail}
                      {selected.complainantPhone ? (
                        <>
                          <br />
                          {selected.complainantPhone}
                        </>
                      ) : null}
                    </dd>
                  </div>
                  <div>
                    <dt>Category</dt>
                    <dd>{selected.category}</dd>
                  </div>
                  <div>
                    <dt>Opened</dt>
                    <dd>{formatComplaintTime(selected.createdAt)}</dd>
                  </div>
                </dl>
                <p className="complaints-description">{selected.description}</p>
                <ol className="complaints-timeline">
                  {selected.events.map((event) => (
                    <li key={event.id} className={event.visibility === "internal" ? "internal" : ""}>
                      <strong>{event.action}</strong>
                      <span>
                        {event.actor} · {formatComplaintTime(event.occurredAt)}
                        {event.visibility === "internal" ? " · Internal" : ""}
                      </span>
                      <p>{event.detail}</p>
                    </li>
                  ))}
                </ol>
                {selected.status !== "closed" && (
                  <form className="complaints-reply" onSubmit={(event) => void reply(event)}>
                    <label className="field">
                      <span>Reply to the lead</span>
                      <textarea name="note" required maxLength={400} rows={3} />
                    </label>
                    <button className="primary-button" type="submit" disabled={busy}>
                      Send reply
                    </button>
                  </form>
                )}
                <div className="complaints-quick-actions">
                  <button
                    type="button"
                    disabled={busy || selected.assignee === currentUserName}
                    onClick={() => void saveUpdate({ assignee: currentUserName })}
                  >
                    Assign to me
                  </button>
                  <button
                    type="button"
                    disabled={busy || selected.status === "in_progress"}
                    onClick={() => void saveUpdate({ status: "in_progress" })}
                  >
                    Mark in progress
                  </button>
                  <button
                    type="button"
                    disabled={busy || selected.status === "waiting"}
                    onClick={() => void saveUpdate({ status: "waiting" })}
                  >
                    Wait for lead
                  </button>
                  <button
                    type="button"
                    disabled={busy || selected.status === "resolved"}
                    onClick={() => void saveUpdate({ status: "resolved" })}
                  >
                    Resolve
                  </button>
                  <button
                    type="button"
                    disabled={busy || selected.status === "closed"}
                    onClick={() => void saveUpdate({ status: "closed" })}
                  >
                    Close
                  </button>
                </div>
                <form className="settings-form-grid" onSubmit={(event) => void update(event)}>
                  <label className="field">
                    <span>Status</span>
                    <select name="status" defaultValue={selected.status} key={`${selected.id}-${selected.status}`}>
                      {complaintStatuses.map((item) => (
                        <option key={item} value={item}>
                          {complaintStatusLabel(item)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Assignee</span>
                    <input
                      name="assignee"
                      defaultValue={selected.assignee}
                      maxLength={100}
                      key={`${selected.id}-${selected.assignee}`}
                    />
                  </label>
                  <label className="field">
                    <span>Resolution note</span>
                    <textarea
                      name="resolutionNote"
                      defaultValue={selected.resolutionNote}
                      maxLength={2000}
                      rows={3}
                      key={`${selected.id}-${selected.resolutionNote}`}
                    />
                  </label>
                  <label className="field">
                    <span>Internal note</span>
                    <textarea name="note" maxLength={400} rows={2} />
                  </label>
                  <button className="primary-button" type="submit" disabled={busy}>
                    {busy ? "Saving…" : "Save tracking update"}
                  </button>
                </form>
              </>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}
