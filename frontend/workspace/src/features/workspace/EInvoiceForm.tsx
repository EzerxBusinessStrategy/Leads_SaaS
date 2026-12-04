"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@crms/ui";
import type { DemoRecord } from "./mock-data";

const invoiceField = (record: DemoRecord, section: string, label: string) =>
  record.invoiceDetails
    ?.find((item) => item.section === section)
    ?.fields.find((item) => item.label === label)?.value || "";

export function EInvoiceForm({
  documentKind,
  invoices,
  owner,
  ownerId,
  onCancel,
  onSave,
}: {
  documentKind: "E-Invoice" | "E-Waybill";
  invoices: DemoRecord[];
  owner: string;
  ownerId?: string;
  onCancel: () => void;
  onSave: (record: DemoRecord) => void;
}) {
  const isEWaybill = documentKind === "E-Waybill";
  const route = isEWaybill ? "/operations/e-waybill" : "/operations/e-invoice";
  const title = isEWaybill ? "E-Waybill" : "E-Invoice";
  const formId = isEWaybill ? "e-waybill-form" : "e-invoice-form";
  const [search, setSearch] = useState("");
  const [candidateId, setCandidateId] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [notes, setNotes] = useState("");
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
  const invoiceNumber = invoice
    ? invoiceField(invoice, "Invoice header", "Invoice number") || invoice.id
    : "";
  const invoiceDate = invoice ? invoiceField(invoice, "Invoice header", "Invoice date") : "";

  const addFiles = (selected: FileList | null) => {
    if (!selected) return;
    const additions = Array.from(selected);
    const invalid = additions.find((file) => {
      const isPdfOrImage =
        file.type === "application/pdf" ||
        file.type.startsWith("image/") ||
        /\.(pdf|png|jpe?g|gif|webp|bmp|tiff?)$/i.test(file.name);
      return !isPdfOrImage || file.size > 15 * 1024 * 1024;
    });
    if (invalid) {
      setError(
        invalid.size > 15 * 1024 * 1024
          ? `${invalid.name} exceeds the 15 MB per-file limit.`
          : `${invalid.name} is not a PDF or image file.`,
      );
      return;
    }
    setFiles((current) => [...current, ...additions]);
    setError("");
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!invoice) return setError("Load an issued tax invoice before saving.");
    if (!files.length) return setError("Attach at least one PDF or image copy.");
    const createdAt = new Date().toISOString();
    const recordId = `${isEWaybill ? "EW" : "EI"}-${String(Date.now()).slice(-6)}`;
    onSave({
      id: recordId,
      name: invoice.name,
      detail: `${title} copies linked to ${invoiceNumber}`,
      status: "Saved",
      owner,
      ...(ownerId ? { ownerId } : {}),
      amount: invoice.amount,
      updated: "Just now",
      kind: documentKind,
      createdAt,
      ...(isEWaybill ? { eWaybillFiles: files } : { eInvoiceFiles: files }),
      invoiceDetails: [
        {
          section: `${title} registration`,
          fields: [
            { label: "Linked tax invoice", value: invoiceNumber },
            { label: "Tax invoice record ID", value: invoice.id },
            { label: "Customer", value: invoice.name },
            { label: "Tax invoice date", value: invoiceDate || "Not available" },
            { label: "Attached copies", value: files.map((file) => file.name).join(", ") },
            { label: "Notes", value: notes.trim() || "—" },
          ],
        },
      ],
    });
  };

  return (
    <>
      <div className="quote-page-heading einvoice-page-heading">
        <div>
          <p>OPERATIONS</p>
          <h1>Generate {title}</h1>
          <p>Link an issued tax invoice and attach its {title.toLowerCase()} copies.</p>
        </div>
        <div className="einvoice-heading-actions">
          <Link className="einvoice-existing-link" href={route}>
            All {isEWaybill ? "E-Waybills" : "E-Invoices"}
          </Link>
          <Button className="primary-button" type="submit" form={formId}>
            Save {title}
          </Button>
        </div>
      </div>

      <form id={formId} className="einvoice-form" onSubmit={save}>
        <section className="panel credit-note-card einvoice-card">
          <header>TAX INVOICE</header>
          <div className="credit-note-card-body">
            <label className="field">
              <span>Search tax invoice number</span>
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setCandidateId("");
                  setInvoiceId("");
                }}
                placeholder="Type invoice number or customer name..."
                aria-describedby="einvoice-invoice-help"
              />
            </label>
            {search && (
              <label className="field">
                <span>Matching issued invoices</span>
                <select
                  value={candidateId}
                  onChange={(event) => setCandidateId(event.target.value)}
                >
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
              disabled={!candidateId}
              onClick={() => {
                setInvoiceId(candidateId);
                setError("");
              }}
            >
              Load invoice
            </Button>
            <div className="einvoice-selected" id="einvoice-invoice-help">
              Selected: <strong>{invoice ? invoiceNumber : "—"}</strong>
              {invoice && <span>{invoice.name}</span>}
            </div>
            {!invoices.length && (
              <p className="invoice-list-note">No issued tax invoices are available to link.</p>
            )}
          </div>
        </section>

        <section className="panel credit-note-card einvoice-card einvoice-copies-card">
          <header>{title.toUpperCase()} COPIES</header>
          <div className="credit-note-card-body">
            <label className="field">
              <span>Upload one or more PDF or image files (maximum 15 MB each)</span>
              <input
                type="file"
                accept="application/pdf,image/*"
                multiple
                onChange={(event) => {
                  addFiles(event.currentTarget.files);
                  event.currentTarget.value = "";
                }}
              />
            </label>
            {files.length ? (
              <ul className="einvoice-file-list" aria-label={`Selected ${title} copies`}>
                {files.map((file, index) => (
                  <li key={`${file.name}-${file.size}-${index}`}>
                    <span>{file.name}</span>
                    <small>{(file.size / (1024 * 1024)).toFixed(2)} MB</small>
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      onClick={() =>
                        setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))
                      }
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="einvoice-empty-files">No files selected yet.</p>
            )}
          </div>
        </section>

        <section className="panel credit-note-card einvoice-card">
          <header>NOTES (OPTIONAL)</header>
          <div className="credit-note-card-body">
            <label className="field">
              <span>Internal notes</span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={2000}
                placeholder={`Internal notes about this ${title} registration...`}
                rows={4}
              />
            </label>
            <p className="einvoice-demo-note">
              Demo workspace: records and attached files remain in this tab and reset on refresh.
            </p>
          </div>
        </section>

        {error && (
          <p className="einvoice-error" role="alert">
            {error}
          </p>
        )}
        <div className="einvoice-form-footer">
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </>
  );
}
