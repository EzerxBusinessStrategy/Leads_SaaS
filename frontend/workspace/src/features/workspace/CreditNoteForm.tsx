"use client";

import { useEffect, useState } from "react";
import { Button } from "@crms/ui";
import {
  fetchEligibleCreditInvoices,
  type ApiEligibleCreditInvoice,
} from "../credit-notes/credit-note-api";
import { issueCreditNote } from "../credit-notes/credit-note-records";
import { fetchTaxInvoices } from "../e-invoices/e-invoice-api";
import { fetchAllEligiblePages } from "../e-invoices/eligible-invoice-pages";
import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";
import { displayInvoiceDate } from "../tax-invoices/invoice-display";
import { parseMinorUnits } from "../tax-invoices/tax-invoice-records";
import type { DemoRecord } from "./mock-data";
import { TenantApiError } from "./tenant-api";

type Candidates = {
  phase: "loading" | "ready" | "error";
  items: ApiEligibleCreditInvoice[];
  total: number;
  message: string;
};

function invoiceOptionLabel(invoice: ApiEligibleCreditInvoice) {
  return `${invoice.code} · ${invoice.customerName} · ${formatInvoiceMoney(invoice.remaining, invoice.currency)} remaining`;
}

async function loadEligibleInvoices(signal: AbortSignal) {
  try {
    return await fetchAllEligiblePages(fetchEligibleCreditInvoices, signal);
  } catch (failure) {
    if (signal.aborted) throw failure;
    // Until the credit-note table is applied, still offer live issued invoices for selection.
    if (!(failure instanceof TenantApiError) || failure.status !== 503) throw failure;
    const page = await fetchTaxInvoices("status=Issued&limit=200", signal);
    const items = page.items
      .filter((invoice) => invoice.status === "Issued")
      .map((invoice) => ({
        code: invoice.code,
        customerName: invoice.customerName,
        invoiceDate: invoice.invoiceDate,
        currency: invoice.currency,
        total: invoice.total,
        credited: "0.00",
        remaining: invoice.total,
        leadCode: invoice.leadCode,
        status: "Issued" as const,
      }));
    return { items, total: items.length };
  }
}

export function CreditNoteForm({
  currency,
  onCancel,
  onIssued,
}: {
  currency: string;
  onCancel: () => void;
  onIssued: (record: DemoRecord) => void;
}) {
  const [step, setStep] = useState(1);
  const [candidates, setCandidates] = useState<Candidates>({
    phase: "loading",
    items: [],
    total: 0,
    message: "",
  });
  const [retry, setRetry] = useState(0);
  const [invoiceCode, setInvoiceCode] = useState("");
  const [deduction, setDeduction] = useState("");
  const [reason, setReason] = useState("");
  const now = new Date();
  const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const [date, setDate] = useState(localDate);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const invoice = candidates.items.find((item) => item.code === invoiceCode) ?? null;
  const invoiceCurrency = invoice?.currency || currency;

  useEffect(() => {
    const controller = new AbortController();
    setCandidates((current) => ({ ...current, phase: "loading", message: "" }));
    loadEligibleInvoices(controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        setCandidates({ phase: "ready", items: page.items, total: page.total, message: "" });
        setInvoiceCode((current) => (page.items.some((item) => item.code === current) ? current : ""));
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setCandidates({
          phase: "error",
          items: [],
          total: 0,
          message:
            failure instanceof Error && failure.message
              ? failure.message
              : "Issued tax invoices could not be loaded.",
        });
      });
    return () => controller.abort();
  }, [retry]);

  const reviewAmount = () => {
    if (!invoice) return "Select an issued tax invoice.";
    if (!/^\d+(\.\d{1,2})?$/.test(deduction)) return "Enter a credit amount with up to two decimal places.";
    const amount = parseMinorUnits(deduction);
    const remaining = parseMinorUnits(invoice.remaining);
    if (amount === null || amount <= 0n) return "Enter a deduction greater than zero.";
    if (remaining === null || amount > remaining) {
      return "The credit amount cannot be more than the remaining invoice total.";
    }
    if (!reason.trim()) return "Enter the reason for this credit note.";
    return "";
  };

  const issue = async () => {
    const problem = reviewAmount();
    if (problem) return setError(problem);
    if (!invoice) return setError("Select an issued tax invoice.");
    if (!date) return setError("Select the credit note date.");
    setSaving(true);
    setError("");
    try {
      onIssued(
        await issueCreditNote({
          taxInvoiceCode: invoice.code,
          creditNoteDate: date,
          amount: deduction,
          reason: reason.trim(),
        }),
      );
    } catch (failure) {
      setError(
        failure instanceof Error && failure.message
          ? failure.message
          : "The credit note could not be issued.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="quote-page-heading">
        <div>
          <p>SALES DOCUMENTS</p>
          <h1>Generate credit note</h1>
          <p>Select an issued tax invoice, review the deduction and set the document date.</p>
        </div>
        <Button type="button" onClick={onCancel}>
          Back to credit notes
        </Button>
      </div>
      <section className="credit-note-steps" aria-label="Credit note steps">
        {[
          ["Link tax invoice", "Select the invoice number"],
          ["Review details", "Verify customer and amounts"],
          ["Issue credit note", "Set date and confirm"],
        ].map(([title, description], index) => (
          <div
            className={`credit-note-step ${step === index + 1 ? "active" : step > index + 1 ? "complete" : ""}`}
            key={title}
          >
            <span>{index + 1}</span>
            <strong>{title}</strong>
            <small>{description}</small>
          </div>
        ))}
      </section>

      {step === 1 && (
        <section className="panel credit-note-card">
          <header>TAX INVOICE</header>
          <div className="credit-note-card-body">
            <label className="field credit-note-invoice-select">
              <span>Invoice number</span>
              <select
                aria-label="Invoice number"
                value={invoiceCode}
                disabled={candidates.phase !== "ready" || candidates.items.length === 0}
                onChange={(event) => {
                  setInvoiceCode(event.target.value);
                  setError("");
                }}
              >
                <option value="">
                  {candidates.phase === "loading"
                    ? "Loading issued tax invoices…"
                    : "Select an invoice number"}
                </option>
                {candidates.items.map((item) => (
                  <option key={item.code} value={item.code}>
                    {invoiceOptionLabel(item)}
                  </option>
                ))}
              </select>
            </label>
            <p className="invoice-list-note" aria-live="polite">
              {candidates.phase === "loading"
                ? "Loading issued tax invoices…"
                : candidates.phase === "error"
                  ? "Issued tax invoices could not be loaded."
                  : `${candidates.total} issued ${candidates.total === 1 ? "invoice is" : "invoices are"} available to credit`}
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
              <p className="invoice-list-note">No issued tax invoices have remaining credit to link.</p>
            )}
            <Button
              className="primary-button"
              type="button"
              disabled={!invoice}
              onClick={() => {
                setStep(2);
                setError("");
              }}
            >
              Continue
            </Button>
            <div className="credit-note-selected">
              Selected: <strong>{invoice ? invoice.code : "—"}</strong>
            </div>
            {error && (
              <p role="alert" className="credit-note-error">
                {error}
              </p>
            )}
          </div>
        </section>
      )}

      {step === 2 && invoice && (
        <section className="panel credit-note-card">
          <header>REVIEW INVOICE AND DEDUCTION</header>
          <div className="credit-note-review">
            <dl>
              <div>
                <dt>Tax invoice</dt>
                <dd>{invoice.code}</dd>
              </div>
              <div>
                <dt>Customer</dt>
                <dd>{invoice.customerName}</dd>
              </div>
              <div>
                <dt>Invoice date</dt>
                <dd>{displayInvoiceDate(invoice.invoiceDate)}</dd>
              </div>
              <div>
                <dt>Original total</dt>
                <dd>{formatInvoiceMoney(invoice.total, invoiceCurrency)}</dd>
              </div>
              <div>
                <dt>Already credited</dt>
                <dd>{formatInvoiceMoney(invoice.credited, invoiceCurrency)}</dd>
              </div>
              <div>
                <dt>Remaining</dt>
                <dd>{formatInvoiceMoney(invoice.remaining, invoiceCurrency)}</dd>
              </div>
            </dl>
            <label className="field">
              <span>Credit amount ({invoiceCurrency})</span>
              <input
                type="text"
                inputMode="decimal"
                required
                value={deduction}
                onChange={(event) => setDeduction(event.target.value.trim())}
                placeholder="Enter deduction amount"
              />
            </label>
            <label className="field">
              <span>Reason for credit</span>
              <textarea
                required
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                placeholder="Describe why this credit note is needed"
              />
            </label>
            {error && (
              <p role="alert" className="credit-note-error">
                {error}
              </p>
            )}
          </div>
          <div className="credit-note-footer">
            <Button type="button" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button
              className="primary-button"
              type="button"
              disabled={!deduction || !reason.trim()}
              onClick={() => {
                const problem = reviewAmount();
                if (problem) return setError(problem);
                setStep(3);
                setError("");
              }}
            >
              Continue
            </Button>
          </div>
        </section>
      )}

      {step === 3 && invoice && (
        <section className="panel credit-note-card">
          <header>ISSUE CREDIT NOTE</header>
          <div className="credit-note-review">
            <dl>
              <div>
                <dt>Tax invoice</dt>
                <dd>{invoice.code}</dd>
              </div>
              <div>
                <dt>Customer</dt>
                <dd>{invoice.customerName}</dd>
              </div>
              <div>
                <dt>Credit amount</dt>
                <dd>{formatInvoiceMoney(deduction, invoiceCurrency)}</dd>
              </div>
              <div>
                <dt>Reason</dt>
                <dd>{reason}</dd>
              </div>
            </dl>
            <label className="field">
              <span>Credit note date</span>
              <input
                type="date"
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <p className="invoice-list-note">
              Issuing stores this credit note against the selected tax invoice. Issued credit notes cannot be edited.
            </p>
            {error && (
              <p role="alert" className="credit-note-error">
                {error}
              </p>
            )}
          </div>
          <div className="credit-note-footer">
            <Button type="button" onClick={() => setStep(2)} disabled={saving}>
              Back
            </Button>
            <Button className="primary-button" type="button" onClick={() => void issue()} disabled={saving}>
              {saving ? "Issuing…" : "Issue credit note"}
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
