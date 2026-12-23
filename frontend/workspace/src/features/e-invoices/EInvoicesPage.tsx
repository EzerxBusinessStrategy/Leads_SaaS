"use client";

import Link from "next/link";
import { Fragment, useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { TenantApiError } from "../workspace/tenant-api";
import {
  cancelEInvoice,
  fetchEInvoices,
  type ApiEInvoice,
  type EInvoicePage,
} from "./e-invoice-api";
import {
  activeFilterChips,
  dateRangeError,
  eInvoiceQuery,
  emptyEInvoiceFilters,
  formatInvoiceMoney,
  hasActiveFilters,
  pageSize,
  paymentFilterOptions,
  paymentNote,
  statusFilterOptions,
  type EInvoiceFilterState,
  type PaymentFilter,
  type StatusFilter,
} from "./e-invoice-filters";

type LoadState = { phase: "loading" | "ready" | "error"; data: EInvoicePage | null; message: string };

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

function paymentTone(invoice: ApiEInvoice) {
  if (invoice.status === "Cancelled") return "muted";
  if (invoice.payment.status === "Paid") return "paid";
  if (invoice.payment.overdue) return "overdue";
  return invoice.payment.status === "Partially paid" ? "partial" : "unpaid";
}

function formatDate(value: string | null) {
  if (!value) return "Not provided";
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function EInvoicesPage({ onNotify }: { onNotify: (message: string) => void }) {
  const idPrefix = useId();
  const timezone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const [filters, setFilters] = useState<EInvoiceFilterState>(emptyEInvoiceFilters);
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [state, setState] = useState<LoadState>({ phase: "loading", data: null, message: "" });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<{ code: string; reason: string; busy: boolean; error: string } | null>(null);

  // Search is applied after a short pause so typing a full ID sends one request, not one per key.
  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedSearch(filters.search), 280);
    return () => window.clearTimeout(timer);
  }, [filters.search]);

  const rangeError = dateRangeError(filters.from, filters.to);
  const { status, payment, owner, from, to } = filters;
  const query = useMemo(
    () => eInvoiceQuery({ search: appliedSearch, status, payment, owner, from, to }, page, timezone),
    [appliedSearch, status, payment, owner, from, to, page, timezone],
  );

  useEffect(() => {
    const controller = new AbortController();
    setState((current) => ({ ...current, phase: "loading", message: "" }));
    fetchEInvoices(query, controller.signal)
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
              ? "Your plan or role does not include E-Invoices."
              : error instanceof Error && error.message
                ? error.message
                : "E-invoices could not be loaded.",
        }));
      });
    return () => controller.abort();
  }, [query, reload, page]);

  const data = state.data;
  const owners = data?.filterOptions.owners ?? [];
  const ownerName = (ref: string) => owners.find((item) => item.ref === ref)?.name ?? ref;
  const chips = activeFilterChips(filters, ownerName);
  const update = (patch: Partial<EInvoiceFilterState>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(0);
  };
  const searchFor = (value: string) => update({ search: value });
  const reset = () => {
    setFilters(emptyEInvoiceFilters);
    setAppliedSearch("");
    setPage(0);
  };
  const clearChip = (key: keyof EInvoiceFilterState) => update({ [key]: emptyEInvoiceFilters[key] });

  const total = data?.total ?? 0;
  const firstRow = total === 0 ? 0 : page * pageSize + 1;
  const lastRow = Math.min(total, page * pageSize + (data?.items.length ?? 0));
  const summary = data?.summary;
  const money = (amount: string | undefined) =>
    summary && amount !== undefined
      ? summary.currency || summary.registeredCount === 0
        ? formatInvoiceMoney(amount, summary.currency)
        : "Mixed currencies"
      : "—";

  const submitCancel = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cancelling || cancelling.busy) return;
    const reason = cancelling.reason.trim();
    if (!reason) {
      setCancelling({ ...cancelling, error: "Enter the reason for cancelling this e-invoice." });
      return;
    }
    setCancelling({ ...cancelling, busy: true, error: "" });
    try {
      await cancelEInvoice(cancelling.code, reason);
      onNotify(`E-invoice ${cancelling.code} cancelled`);
      setCancelling(null);
      setReload((value) => value + 1);
    } catch (error) {
      setCancelling((current) =>
        current
          ? {
              ...current,
              busy: false,
              error: error instanceof Error && error.message ? error.message : "The e-invoice could not be cancelled.",
            }
          : current,
      );
    }
  };

  const cards = [
    { key: "registered", label: "Registered", value: summary ? String(summary.registeredCount) : "—", sub: money(summary?.registeredValue), tone: "" },
    { key: "paid", label: "Paid", value: summary ? String(summary.paidCount) : "—", sub: money(summary?.paidValue), tone: "paid" },
    { key: "awaiting", label: "Awaiting payment", value: summary ? String(summary.awaitingCount) : "—", sub: summary ? `${money(summary.outstandingValue)} outstanding` : "—", tone: "partial" },
    { key: "overdue", label: "Overdue", value: summary ? String(summary.overdueCount) : "—", sub: "Past the invoice due date", tone: "overdue" },
    { key: "cancelled", label: "Cancelled", value: summary ? String(summary.cancelledCount) : "—", sub: "Kept for the audit trail", tone: "muted" },
  ];

  return (
    <div className="einv-page">
      <header className="einv-heading">
        <div>
          <p className="eyebrow">OPERATIONS</p>
          <h1>E-Invoices</h1>
          <p>
            Every e-invoice is tied to one issued tax invoice and its lead. Payment status updates by itself
            when payments are recorded against the invoice.
          </p>
        </div>
        <Link className="leads-action-primary" href="/operations/e-invoice/generate" data-tour="einvoice-generate">
          <PlusIcon />
          Generate e-invoice
        </Link>
      </header>

      <section className="einv-summary" aria-label="E-invoice summary" data-tour="einvoice-summary">
        {cards.map((card) => (
          <article className={`einv-card ${card.tone ? `einv-card--${card.tone}` : ""}`} key={card.key}>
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
            <label className="leads-search" data-tour="einvoice-search">
              <SearchIcon />
              <input
                type="search"
                placeholder="Search tax invoice ID, lead ID, e-invoice ID, customer or IRN"
                aria-label="Search e-invoices"
                value={filters.search}
                maxLength={100}
                onChange={(event) => update({ search: event.target.value })}
              />
            </label>
            <button type="button" className="leads-action-secondary" onClick={() => setReload((value) => value + 1)}>
              Refresh
            </button>
          </div>

          <div className="leads-filter-row" data-tour="einvoice-filters">
            <div className="leads-filter-field">
              <span id={`${idPrefix}-payment`}>Payment</span>
              <div className="dashboard-segmented" role="group" aria-labelledby={`${idPrefix}-payment`}>
                {paymentFilterOptions.map((option) => (
                  <button
                    type="button"
                    key={option}
                    aria-pressed={filters.payment === option}
                    onClick={() => update({ payment: option as PaymentFilter })}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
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
            <label className="leads-filter-field">
              <span>Registered by</span>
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
              <span>Registered from</span>
              <input
                className="einv-date"
                type="date"
                value={filters.from}
                max={filters.to || undefined}
                onChange={(event) => update({ from: event.target.value })}
              />
            </label>
            <label className="leads-filter-field">
              <span>Registered to</span>
              <input
                className="einv-date"
                type="date"
                value={filters.to}
                min={filters.from || undefined}
                onChange={(event) => update({ to: event.target.value })}
              />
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
                ? "Loading e-invoices…"
                : `${total} ${total === 1 ? "e-invoice matches" : "e-invoices match"}${chips.length > 0 ? " your filters" : ""}`}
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
          <div className={`einv-table-wrap ${state.phase === "loading" ? "is-refreshing" : ""}`} data-tour="einvoice-table">
            <table className="einv-table">
              <thead>
                <tr>
                  <th scope="col">E-invoice</th>
                  <th scope="col">Tax invoice</th>
                  <th scope="col">Lead</th>
                  <th scope="col">Customer</th>
                  <th scope="col" className="einv-num">
                    Amount
                  </th>
                  <th scope="col">Payment</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {(data?.items ?? []).map((invoice) => {
                  const open = expanded === invoice.code;
                  const detailId = `${idPrefix}-${invoice.code}`;
                  return (
                    <Fragment key={invoice.code}>
                      <tr className={invoice.status === "Cancelled" ? "is-cancelled" : ""}>
                        <td>
                          <button type="button" className="einv-code" title="Show only this e-invoice" onClick={() => searchFor(invoice.code)}>
                            {invoice.code}
                          </button>
                          <small>{formatDate(invoice.createdAt)}</small>
                        </td>
                        <td>
                          <button type="button" className="einv-code" title="Show e-invoices for this tax invoice" onClick={() => searchFor(invoice.taxInvoice.code)}>
                            {invoice.taxInvoice.code}
                          </button>
                          <small>{formatDate(invoice.taxInvoice.date)}</small>
                        </td>
                        <td>
                          <button type="button" className="einv-code" title="Show e-invoices for this lead" onClick={() => searchFor(invoice.lead.code)}>
                            {invoice.lead.code}
                          </button>
                          <small>{invoice.lead.name || invoice.lead.organization || "—"}</small>
                        </td>
                        <td>{invoice.customerName}</td>
                        <td className="einv-num">{formatInvoiceMoney(invoice.taxInvoice.total, invoice.taxInvoice.currency)}</td>
                        <td>
                          <span className={`einv-badge einv-badge--${paymentTone(invoice)}`}>
                            {invoice.status === "Cancelled" ? "Not applicable" : invoice.payment.overdue && invoice.payment.status !== "Partially paid" ? "Overdue" : invoice.payment.status}
                          </span>
                          {invoice.status === "Registered" && invoice.payment.status !== "Paid" && (
                            <small>{formatInvoiceMoney(invoice.payment.outstanding, invoice.taxInvoice.currency)} due</small>
                          )}
                        </td>
                        <td>
                          <span className={`einv-badge einv-badge--${invoice.status === "Registered" ? "registered" : "muted"}`}>
                            {invoice.status}
                          </span>
                        </td>
                        <td className="einv-actions">
                          <button
                            type="button"
                            className="einv-link"
                            aria-expanded={open}
                            aria-controls={detailId}
                            onClick={() => setExpanded(open ? null : invoice.code)}
                          >
                            {open ? "Hide" : "Details"}
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="einv-detail-row">
                          <td colSpan={8} id={detailId}>
                            <dl className="einv-detail">
                              <div>
                                <dt>Payment</dt>
                                <dd>
                                  {invoice.status === "Cancelled"
                                    ? "This e-invoice was cancelled."
                                    : `${paymentNote(invoice.payment)} · ${formatInvoiceMoney(invoice.payment.paid, invoice.taxInvoice.currency)} received`}
                                </dd>
                              </div>
                              <div>
                                <dt>Due date</dt>
                                <dd>{formatDate(invoice.taxInvoice.dueDate)}</dd>
                              </div>
                              <div>
                                <dt>IRN</dt>
                                <dd className="einv-mono">{invoice.irn ?? "Not provided"}</dd>
                              </div>
                              <div>
                                <dt>Acknowledgement</dt>
                                <dd>
                                  {invoice.ackNumber ? `${invoice.ackNumber} · ${formatDate(invoice.ackDate)}` : "Not provided"}
                                </dd>
                              </div>
                              <div>
                                <dt>Lead</dt>
                                <dd>
                                  {[invoice.lead.name, invoice.lead.organization, invoice.lead.email].filter(Boolean).join(" · ") || "—"}
                                </dd>
                              </div>
                              <div>
                                <dt>Registered by</dt>
                                <dd>{invoice.ownerName}</dd>
                              </div>
                              {invoice.notes && (
                                <div>
                                  <dt>Notes</dt>
                                  <dd>{invoice.notes}</dd>
                                </div>
                              )}
                              {invoice.status === "Cancelled" && (
                                <div>
                                  <dt>Cancelled</dt>
                                  <dd>
                                    {formatDate(invoice.cancelledAt)} · {invoice.cancelReason}
                                  </dd>
                                </div>
                              )}
                            </dl>
                            {invoice.status === "Registered" &&
                              (cancelling?.code === invoice.code ? (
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
                                      Keep e-invoice
                                    </button>
                                    <button type="submit" className="einv-danger" disabled={cancelling.busy}>
                                      {cancelling.busy ? "Cancelling…" : "Confirm cancellation"}
                                    </button>
                                  </div>
                                </form>
                              ) : (
                                <button
                                  type="button"
                                  className="einv-danger-link"
                                  onClick={() => setCancelling({ code: invoice.code, reason: "", busy: false, error: "" })}
                                >
                                  Cancel this e-invoice
                                </button>
                              ))}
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
                    <strong>No e-invoices match these filters</strong>
                    <p>Try a different ID or clear the filters.</p>
                    <button type="button" className="leads-action-secondary" onClick={reset}>
                      Clear all filters
                    </button>
                  </>
                ) : (
                  <>
                    <strong>No e-invoices yet</strong>
                    <p>Issue a tax invoice for a lead, then register its e-invoice here.</p>
                    <Link className="leads-action-primary" href="/operations/e-invoice/generate">
                      Generate e-invoice
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {data && total > 0 && (
          <nav className="einv-pager" aria-label="E-invoice pages">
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
