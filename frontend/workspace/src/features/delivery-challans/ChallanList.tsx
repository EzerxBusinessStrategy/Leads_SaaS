"use client";

import { useEffect, useState, type FormEvent } from "react";
import { cancelChallan, fetchChallans, type ApiChallan, type ChallanPage } from "./challan-api";
import { displayDate, financialYearRange, financialYearStart, listQuery, type ChallanListFilters } from "./challan-model";

const pageSize = 25;

type Load = { phase: "loading" | "ready" | "error"; page: ChallanPage | null; message: string };

/** Saved challans from the database: filters run on the server, cancelling frees the dispatched quantity. */
export function ChallanList({
  reloadKey,
  onPrint,
  onChanged,
  onNotify,
}: {
  reloadKey: number;
  onPrint: (challan: ApiChallan) => void;
  onChanged: () => void;
  onNotify: (message: string) => void;
}) {
  const currentYear = financialYearStart(new Date());
  const [filters, setFilters] = useState<ChallanListFilters>(() => ({
    search: "",
    status: "",
    ...financialYearRange(currentYear),
  }));
  const [financialYear, setFinancialYear] = useState(String(currentYear));
  const [applied, setApplied] = useState(filters);
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const [load, setLoad] = useState<Load>({ phase: "loading", page: null, message: "" });
  const [cancelling, setCancelling] = useState<ApiChallan | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setApplied(filters);
      setOffset(0);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [filters]);

  const invalidRange = Boolean(applied.from && applied.to && applied.from > applied.to);
  useEffect(() => {
    if (invalidRange) return;
    const controller = new AbortController();
    setLoad((current) => ({ ...current, phase: "loading", message: "" }));
    fetchChallans(listQuery(applied, offset, pageSize), controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) setLoad({ phase: "ready", page, message: "" });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setLoad((current) => ({
          phase: "error",
          page: current.page,
          message: failure instanceof Error && failure.message ? failure.message : "Delivery challans could not be loaded.",
        }));
      });
    return () => controller.abort();
  }, [applied, offset, retry, reloadKey, invalidRange]);

  const patch = (next: Partial<ChallanListFilters>) => setFilters((current) => ({ ...current, ...next }));
  const clear = () => {
    setFinancialYear(String(currentYear));
    setFilters({ search: "", status: "", ...financialYearRange(currentYear) });
  };

  const confirmCancel = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cancelling || busy) return;
    if (!reason.trim()) {
      setCancelError("Enter the reason for cancelling this challan.");
      return;
    }
    setBusy(true);
    setCancelError("");
    try {
      await cancelChallan(cancelling.code, reason.trim());
      onNotify(`Challan ${cancelling.code} cancelled; its quantities can be dispatched again`);
      setCancelling(null);
      setReason("");
      onChanged();
    } catch (failure) {
      setCancelError(failure instanceof Error && failure.message ? failure.message : "The challan could not be cancelled.");
    } finally {
      setBusy(false);
    }
  };

  const page = load.page;
  const total = page?.total ?? 0;
  const years = Array.from({ length: 8 }, (_, index) => currentYear - index);

  return (
    <section className="panel challan-section challan-list-section" data-tour="challan-list">
      <div className="challan-section-heading">
        <h2>
          All challans <span>({total})</span>
        </h2>
        <div className="challan-list-actions">
          {page && (
            <span className="challan-list-counts">
              {page.summary.createdCount} created · {page.summary.cancelledCount} cancelled
            </span>
          )}
          <button type="button" className="leads-action-secondary" onClick={clear}>
            Clear filters
          </button>
          <button
            type="button"
            className="leads-action-primary"
            onClick={() => {
              document.getElementById("challan-source-picker")?.scrollIntoView({ behavior: "smooth", block: "start" });
              document.getElementById("challan-lead-search")?.focus({ preventScroll: true });
            }}
          >
            + Create challan
          </button>
        </div>
      </div>
      <div className="challan-list-filters">
        <label className="field">
          <span>Search</span>
          <input
            type="search"
            value={filters.search}
            maxLength={100}
            onChange={(event) => patch({ search: event.target.value })}
            placeholder="Challan no., invoice, customer, lead…"
          />
        </label>
        <label className="field">
          <span>Status</span>
          <select value={filters.status} onChange={(event) => patch({ status: event.target.value })}>
            <option value="">All</option>
            <option value="Created">Created</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </label>
        <label className="field">
          <span>Financial year</span>
          <select
            value={financialYear}
            onChange={(event) => {
              const value = event.target.value;
              setFinancialYear(value);
              patch(value ? financialYearRange(Number(value)) : { from: "", to: "" });
            }}
          >
            <option value="">Custom range</option>
            {years.map((year) => (
              <option key={year} value={year}>
                {year}-{year + 1}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Date from</span>
          <input
            type="date"
            value={filters.from}
            onChange={(event) => {
              setFinancialYear("");
              patch({ from: event.target.value });
            }}
          />
        </label>
        <label className="field">
          <span>Date to</span>
          <input
            type="date"
            value={filters.to}
            onChange={(event) => {
              setFinancialYear("");
              patch({ to: event.target.value });
            }}
          />
        </label>
      </div>
      {invalidRange && (
        <p role="alert" className="challan-error">
          The start date must be before the end date.
        </p>
      )}
      {load.phase === "error" && (
        <div className="leads-data-banner" role="alert">
          <span>{load.message}</span>
          <button type="button" onClick={() => setRetry((value) => value + 1)}>
            Try again
          </button>
        </div>
      )}
      <div className="challan-table-wrap">
        <table className="challan-list-table" aria-busy={load.phase === "loading"}>
          <thead>
            <tr>
              <th>Challan number</th>
              <th>Date</th>
              <th>Tax invoice</th>
              <th>Customer</th>
              <th>Dispatch items</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {(page?.items ?? []).map((challan) => (
              <tr key={challan.code}>
                <td>
                  <strong>{challan.code}</strong>
                </td>
                <td>{displayDate(challan.challanDate)}</td>
                <td>{challan.taxInvoice.code}</td>
                <td>
                  {challan.customerName}
                  <br />
                  <small>{challan.lead.code}</small>
                </td>
                <td>
                  {challan.items
                    .map((item) => `${item.name} × ${item.quantity}`)
                    .join(", ")}
                </td>
                <td>
                  <span className={`challan-status ${challan.status === "Cancelled" ? "is-cancelled" : ""}`} title={challan.cancelReason ?? undefined}>
                    {challan.status}
                  </span>
                </td>
                <td className="challan-row-actions">
                  <button type="button" disabled={challan.status === "Cancelled"} onClick={() => onPrint(challan)}>
                    Print / PDF
                  </button>
                  <button
                    type="button"
                    className="challan-remove-item"
                    disabled={challan.status === "Cancelled"}
                    onClick={() => {
                      setCancelling(challan);
                      setReason("");
                      setCancelError("");
                    }}
                  >
                    Cancel
                  </button>
                </td>
              </tr>
            ))}
            {load.phase === "loading" && !page && (
              <tr>
                <td className="challan-empty" colSpan={7}>
                  Loading challans…
                </td>
              </tr>
            )}
            {page && !page.items.length && (
              <tr>
                <td className="challan-empty" colSpan={7}>
                  {applied.search || applied.status || applied.from || applied.to
                    ? "No challans match these filters."
                    : "No challans created yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {page && total > pageSize && (
        <div className="challan-pager">
          <button type="button" className="leads-action-secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))}>
            Previous
          </button>
          <span>
            {offset + 1}–{Math.min(offset + pageSize, total)} of {total}
          </span>
          <button type="button" className="leads-action-secondary" disabled={offset + pageSize >= total} onClick={() => setOffset(offset + pageSize)}>
            Next
          </button>
        </div>
      )}
      {cancelling && (
        <form className="challan-cancel-panel" onSubmit={confirmCancel} role="group" aria-label={`Cancel ${cancelling.code}`}>
          <strong>Cancel {cancelling.code}?</strong>
          <p>The challan stays on record as cancelled, and its quantities become available to dispatch again.</p>
          <label className="field">
            <span>Reason</span>
            <input value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} autoFocus />
          </label>
          {cancelError && (
            <p className="challan-error" role="alert">
              {cancelError}
            </p>
          )}
          <div className="challan-list-actions">
            <button type="button" className="leads-action-secondary" onClick={() => setCancelling(null)} disabled={busy}>
              Keep challan
            </button>
            <button type="submit" className="leads-action-primary" disabled={busy}>
              {busy ? "Cancelling…" : "Cancel challan"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}