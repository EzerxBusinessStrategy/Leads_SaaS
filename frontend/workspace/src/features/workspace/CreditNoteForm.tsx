"use client";

import { useMemo, useState } from "react";
import { Button } from "@crms/ui";
import type { DemoRecord } from "./mock-data";

const invoiceField = (record: DemoRecord, section: string, label: string) =>
  record.invoiceDetails
    ?.find((item) => item.section === section)
    ?.fields.find((item) => item.label === label)?.value || "";

export function CreditNoteForm({
  invoices,
  currency,
  onCancel,
  onSave,
}: {
  invoices: DemoRecord[];
  currency: string;
  onCancel: () => void;
  onSave: (record: DemoRecord) => void;
}) {
  const [step, setStep] = useState(1);
  const [search, setSearch] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [deduction, setDeduction] = useState("");
  const [reason, setReason] = useState("");
  const now = new Date();
  const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const [date, setDate] = useState(localDate);
  const [error, setError] = useState("");
  const matches = useMemo(
    () =>
      invoices.filter((invoice) =>
        [
          invoice.id,
          invoice.name,
          invoice.detail,
          invoiceField(invoice, "Invoice header", "Invoice number"),
        ]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
      ),
    [invoices, search],
  );
  const invoice = invoices.find((item) => item.id === invoiceId);
  const number = invoice
    ? invoiceField(invoice, "Invoice header", "Invoice number") || invoice.id
    : "";
  const customer = invoice
    ? invoiceField(invoice, "Customer details", "Customer / organization name") || invoice.name
    : "";
  const invoiceDate = invoice ? invoiceField(invoice, "Invoice header", "Invoice date") : "";
  const invoiceTotal = invoice ? invoiceField(invoice, "Amount summary", "Grand total") : "";

  const save = () => {
    const amount = Number(deduction);
    if (!invoice) return setError("Load a tax invoice before continuing.");
    if (!/^\d+(\.\d{1,2})?$/.test(deduction))
      return setError("Enter a credit amount with up to two decimal places.");
    if (!Number.isFinite(amount) || amount <= 0)
      return setError("Enter a deduction greater than zero.");
    if (!date) return setError("Select the credit note date.");
    onSave({
      id: `CN-${String(Date.now()).slice(-6)}`,
      name: customer,
      detail: `${number} · ${reason.trim()}`,
      kind: "Credit note",
      status: "Draft",
      owner: invoice.owner,
      amount,
      updated: "Just now",
      createdAt: new Date(`${date}T12:00:00`).toISOString(),
      invoiceDetails: [
        {
          section: "Credit note details",
          fields: [
            { label: "Linked tax invoice", value: number },
            { label: "Tax invoice record ID", value: invoice.id },
            { label: "Credit note date", value: date },
            { label: "Customer", value: customer },
            {
              label: "Currency",
              value: invoiceField(invoice, "Document type & currency", "Currency") || currency,
            },
            {
              label: "Currency",
              value: invoiceField(invoice, "Document type & currency", "Currency") || currency,
            },
            { label: "Original invoice total", value: invoiceTotal },
            { label: "Deduction amount", value: deduction },
            { label: "Reason", value: reason.trim() },
          ],
        },
      ],
    });
  };

  return (
    <>
      <div className="quote-page-heading">
        <div>
          <p>SALES DOCUMENTS</p>
          <h1>Generate credit note</h1>
          <p>Link a tax invoice, review the deduction and set the document date.</p>
        </div>
        <Button type="button" onClick={onCancel}>
          Back to credit notes
        </Button>
      </div>
      <section className="credit-note-steps" aria-label="Credit note steps">
        {[
          ["Link tax invoice", "Search and select the invoice"],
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
          <header>TAX INVOICE LOOKUP</header>
          <div className="credit-note-card-body">
            <label className="field">
              <span>Invoice number</span>
              <input
                autoFocus
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setInvoiceId("");
                  setError("");
                }}
                placeholder="Type invoice number or customer name..."
              />
            </label>
            {search && (
              <label className="field">
                <span>Matching issued invoices</span>
                <select value={invoiceId} onChange={(event) => setInvoiceId(event.target.value)}>
                  <option value="">Select an invoice</option>
                  {matches.map((item) => (
                    <option key={item.id} value={item.id}>
                      {invoiceField(item, "Invoice header", "Invoice number") || item.id} ·{" "}
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Button
              className="primary-button"
              type="button"
              disabled={!invoiceId}
              onClick={() => {
                setStep(2);
                setError("");
              }}
            >
              Load invoice
            </Button>
            <div className="credit-note-selected">
              Selected: <strong>{invoice ? number : "—"}</strong>
            </div>
            {invoices.length === 0 && (
              <p className="invoice-list-note">No issued tax invoices are available to link.</p>
            )}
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
                <dd>{number}</dd>
              </div>
              <div>
                <dt>Customer</dt>
                <dd>{customer}</dd>
              </div>
              <div>
                <dt>Invoice date</dt>
                <dd>{invoiceDate || "Not available"}</dd>
              </div>
              <div>
                <dt>Original total</dt>
                <dd>{invoiceTotal || "Not available"}</dd>
              </div>
            </dl>
            <label className="field">
              <span>
                Credit amount (
                {invoiceField(invoice, "Document type & currency", "Currency") || currency})
              </span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={deduction}
                onChange={(event) => setDeduction(event.target.value)}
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
                <dd>{number}</dd>
              </div>
              <div>
                <dt>Customer</dt>
                <dd>{customer}</dd>
              </div>
              <div>
                <dt>Credit amount</dt>
                <dd>
                  {deduction}{" "}
                  {invoiceField(invoice, "Document type & currency", "Currency") || currency}
                </dd>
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
              Saving creates a demo draft. It does not issue a legal or accounting document.
            </p>
            {error && (
              <p role="alert" className="credit-note-error">
                {error}
              </p>
            )}
          </div>
          <div className="credit-note-footer">
            <Button type="button" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button className="primary-button" type="button" onClick={save}>
              Save credit note draft
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
