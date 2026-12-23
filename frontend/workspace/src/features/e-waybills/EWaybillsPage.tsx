"use client";

import Link from "next/link";
import { Fragment, useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";
import { TenantApiError } from "../workspace/tenant-api";
import {
  cancelEWaybill,
  fetchEWaybills,
  updateEWaybillTransport,
  type ApiEWaybill,
  type EWaybillPage,
  type EWaybillTransportValues,
  type TransportMode,
} from "./e-waybill-api";
import {
  activeFilterChips,
  dateRangeError,
  displayStatus,
  eWaybillQuery,
  emptyEWaybillFilters,
  formatEwbNumber,
  hasActiveFilters,
  modeFilterOptions,
  pageSize,
  statusFilterOptions,
  transportError,
  transportModes,
  type EWaybillFilterState,
  type ModeFilter,
  type StatusFilter,
} from "./e-waybill-filters";

type LoadState = { phase: "loading" | "ready" | "error"; data: EWaybillPage | null; message: string };
type Editing = { code: string; values: EWaybillTransportValues; ewbDate: string; busy: boolean; error: string };
type Cancelling = { code: string; reason: string; busy: boolean; error: string };

const badgeTone = { Active: "registered", Expired: "overdue", Cancelled: "muted" } as const;

function SearchIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function formatDate(value: string | null) {
  if (!value) return "Not provided";
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function transportValues(bill: ApiEWaybill): EWaybillTransportValues {
  return {
    transportMode: bill.transportMode,
    vehicleNumber: bill.vehicleNumber ?? "",
    transporterName: bill.transporterName,
    transporterId: bill.transporterId ?? "",
    validUntil: bill.validUntil ?? "",
    notes: bill.notes,
  };
}

export function EWaybillsPage({ onNotify }: { onNotify: (message: string) => void }) {
  const idPrefix = useId();
  const timezone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const [filters, setFilters] = useState<EWaybillFilterState>(emptyEWaybillFilters);
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [state, setState] = useState<LoadState>({ phase: "loading", data: null, message: "" });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [cancelling, setCancelling] = useState<Cancelling | null>(null);

  // Search is applied after a short pause so typing a full number sends one request, not one per key.
  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedSearch(filters.search), 280);
    return () => window.clearTimeout(timer);
  }, [filters.search]);

  const rangeError = dateRangeError(filters.from, filters.to);
  const { status, mode, owner, from, to } = filters;
  const query = useMemo(
    () => eWaybillQuery({ search: appliedSearch, status, mode, owner, from, to }, page, timezone),
    [appliedSearch, status, mode, owner, from, to, page, timezone],
  );

  useEffect(() => {
    const controller = new AbortController();
    setState((current) => ({ ...current, phase: "loading", message: "" }));
    fetchEWaybills(query, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({ phase: "ready", data, message: "" });
        // A filter change can leave the current page past the last result.
        if (data.total > 0 && data.items.length === 0 && page > 0) setPage(0);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState((current) => ({
          phase: "error",
          data: current.data,
          message:
            error instanceof TenantApiError && error.status === 403
              ? "Your plan or role does not include E-Waybills."
              : error instanceof Error && error.message
                ? error.message
                : "E-way bills could not be loaded.",
        }));
      });
    return () => controller.abort();
  }, [query, reload, page]);

  const data = state.data;
  const owners = data?.filterOptions.owners ?? [];
  const ownerName = (ref: string) => owners.find((item) => item.ref === ref)?.name ?? ref;
  const chips = activeFilterChips(filters, ownerName);
  const update = (patch: Partial<EWaybillFilterState>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(0);
  };
  const reset = () => {
    setFilters(emptyEWaybillFilters);
    setAppliedSearch("");
    setPage(0);
  };
  const clearChip = (key: keyof EWaybillFilterState) => update({ [key]: emptyEWaybillFilters[key] });

  const total = data?.total ?? 0;
  const firstRow = total === 0 ? 0 : page * pageSize + 1;
  const lastRow = Math.min(total, page * pageSize + (data?.items.length ?? 0));
  const summary = data?.summary;

  const submitEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing || editing.busy) return;
    const problem = transportError({ ...editing.values, ewbDate: editing.ewbDate });
    if (problem) {
      setEditing({ ...editing, error: problem });
      return;
    }
    setEditing({ ...editing, busy: true, error: "" });
    try {
      await updateEWaybillTransport(editing.code, editing.values);
      onNotify(`E-way bill ${editing.code} updated`);
      setEditing(null);
      setReload((value) => value + 1);
    } catch (error) {
      setEditing((current) =>
        current
          ? { ...current, busy: false, error: error instanceof Error && error.message ? error.message : "The e-way bill could not be saved." }
          : current,
      );
    }
  };

  const submitCancel = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cancelling || cancelling.busy) return;
    const reason = cancelling.reason.trim();
    if (!reason) {
      setCancelling({ ...cancelling, error: "Enter the reason for cancelling this e-way bill." });
      return;
    }
    setCancelling({ ...cancelling, busy: true, error: "" });
    try {
      await cancelEWaybill(cancelling.code, reason);
      onNotify(`E-way bill ${cancelling.code} cancelled`);
      setCancelling(null);
      setReload((value) => value + 1);
    } catch (error) {
      setCancelling((current) =>
        current
          ? { ...current, busy: false, error: error instanceof Error && error.message ? error.message : "The e-way bill could not be cancelled." }
          : current,
      );
    }
  };

  const setEditValue = (patch: Partial<EWaybillTransportValues>) =>
    setEditing((current) => (current ? { ...current, values: { ...current.values, ...patch }, error: "" } : current));

  const cards = [
    { key: "active", label: "Active", value: summary ? String(summary.activeCount) : "—", sub: "Valid and in transit", tone: "paid" },
    { key: "expired", label: "Expired", value: summary ? String(summary.expiredCount) : "—", sub: "Past the valid-until date", tone: "overdue" },
    { key: "novehicle", label: "No vehicle", value: summary ? String(summary.missingVehicleCount) : "—", sub: "Active road bills without a vehicle", tone: "partial" },
    { key: "cancelled", label: "Cancelled", value: summary ? String(summary.cancelledCount) : "—", sub: "Kept for the audit trail", tone: "muted" },
  ];

  return (
    <div className="einv-page">
      <header className="einv-heading">
        <div>
          <p className="eyebrow">OPERATIONS</p>
          <h1>E-Waybills</h1>
          <p>
            Every e-way bill is tied to one issued tax invoice and its lead. Bills past their valid-until date show as
            expired by themselves.
          </p>
        </div>
        <Link className="leads-action-primary" href="/operations/e-waybill/generate" data-tour="ewaybill-generate">
          <PlusIcon />
          Add e-way bill
        </Link>
      </header>

      <section className="einv-summary" aria-label="E-way bill summary" data-tour="ewaybill-summary">
        {cards.map((card) => (
          <article className={`einv-card einv-card--${card.tone}`} key={card.key}>
            <span>{card.label}</span>
            <strong>{card.value}</strong>
            <small>{card.sub}</small>
          </article>
        ))}
      </section>
      <p className="einv-summary-note">Totals follow the search and filters below.</p>

      <section className="panel einv-panel">
        <div className="leads-toolbar">
          <div className="leads-toolbar-top">
            <label className="leads-search" data-tour="ewaybill-search">
              <SearchIcon />
              <input
                type="search"
                placeholder="Search e-way bill number, tax invoice ID, lead ID, customer or vehicle"
                aria-label="Search e-way bills"
                value={filters.search}
                maxLength={100}
                onChange={(event) => update({ search: event.target.value })}
              />
            </label>
            <button type="button" className="leads-action-secondary" onClick={() => setReload((value) => value + 1)}>
              Refresh
            </button>
          </div>

          <div className="leads-filter-row" data-tour="ewaybill-filters">
            <label className="leads-filter-field">
              <span>Status</span>
              <select value={filters.status} onChange={(event) => update({ status: event.target.value as StatusFilter })}>
                {statusFilterOptions.map((option) => (
                  <option key={option} value={option}>
                    {option === "All" ? "All statuses" : option}
                  </option>
                ))}
              </select>
            </label>
            <div className="leads-filter-field">
              <span id={`${idPrefix}-mode`}>Transport mode</span>
              <div className="dashboard-segmented" role="group" aria-labelledby={`${idPrefix}-mode`}>
                {modeFilterOptions.map((option) => (
                  <button type="button" key={option} aria-pressed={filters.mode === option} onClick={() => update({ mode: option as ModeFilter })}>
                    {option}
                  </button>
                ))}
              </div>
            </div>
            <label className="leads-filter-field">
              <span>Added by</span>
              <select value={filters.owner} onChange={(event) => update({ owner: event.target.value })}>
                <option value="">All users</option>
                {owners.map((item) => (
                  <option key={item.ref} value={item.ref}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="leads-filter-field">
              <span>E-way bill date from</span>
              <input className="einv-date" type="date" value={filters.from} max={filters.to || undefined} onChange={(event) => update({ from: event.target.value })} />
            </label>
            <label className="leads-filter-field">
              <span>E-way bill date to</span>
              <input className="einv-date" type="date" value={filters.to} min={filters.from || undefined} onChange={(event) => update({ to: event.target.value })} />
            </label>
          </div>
          {rangeError && (
            <p role="alert" className="einv-inline-error">
              {rangeError}
            </p>
          )}
          <div className="leads-toolbar-foot">
            <p aria-live="polite">
              {state.phase === "loading" && !data
                ? "Loading e-way bills…"
                : `${total} ${total === 1 ? "e-way bill matches" : "e-way bills match"}${chips.length > 0 ? " your filters" : ""}`}
            </p>
            {chips.length > 0 && (
              <ul className="dashboard-filter-chips leads-chips" aria-label="Active filters">
                {chips.map((chip) => (
                  <li key={chip.key}>
                    <span>{chip.label}</span>
                    <button type="button" aria-label={`Remove filter ${chip.label}`} onClick={() => clearChip(chip.key)}>
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="dashboard-filter-clear" disabled={!hasActiveFilters(filters)} onClick={reset}>
              Clear all
            </button>
          </div>
        </div>

        {state.phase === "error" && (
          <div className="leads-data-banner" role="alert">
            <span>{state.message}</span>
            <button type="button" onClick={() => setReload((value) => value + 1)}>
              Try again
            </button>
          </div>
        )}

        {state.phase === "loading" && !data ? (
          <div className="leads-skeleton" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((row) => (
              <span key={row} />
            ))}
          </div>
        ) : (
          <div className={`einv-table-wrap ${state.phase === "loading" ? "is-refreshing" : ""}`} data-tour="ewaybill-table">
            <table className="einv-table">
              <thead>
                <tr>
                  <th scope="col">E-way bill</th>
                  <th scope="col">Tax invoice</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Transport</th>
                  <th scope="col">Valid until</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {(data?.items ?? []).map((bill) => {
                  const open = expanded === bill.code;
                  const detailId = `${idPrefix}-${bill.code}`;
                  const shown = displayStatus(bill);
                  const isEditing = editing?.code === bill.code;
                  return (
                    <Fragment key={bill.code}>
                      <tr className={bill.status === "Cancelled" ? "is-cancelled" : ""}>
                        <td>
                          <button type="button" className="einv-code einv-mono" title="Show only this e-way bill" onClick={() => update({ search: bill.ewbNumber })}>
                            {formatEwbNumber(bill.ewbNumber)}
                          </button>
                          <small>
                            {bill.code} · {formatDate(bill.ewbDate)}
                          </small>
                        </td>
                        <td>
                          <button type="button" className="einv-code" title="Show e-way bills for this tax invoice" onClick={() => update({ search: bill.taxInvoice.code })}>
                            {bill.taxInvoice.code}
                          </button>
                          <small>{formatInvoiceMoney(bill.taxInvoice.total, bill.taxInvoice.currency)}</small>
                        </td>
                        <td>
                          {bill.customerName}
                          <small>{bill.lead.code}</small>
                        </td>
                        <td>
                          {bill.transportMode}
                          <small>{bill.vehicleNumber ?? (bill.status === "Active" ? "No vehicle number" : "—")}</small>
                        </td>
                        <td>{formatDate(bill.validUntil)}</td>
                        <td>
                          <span className={`einv-badge einv-badge--${badgeTone[shown]}`}>{shown}</span>
                        </td>
                        <td className="einv-actions">
                          <button type="button" className="einv-link" aria-expanded={open} aria-controls={detailId} onClick={() => setExpanded(open ? null : bill.code)}>
                            {open ? "Hide" : "Details"}
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="einv-detail-row">
                          <td colSpan={7} id={detailId}>
                            <dl className="einv-detail">
                              <div>
                                <dt>Route</dt>
                                <dd>
                                  {[bill.fromPlace, bill.fromPincode].filter(Boolean).join(" ") || "Not provided"} →{" "}
                                  {[bill.toPlace, bill.toPincode].filter(Boolean).join(" ") || "Not provided"}
                                  {bill.distanceKm !== null ? ` · ${bill.distanceKm} km` : ""}
                                </dd>
                              </div>
                              <div>
                                <dt>Transporter</dt>
                                <dd>{[bill.transporterName, bill.transporterId].filter(Boolean).join(" · ") || "Not provided"}</dd>
                              </div>
                              <div>
                                <dt>Lead</dt>
                                <dd>{[bill.lead.name, bill.lead.organization, bill.lead.email].filter(Boolean).join(" · ") || "—"}</dd>
                              </div>
                              <div>
                                <dt>Added by</dt>
                                <dd>{bill.ownerName}</dd>
                              </div>
                              {bill.notes && (
                                <div>
                                  <dt>Notes</dt>
                                  <dd>{bill.notes}</dd>
                                </div>
                              )}
                              {bill.status === "Cancelled" && (
                                <div>
                                  <dt>Cancelled</dt>
                                  <dd>
                                    {formatDate(bill.cancelledAt)} · {bill.cancelReason}
                                  </dd>
                                </div>
                              )}
                            </dl>
                            {bill.status === "Active" && isEditing && editing && (
                              <form className="einv-cancel" onSubmit={submitEdit}>
                                <div className="einv-fields">
                                  <label className="field">
                                    <span>Transport mode</span>
                                    <select
                                      value={editing.values.transportMode}
                                      onChange={(event) => setEditValue({ transportMode: event.target.value as TransportMode })}
                                    >
                                      {transportModes.map((option) => (
                                        <option key={option} value={option}>
                                          {option}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <label className="field">
                                    <span>Vehicle number</span>
                                    <input value={editing.values.vehicleNumber} maxLength={24} autoComplete="off" onChange={(event) => setEditValue({ vehicleNumber: event.target.value })} />
                                  </label>
                                  <label className="field">
                                    <span>Transporter name</span>
                                    <input value={editing.values.transporterName} maxLength={160} onChange={(event) => setEditValue({ transporterName: event.target.value })} />
                                  </label>
                                  <label className="field">
                                    <span>Transporter ID (GSTIN)</span>
                                    <input value={editing.values.transporterId} maxLength={15} autoComplete="off" onChange={(event) => setEditValue({ transporterId: event.target.value })} />
                                  </label>
                                  <label className="field">
                                    <span>Valid until</span>
                                    <input type="date" value={editing.values.validUntil} min={editing.ewbDate} onChange={(event) => setEditValue({ validUntil: event.target.value })} />
                                  </label>
                                  <label className="field einv-wide">
                                    <span>Notes</span>
                                    <textarea rows={2} maxLength={2000} value={editing.values.notes} onChange={(event) => setEditValue({ notes: event.target.value })} />
                                  </label>
                                </div>
                                {editing.error && (
                                  <p role="alert" className="einv-inline-error">
                                    {editing.error}
                                  </p>
                                )}
                                <div className="einv-cancel-actions">
                                  <button type="button" className="leads-action-secondary" onClick={() => setEditing(null)}>
                                    Discard changes
                                  </button>
                                  <button type="submit" className="leads-action-primary" disabled={editing.busy}>
                                    {editing.busy ? "Saving…" : "Save transport details"}
                                  </button>
                                </div>
                              </form>
                            )}
                            {bill.status === "Active" && cancelling?.code === bill.code && (
                              <form className="einv-cancel" onSubmit={submitCancel}>
                                <label className="field">
                                  <span>Reason for cancelling</span>
                                  <textarea
                                    rows={2}
                                    maxLength={300}
                                    value={cancelling.reason}
                                    autoFocus
                                    onChange={(event) => setCancelling({ ...cancelling, reason: event.target.value })}
                                  />
                                </label>
                                {cancelling.error && (
                                  <p role="alert" className="einv-inline-error">
                                    {cancelling.error}
                                  </p>
                                )}
                                <div className="einv-cancel-actions">
                                  <button type="button" className="leads-action-secondary" onClick={() => setCancelling(null)}>
                                    Keep e-way bill
                                  </button>
                                  <button type="submit" className="einv-danger" disabled={cancelling.busy}>
                                    {cancelling.busy ? "Cancelling…" : "Confirm cancellation"}
                                  </button>
                                </div>
                              </form>
                            )}
                            {bill.status === "Active" && !isEditing && cancelling?.code !== bill.code && (
                              <div className="einv-cancel-actions">
                                <button
                                  type="button"
                                  className="einv-link"
                                  onClick={() => {
                                    setCancelling(null);
                                    setEditing({ code: bill.code, values: transportValues(bill), ewbDate: bill.ewbDate, busy: false, error: "" });
                                  }}
                                >
                                  Update transport details
                                </button>
                                <button
                                  type="button"
                                  className="einv-danger-link"
                                  onClick={() => {
                                    setEditing(null);
                                    setCancelling({ code: bill.code, reason: "", busy: false, error: "" });
                                  }}
                                >
                                  Cancel this e-way bill
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            {data && data.items.length === 0 && (
              <div className="einv-empty">
                {hasActiveFilters(filters) ? (
                  <>
                    <strong>No e-way bills match these filters</strong>
                    <p>Try a different number or clear the filters.</p>
                    <button type="button" className="leads-action-secondary" onClick={reset}>
                      Clear all filters
                    </button>
                  </>
                ) : (
                  <>
                    <strong>No e-way bills yet</strong>
                    <p>Issue a tax invoice for a lead, then add its e-way bill here.</p>
                    <Link className="leads-action-primary" href="/operations/e-waybill/generate">
                      Add e-way bill
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {data && total > 0 && (
          <nav className="einv-pager" aria-label="E-way bill pages">
            <span>
              Showing {firstRow}–{lastRow} of {total}
            </span>
            <div>
              <button type="button" className="leads-action-secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <button type="button" className="leads-action-secondary" disabled={lastRow >= total} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}