"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@crms/ui";
import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";
import { fetchOrders, type ApiOrder, type OrderPage } from "./order-tracking-api";
import {
  activeFilters,
  displayDate,
  displayDateTime,
  emptyFilters,
  expectedCompletion,
  filterProblem,
  isStageDelayed,
  listQuery,
  nextStage,
  ordersToCsv,
  readyForTaxInvoice,
  sortOptions,
  stageFilterStatuses,
  delayOptions,
  orderStatusOptions,
  type OrderListFilters,
  type SortField,
} from "./order-tracking-model";

const pageSize = 25;
const exportPageSize = 100;
const exportLimit = 5000;

type Load = { phase: "loading" | "ready" | "error"; page: OrderPage | null; message: string };

const slug = (value: string) => value.toLowerCase().replaceAll(" ", "-");
const stageGlyph = (status: ApiOrder["stages"][number]["status"]) =>
  status === "Completed" ? "✓" : status === "In Progress" ? "●" : status === "Skipped" ? "–" : "○";

function downloadCsv(content: string, filename: string) {
  const url = URL.createObjectURL(new Blob([`\ufeff${content}`], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Orders from the database: every filter, sort and page runs on the server, so totals are always the real ones. */
export function OrderList({
  reloadKey,
  canWrite,
  onOpen,
  onUpdateNext,
  onCreate,
  onNotify,
}: {
  reloadKey: number;
  canWrite: boolean;
  onOpen: (code: string) => void;
  onUpdateNext: (order: ApiOrder) => void;
  onCreate: () => void;
  onNotify: (message: string) => void;
}) {
  const [filters, setFilters] = useState<OrderListFilters>(emptyFilters);
  const [applied, setApplied] = useState<OrderListFilters>(emptyFilters);
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const [load, setLoad] = useState<Load>({ phase: "loading", page: null, message: "" });
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setApplied(filters);
      setOffset(0);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [filters]);

  const problem = filterProblem(applied);
  useEffect(() => {
    if (problem) return;
    const controller = new AbortController();
    setLoad((current) => ({ ...current, phase: "loading", message: "" }));
    fetchOrders(listQuery(applied, offset, pageSize), controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) setLoad({ phase: "ready", page, message: "" });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setLoad((current) => ({
          phase: "error",
          page: current.page,
          message: failure instanceof Error && failure.message ? failure.message : "Orders could not be loaded.",
        }));
      });
    return () => controller.abort();
  }, [applied, offset, retry, reloadKey, problem]);

  const patch = (next: Partial<OrderListFilters>) => setFilters((current) => ({ ...current, ...next }));
  const clear = () => setFilters(emptyFilters);
  const sortBy = (field: SortField) =>
    setFilters((current) => ({
      ...current,
      sortBy: field,
      sortDir: current.sortBy === field && current.sortDir === "desc" ? "asc" : "desc",
    }));
  const sortMark = (field: SortField) => (filters.sortBy === field ? (filters.sortDir === "asc" ? " ▲" : " ▼") : "");

  const exportCsv = useCallback(async () => {
    if (exporting || problem) return;
    setExporting(true);
    try {
      const rows: ApiOrder[] = [];
      let next = 0;
      for (;;) {
        const chunk = await fetchOrders(listQuery(applied, next, exportPageSize));
        rows.push(...chunk.items);
        next += exportPageSize;
        if (next >= chunk.total || next >= exportLimit || !chunk.items.length) break;
      }
      downloadCsv(ordersToCsv(rows), "crms-order-tracking.csv");
      onNotify(`Exported ${rows.length} order${rows.length === 1 ? "" : "s"} matching the current filters`);
    } catch (failure) {
      onNotify(failure instanceof Error && failure.message ? failure.message : "The orders could not be exported.");
    } finally {
      setExporting(false);
    }
  }, [applied, exporting, onNotify, problem]);

  const page = load.page;
  const total = page?.total ?? 0;
  const chips = activeFilters(applied);
  const summary = page?.summary ?? { pending: 0, inProgress: 0, completed: 0, delayed: 0 };
  const kpis: Array<{ id: string; label: string; value: number; active: boolean; apply: () => void }> = [
    { id: "all", label: "Matching orders", value: total, active: !applied.status && !applied.delay, apply: () => patch({ status: "", delay: "" }) },
    { id: "pending", label: "Pending", value: summary.pending, active: applied.status === "Pending", apply: () => patch({ status: "Pending", delay: "" }) },
    { id: "progress", label: "In progress", value: summary.inProgress, active: applied.status === "In Progress", apply: () => patch({ status: "In Progress", delay: "" }) },
    { id: "completed", label: "Completed", value: summary.completed, active: applied.status === "Completed", apply: () => patch({ status: "Completed", delay: "" }) },
    { id: "delayed", label: "Delayed", value: summary.delayed, active: applied.delay === "Delayed", apply: () => patch({ status: "", delay: "Delayed" }) },
  ];
  // Orders snapshot their own stages, so the columns are every stage on this page, in workflow order.
  const stageColumns = Array.from(
    new Map((page?.items ?? []).flatMap((order) => order.stages).map((stage) => [stage.key, stage] as const)).values(),
  ).sort((left, right) => left.sequence - right.sequence);
  const options = page?.filterOptions ?? { workflowVersions: [], assignees: [], stages: [] };

  return (
    <>
      <div className="order-tracking-kpis" aria-label="Order tracking summaries">
        {kpis.map((item) => (
          <button
            type="button"
            className="order-tracking-kpi"
            key={item.id}
            aria-pressed={item.active}
            onClick={item.apply}
            aria-label={`${item.label}: ${item.value} orders. Filter the list.`}
          >
            <span>{item.label}</span>
            <strong>{item.value}</strong>
          </button>
        ))}
      </div>

      <section className="panel invoice-records-panel order-tracking-list" aria-labelledby="order-tracking-list-heading" data-tour="order-list">
        <div className="invoice-list-header">
          <h2 id="order-tracking-list-heading">
            All orders <span>({total})</span>
          </h2>
          <div className="invoice-list-actions">
            <Button type="button" onClick={exportCsv} disabled={exporting || Boolean(problem) || total === 0}>
              {exporting ? "Exporting…" : "Export filtered CSV"}
            </Button>
            <Button type="button" onClick={clear}>
              Clear filters
            </Button>
          </div>
        </div>

        <div className="invoice-list-filters order-tracking-filters">
          <label className="field">
            <span>Search orders</span>
            <input
              type="search"
              value={filters.search}
              maxLength={100}
              onChange={(event) => patch({ search: event.target.value })}
              placeholder="Order, invoice, customer, product, contact, provider, tracking reference"
              aria-label="Search order tracking records"
            />
          </label>
          <label className="field">
            <span>Order status</span>
            <select value={filters.status} onChange={(event) => patch({ status: event.target.value })}>
              <option value="">All statuses</option>
              {orderStatusOptions.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Workflow version</span>
            <select value={filters.workflowVersion} onChange={(event) => patch({ workflowVersion: event.target.value })}>
              <option value="">All versions</option>
              {options.workflowVersions.map((version) => (
                <option key={version} value={version}>
                  Version {version}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Current stage</span>
            <select value={filters.currentStage} onChange={(event) => patch({ currentStage: event.target.value })}>
              <option value="">All stages</option>
              {options.stages.map((stage) => (
                <option value={stage.key} key={stage.key}>
                  {stage.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Assigned to</span>
            <select value={filters.assignedTo} onChange={(event) => patch({ assignedTo: event.target.value })}>
              <option value="">Everyone</option>
              {options.assignees.map((name) => (
                <option value={name} key={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>SLA status</span>
            <select value={filters.delay} onChange={(event) => patch({ delay: event.target.value })}>
              <option value="">All</option>
              {delayOptions.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Sort by</span>
            <select value={filters.sortBy} onChange={(event) => patch({ sortBy: event.target.value as SortField })}>
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <details className="order-tracking-advanced">
          <summary>More filters and individual stage status</summary>
          <div className="order-tracking-advanced-grid">
            <label className="field">
              <span>Delivery provider</span>
              <input value={filters.courier} maxLength={100} onChange={(event) => patch({ courier: event.target.value })} />
            </label>
            <label className="field">
              <span>Tracking reference</span>
              <input value={filters.tracking} maxLength={100} onChange={(event) => patch({ tracking: event.target.value })} />
            </label>
            {(
              [
                ["Order date", "orderFrom", "orderTo"],
                ["Invoice date", "invoiceFrom", "invoiceTo"],
                ["Completion date", "completedFrom", "completedTo"],
              ] as const
            ).map(([label, from, to]) => (
              <fieldset className="order-tracking-date-range" key={label}>
                <legend>{label}</legend>
                <label className="field">
                  <span>From</span>
                  <input type="date" value={filters[from]} onChange={(event) => patch({ [from]: event.target.value })} />
                </label>
                <label className="field">
                  <span>To</span>
                  <input type="date" value={filters[to]} onChange={(event) => patch({ [to]: event.target.value })} />
                </label>
              </fieldset>
            ))}
            <label className="field">
              <span>Progress from (%)</span>
              <input type="number" min="0" max="100" value={filters.progressMin} onChange={(event) => patch({ progressMin: event.target.value })} />
            </label>
            <label className="field">
              <span>Progress to (%)</span>
              <input type="number" min="0" max="100" value={filters.progressMax} onChange={(event) => patch({ progressMax: event.target.value })} />
            </label>
            <label className="field">
              <span>Stage</span>
              <select value={filters.stageKey} onChange={(event) => patch({ stageKey: event.target.value, stageStatus: event.target.value ? filters.stageStatus : "" })}>
                <option value="">Any stage</option>
                {options.stages.map((stage) => (
                  <option value={stage.key} key={stage.key}>
                    {stage.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Status of that stage</span>
              <select value={filters.stageStatus} disabled={!filters.stageKey} onChange={(event) => patch({ stageStatus: event.target.value })}>
                <option value="">Any status</option>
                {stageFilterStatuses.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>
        </details>

        {chips.length > 0 && (
          <div className="order-tracking-filter-chips" aria-label="Active filters">
            {chips.map((chip) => (
              <span className="order-tracking-filter-chip" key={chip.key}>
                {chip.label}: {chip.value}
                <button type="button" onClick={() => patch({ [chip.key]: "" })} aria-label={`Remove ${chip.label} filter`}>
                  ×
                </button>
              </span>
            ))}
            <button type="button" className="invoice-row-action" onClick={clear}>
              Clear all
            </button>
          </div>
        )}

        {problem && (
          <p className="order-tracking-error" role="alert">
            {problem}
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

        <div className="invoice-table-wrap order-tracking-table-wrap">
          <table className="invoice-table order-tracking-table" aria-busy={load.phase === "loading"}>
            <thead>
              <tr>
                <th scope="col">
                  <button type="button" onClick={() => sortBy("code")}>
                    Order ID{sortMark("code")}
                  </button>
                </th>
                <th scope="col">
                  <button type="button" onClick={() => sortBy("invoice")}>
                    Quotation / invoice{sortMark("invoice")}
                  </button>
                </th>
                <th scope="col">
                  <button type="button" onClick={() => sortBy("orderDate")}>
                    Order date{sortMark("orderDate")}
                  </button>
                </th>
                <th scope="col">
                  <button type="button" onClick={() => sortBy("customer")}>
                    Customer{sortMark("customer")}
                  </button>
                </th>
                <th scope="col">Assigned to</th>
                {stageColumns.map((stage) => (
                  <th scope="col" key={stage.key}>
                    {stage.name}
                  </th>
                ))}
                <th scope="col">
                  <button type="button" onClick={() => sortBy("progress")}>
                    Progress{sortMark("progress")}
                  </button>
                </th>
                <th scope="col">
                  <button type="button" onClick={() => sortBy("status")}>
                    Status{sortMark("status")}
                  </button>
                </th>
                <th scope="col">Delay</th>
                <th scope="col">Delivery</th>
                <th scope="col">Expected completion</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(page?.items ?? []).map((order) => {
                const pending = nextStage(order);
                return (
                  <tr key={order.code}>
                    <td>
                      <button type="button" className="invoice-row-action" onClick={() => onOpen(order.code)}>
                        {order.code}
                      </button>
                      {readyForTaxInvoice(order) && (
                        <div>
                          <span className="order-tracking-invoice-ready">Ready to generate tax invoice</span>
                        </div>
                      )}
                    </td>
                    <td>
                      {order.quotationCode || "—"}
                      <br />
                      <small>{order.taxInvoice?.code ?? "Invoice after dispatch"}</small>
                      <br />
                      <small>{formatInvoiceMoney(order.invoiceValue, order.currency)}</small>
                    </td>
                    <td>{displayDate(order.orderDate)}</td>
                    <td>
                      {order.customerName}
                      <br />
                      <small>{order.lead.code}</small>
                    </td>
                    <td>{order.assignedTo || "Unassigned"}</td>
                    {stageColumns.map((column) => {
                      const stage = order.stages.find((item) => item.key === column.key);
                      if (!stage) return <td key={column.key}>Not applicable</td>;
                      const delayed = isStageDelayed(stage);
                      return (
                        <td key={column.key}>
                          <button
                            type="button"
                            className={`order-tracking-stage-status${delayed ? " is-delayed" : ""}`}
                            onClick={() => onOpen(order.code)}
                            aria-label={`${stage.name}: ${stage.status}${delayed ? ", delayed" : ""}. Open order.`}
                            title={stage.startedAt ? `Started ${displayDateTime(stage.startedAt)}` : "Not started"}
                          >
                            <span aria-hidden="true">{stageGlyph(stage.status)}</span>
                            {stage.status}
                            {delayed && <small>Delayed</small>}
                          </button>
                        </td>
                      );
                    })}
                    <td>
                      <div className="order-tracking-progress" aria-label={`${order.progress}% complete`}>
                        <span>
                          <i style={{ width: `${order.progress}%` }} />
                        </span>
                        <strong>{order.progress}%</strong>
                      </div>
                    </td>
                    <td>
                      <span className={`order-tracking-status status-${slug(order.status)}`}>{order.status}</span>
                    </td>
                    <td>{order.delayed ? <span className="order-tracking-delay">Delayed</span> : "—"}</td>
                    <td>
                      {order.courierName || "—"}
                      {order.trackingNumber && (
                        <>
                          <br />
                          <small>{order.trackingNumber}</small>
                        </>
                      )}
                    </td>
                    <td>{order.status === "Completed" ? displayDateTime(order.completedAt) : displayDateTime(expectedCompletion(order))}</td>
                    <td>
                      <div className="order-tracking-row-actions">
                        <Button type="button" onClick={() => onOpen(order.code)}>
                          Details
                        </Button>
                        {canWrite && pending && (
                          <Button type="button" className="is-primary" onClick={() => onUpdateNext(order)}>
                            Update next stage
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {load.phase === "loading" && !page && <p className="order-tracking-empty">Loading orders…</p>}
          {page && page.items.length === 0 && (
            <div className="order-tracking-empty">
              <h3>{chips.length ? "No orders match these filters" : "No order tracking records yet"}</h3>
              <p>
                {chips.length
                  ? "Clear a filter or change the search to see more records."
                  : "Create an order from an accepted quotation to begin tracking its fulfillment stages."}
              </p>
              {chips.length > 0 ? (
                <Button type="button" onClick={clear}>
                  Clear filters
                </Button>
              ) : (
                canWrite && (
                  <Button type="button" className="primary-button order-tracking-create-button" onClick={onCreate}>
                    + Create order
                  </Button>
                )
              )}
            </div>
          )}
        </div>
        <footer className="order-tracking-pagination">
          <span>
            Showing {total ? offset + 1 : 0}–{Math.min(offset + pageSize, total)} of {total}
          </span>
          <div>
            <Button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))}>
              Previous
            </Button>
            <span>
              Page {Math.floor(offset / pageSize) + 1} of {Math.max(1, Math.ceil(total / pageSize))}
            </span>
            <Button type="button" disabled={offset + pageSize >= total} onClick={() => setOffset(offset + pageSize)}>
              Next
            </Button>
          </div>
        </footer>
      </section>
    </>
  );
}
