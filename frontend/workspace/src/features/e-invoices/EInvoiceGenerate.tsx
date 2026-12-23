"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  fetchEligibleTaxInvoices,
  registerEInvoice,
  type ApiEInvoice,
  type ApiTaxInvoice,
} from "./e-invoice-api";
import { formatInvoiceMoney, paymentNote } from "./e-invoice-filters";
import { fetchAllEligiblePages } from "./eligible-invoice-pages";

const irnPattern = /^[0-9a-fA-F]{64}$/;

type Candidates = { phase: "loading" | "ready" | "error"; items: ApiTaxInvoice[]; total: number; message: string };

function paymentBadge(invoice: ApiTaxInvoice) {
  if (invoice.payment.status === "Paid") return { tone: "paid", label: "Paid" };
  if (invoice.payment.overdue && invoice.payment.status === "Unpaid") return { tone: "overdue", label: "Overdue" };
  return invoice.payment.status === "Partially paid"
    ? { tone: "partial", label: "Partially paid" }
    : { tone: "unpaid", label: "Unpaid" };
}

function invoiceOptionLabel(invoice: ApiTaxInvoice) {
  return `${invoice.code} · ${invoice.customerName} · ${invoice.leadCode} · ${formatInvoiceMoney(invoice.total, invoice.currency)}`;
}

export function EInvoiceGenerate({ onDone }: { onDone: (eInvoice: ApiEInvoice) => void }) {
  const [candidates, setCandidates] = useState<Candidates>({ phase: "loading", items: [], total: 0, message: "" });
  const [selected, setSelected] = useState<ApiTaxInvoice | null>(null);
  const [irn, setIrn] = useState("");
  const [ackNumber, setAckNumber] = useState("");
  const [ackDate, setAckDate] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setCandidates((current) => ({ ...current, phase: "loading", message: "" }));
    fetchAllEligiblePages(fetchEligibleTaxInvoices, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        setCandidates({ phase: "ready", items: page.items, total: page.total, message: "" });
        setSelected((current) => (current ? page.items.find((invoice) => invoice.code === current.code) ?? null : null));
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
  }, [retry]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (!selected) {
      setError("Choose the tax invoice to register.");
      return;
    }
    if (irn.trim() && !irnPattern.test(irn.trim())) {
      setError("The IRN must be a 64-character hexadecimal value.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const created = await registerEInvoice({
        taxInvoiceCode: selected.code,
        ...(irn.trim() ? { irn: irn.trim() } : {}),
        ...(ackNumber.trim() ? { ackNumber: ackNumber.trim() } : {}),
        ...(ackDate ? { ackDate } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      onDone(created);
    } catch (failure) {
      setError(failure instanceof Error && failure.message ? failure.message : "The e-invoice could not be saved.");
      // The invoice may have been registered elsewhere; refresh the eligible list.
      setRetry((value) => value + 1);
      setSaving(false);
    }
  };

  const badge = selected ? paymentBadge(selected) : null;

  return (
    <div className="einv-page einv-generate">
      <header className="einv-heading">
        <div>
          <p className="eyebrow">OPERATIONS</p>
          <h1>Generate e-invoice</h1>
          <p>Select an issued tax invoice. The lead, customer, amount and payment status come from the invoice itself.</p>
        </div>
        <Link className="leads-action-secondary" href="/operations/e-invoice">
          All e-invoices
        </Link>
      </header>

      <form className="einv-form" onSubmit={submit}>
        <section className="panel einv-step" data-tour="einvoice-invoice">
          <h2>
            <span>1</span> Tax invoice
          </h2>
          <label className="field einv-invoice-select">
            <span>Issued tax invoice</span>
            <select
              aria-label="Issued tax invoice"
              value={selected?.code ?? ""}
              disabled={candidates.phase !== "ready" || candidates.items.length === 0}
              onChange={(event) => {
                const invoice = candidates.items.find((item) => item.code === event.target.value) ?? null;
                setSelected(invoice);
                setError("");
              }}
            >
              <option value="">
                {candidates.phase === "loading" ? "Loading issued tax invoices…" : "Select an issued tax invoice"}
              </option>
              {candidates.items.map((invoice) => (
                <option key={invoice.code} value={invoice.code}>
                  {invoiceOptionLabel(invoice)}
                </option>
              ))}
            </select>
          </label>
          <p className="einv-step-hint" aria-live="polite">
            {candidates.phase === "loading"
              ? "Loading issued tax invoices…"
              : `${candidates.total} issued ${candidates.total === 1 ? "invoice is" : "invoices are"} waiting for an e-invoice`}
          </p>
          {candidates.phase === "error" && (
            <div className="leads-data-banner" role="alert">
              <span>{candidates.message}</span>
              <button type="button" onClick={() => setRetry((value) => value + 1)}>
                Try again
              </button>
            </div>
          )}
          {candidates.phase === "ready" && candidates.items.length === 0 && (
            <div className="einv-empty">
              <strong>No tax invoice is waiting for an e-invoice</strong>
              <p>Issue a tax invoice for a lead first, or all invoices already have an e-invoice.</p>
              <Link className="leads-action-secondary" href="/sales-documents/tax-invoices/generate">
                Create tax invoice
              </Link>
            </div>
          )}
          {selected && badge && (
            <div className="einv-selected" role="status">
              <div>
                <span>Linked lead</span>
                <strong>
                  {selected.leadCode} · {selected.leadName || selected.leadOrganization || "Lead"}
                </strong>
                <small>{selected.leadEmail || "No email on the lead"}</small>
              </div>
              <div>
                <span>Invoice total</span>
                <strong>{formatInvoiceMoney(selected.total, selected.currency)}</strong>
                <small>
                  {formatInvoiceMoney(selected.subtotal, selected.currency)} + {formatInvoiceMoney(selected.taxAmount, selected.currency)} tax
                </small>
              </div>
              <div>
                <span>Payment</span>
                <strong>
                  <span className={`einv-badge einv-badge--${badge.tone}`}>{badge.label}</span>
                </strong>
                <small>
                  {paymentNote(selected.payment)}. This follows payments recorded against {selected.code}.
                </small>
              </div>
            </div>
          )}
        </section>

        <section className="panel einv-step" data-tour="einvoice-details">
          <h2>
            <span>2</span> Registration details <em>Optional</em>
          </h2>
          <p className="einv-step-hint">
            No government e-invoice gateway is connected. If the invoice was registered on the IRP, enter the details
            so they are kept with this record.
          </p>
          <div className="einv-fields">
            <label className="field einv-wide">
              <span>IRN (64-character hash)</span>
              <input
                value={irn}
                onChange={(event) => setIrn(event.target.value)}
                maxLength={64}
                spellCheck={false}
                autoComplete="off"
                className="einv-mono"
                placeholder="e.g. 4f1c…"
              />
            </label>
            <label className="field">
              <span>Acknowledgement number</span>
              <input value={ackNumber} onChange={(event) => setAckNumber(event.target.value)} maxLength={40} autoComplete="off" />
            </label>
            <label className="field">
              <span>Acknowledgement date</span>
              <input type="date" value={ackDate} onChange={(event) => setAckDate(event.target.value)} />
            </label>
            <label className="field einv-wide">
              <span>Internal notes</span>
              <textarea rows={3} value={notes} maxLength={2000} onChange={(event) => setNotes(event.target.value)} />
            </label>
          </div>
          <p className="einv-step-hint">PDF or image copies cannot be stored yet because tenant file storage is not available.</p>
        </section>

        {error && (
          <p role="alert" className="einv-inline-error">
            {error}
          </p>
        )}
        <div className="einv-form-footer">
          <Link className="leads-action-secondary" href="/operations/e-invoice">
            Cancel
          </Link>
          <button type="submit" className="leads-action-primary" disabled={saving || !selected} data-tour="einvoice-save">
            {saving ? "Registering…" : "Register e-invoice"}
          </button>
        </div>
      </form>
    </div>
  );
}
