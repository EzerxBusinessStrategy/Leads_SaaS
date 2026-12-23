"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";
import type { DemoRecord } from "../workspace/mock-data";
import { fetchEligibleChallanInvoices, type EligibleChallanInvoice } from "./challan-api";

type Candidates = { phase: "loading" | "ready" | "error"; items: EligibleChallanInvoice[]; total: number; message: string };

const leadMatches = (lead: DemoRecord, value: string) =>
  `${lead.id} ${lead.name} ${lead.leadDetails?.email ?? ""} ${lead.leadDetails?.phone ?? ""}`.toLowerCase().includes(value);

/**
 * Step 1: pick a lead and/or search issued tax invoices. Choosing a lead lists only that lead's invoices
 * (and picks the invoice when there is just one); choosing an invoice is what fills the rest of the form.
 */
export function ChallanSourcePicker({
  leads,
  selectedCode,
  refreshKey,
  onSelect,
}: {
  leads: DemoRecord[];
  selectedCode: string | null;
  refreshKey: number;
  onSelect: (invoice: EligibleChallanInvoice | null) => void;
}) {
  const id = useId();
  const [leadQuery, setLeadQuery] = useState("");
  const [lead, setLead] = useState<DemoRecord | null>(null);
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [applied, setApplied] = useState("");
  const [retry, setRetry] = useState(0);
  const [candidates, setCandidates] = useState<Candidates>({ phase: "loading", items: [], total: 0, message: "" });

  const leadOptions = useMemo(() => {
    const value = leadQuery.trim().toLowerCase();
    if (!value) return [];
    return leads.filter((item) => !item.deleted && leadMatches(item, value)).slice(0, 6);
  }, [leads, leadQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => setApplied(invoiceSearch.trim().replace(/\s+/g, " ")), 280);
    return () => window.clearTimeout(timer);
  }, [invoiceSearch]);

  const leadCode = lead?.id ?? "";
  useEffect(() => {
    const controller = new AbortController();
    setCandidates((current) => ({ ...current, phase: "loading", message: "" }));
    const params = new URLSearchParams({ limit: "8" });
    if (applied) params.set("search", applied.slice(0, 100));
    if (leadCode) params.set("leadCode", leadCode);
    fetchEligibleChallanInvoices(params.toString(), controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setCandidates({ phase: "ready", items: result.items, total: result.total, message: "" });
        const only = result.items.length === 1 ? result.items[0] : undefined;
        if (leadCode && only && !only.fullyDispatched) onSelect(only);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setCandidates({
          phase: "error",
          items: [],
          total: 0,
          message: failure instanceof Error && failure.message ? failure.message : "Tax invoices could not be loaded.",
        });
      });
    return () => controller.abort();
    // onSelect is intentionally not a dependency: a new callback identity must not refetch the list.
  }, [applied, leadCode, retry, refreshKey]);

  const chooseLead = (next: DemoRecord) => {
    setLead(next);
    setLeadQuery(`${next.id} · ${next.name}`);
    onSelect(null);
  };

  const clearLead = () => {
    setLead(null);
    setLeadQuery("");
    onSelect(null);
  };

  return (
    <section className="panel challan-section" id="challan-source-picker" data-tour="challan-source">
      <div className="challan-section-heading">
        <h2>Lead and tax invoice</h2>
        <span>The rest of the form is filled from your choice</span>
      </div>
      <div className="challan-grid">
        <div className="field challan-invoice-field">
          <label htmlFor="challan-lead-search">Lead</label>
          <input
            id="challan-lead-search"
            autoComplete="off"
            value={leadQuery}
            maxLength={100}
            placeholder="Search a lead by ID, name, email or phone"
            onChange={(event) => {
              setLeadQuery(event.target.value);
              if (lead) {
                setLead(null);
                onSelect(null);
              }
            }}
          />
          {leadQuery.trim() && !lead && (
            <div className="challan-invoice-results" role="listbox" aria-label="Leads">
              {leadOptions.length ? (
                leadOptions.map((option) => (
                  <button type="button" key={option.id} onClick={() => chooseLead(option)}>
                    <strong>{option.id}</strong>
                    <span>{option.name}</span>
                  </button>
                ))
              ) : (
                <p>No matching leads.</p>
              )}
            </div>
          )}
          <small>
            {lead ? (
              <>
                Showing tax invoices for {lead.name}.{" "}
                <button type="button" className="challan-link-button" onClick={clearLead}>
                  Show all leads
                </button>
              </>
            ) : (
              "Optional. Pick a lead to see only that lead’s issued tax invoices."
            )}
          </small>
        </div>
        <label className="field">
          <span>Search tax invoices</span>
          <input
            type="search"
            value={invoiceSearch}
            maxLength={100}
            onChange={(event) => setInvoiceSearch(event.target.value)}
            placeholder="Invoice number, customer, lead ID or email"
          />
        </label>
      </div>
      <p className="einv-step-hint" aria-live="polite">
        {candidates.phase === "loading"
          ? "Searching issued tax invoices…"
          : `${candidates.total} issued tax ${candidates.total === 1 ? "invoice" : "invoices"} found${
              candidates.total > candidates.items.length ? ` (showing ${candidates.items.length})` : ""
            }`}
      </p>
      {candidates.phase === "error" && (
        <div className="leads-data-banner" role="alert">
          <span>{candidates.message}</span>
          <button type="button" onClick={() => setRetry((value) => value + 1)}>
            Try again
          </button>
        </div>
      )}
      <div className="einv-picks" role="radiogroup" aria-label="Issued tax invoices">
        {candidates.items.map((invoice) => (
          <label
            className={`einv-pick ${selectedCode === invoice.code ? "is-selected" : ""} ${invoice.fullyDispatched ? "is-disabled" : ""}`}
            key={invoice.code}
          >
            <input
              type="radio"
              name={`${id}-invoice`}
              checked={selectedCode === invoice.code}
              disabled={invoice.fullyDispatched}
              onChange={() => onSelect(invoice)}
            />
            <span className="einv-pick-main">
              <strong>{invoice.code}</strong>
              <span>{invoice.customerName}</span>
              <small>
                {invoice.leadCode} · {invoice.invoiceDate}
                {invoice.challanCount > 0
                  ? ` · ${invoice.challanCount} challan${invoice.challanCount === 1 ? "" : "s"} so far`
                  : ""}
              </small>
            </span>
            <span className="einv-pick-side">
              <strong>{formatInvoiceMoney(invoice.total, invoice.currency)}</strong>
              {invoice.fullyDispatched && <span className="einv-badge einv-badge--muted">Fully dispatched</span>}
            </span>
          </label>
        ))}
        {candidates.phase === "ready" && candidates.items.length === 0 && (
          <div className="einv-empty">
            <strong>{applied || lead ? "No issued tax invoice matches" : "No issued tax invoice yet"}</strong>
            <p>
              {applied || lead
                ? "Check the lead or invoice. Only issued tax invoices can have a delivery challan."
                : "Issue a tax invoice for a lead first; its goods, addresses and references then fill the challan."}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}