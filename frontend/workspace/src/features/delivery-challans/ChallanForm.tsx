"use client";

import type { Dispatch, FormEvent, SetStateAction } from "react";
import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";
import type { ChallanPrefill } from "./challan-api";
import {
  blankItem,
  displayDate,
  hasDispatchableQuantity,
  isFullyDispatched,
  itemFromLine,
  type ChallanDraft,
  type ChallanItemDraft,
  type ChallanStamp,
} from "./challan-model";

type TextKey = Exclude<keyof ChallanDraft, "items">;
type ItemTextKey = Exclude<keyof ChallanItemDraft, "invoiceLine" | "remaining">;

const itemColumns: Array<{ key: ItemTextKey; label: string; type?: "date" }> = [
  { key: "orderMemoNumber", label: "Order / memo no." },
  { key: "date", label: "Date", type: "date" },
  { key: "quantity", label: "Quantity" },
  { key: "unit", label: "Unit" },
  { key: "name", label: "Item name" },
  { key: "deviceNumber", label: "Device no." },
  { key: "manufacturingDate", label: "Manufacturing date", type: "date" },
  { key: "warrantyPeriod", label: "Warranty period" },
  { key: "hsnCode", label: "HSN code" },
];

export function ChallanForm({
  prefill,
  draft,
  setDraft,
  stamps,
  saving,
  error,
  onSubmit,
  onReset,
}: {
  prefill: ChallanPrefill;
  draft: ChallanDraft;
  setDraft: Dispatch<SetStateAction<ChallanDraft>>;
  stamps: ChallanStamp[];
  saving: boolean;
  error: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onReset: () => void;
}) {
  const fullyDispatched = isFullyDispatched(prefill);
  const set = (key: TextKey, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  const updateItem = (index: number, key: ItemTextKey, value: string) =>
    setDraft((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => (itemIndex === index ? { ...item, [key]: value } : item)),
    }));
  const chooseLine = (index: number, value: string) =>
    setDraft((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        const line = prefill.lines.find((candidate) => String(candidate.line) === value);
        return line ? itemFromLine(line, prefill) : { ...item, invoiceLine: null, remaining: null };
      }),
    }));
  const stamp = stamps.find((candidate) => candidate.id === draft.signatureStamp);
  const { invoice, lead } = prefill;

  return (
    <form id="challan-create" className="challan-form" onSubmit={onSubmit}>
      <section className="panel challan-section" data-tour="challan-details">
        <div className="challan-section-heading">
          <h2>Challan details</h2>
          <button type="button" className="challan-link-button" onClick={onReset}>
            Reset from invoice
          </button>
        </div>
        <div className="challan-grid challan-grid-three">
          <div className="field">
            <span>Challan number</span>
            <output>Assigned when saved (DC-000001 onwards)</output>
          </div>
          <label className="field">
            <span>
              Date <span aria-hidden="true">*</span>
            </span>
            <input type="date" value={draft.challanDate} onChange={(event) => set("challanDate", event.target.value)} required />
          </label>
          <div className="field">
            <span>Tax invoice</span>
            <output>
              {invoice.code} · {displayDate(invoice.date)} · {formatInvoiceMoney(invoice.total, invoice.currency)}
            </output>
          </div>
        </div>
        {prefill.challans.length > 0 && (
          <p className="challan-selected-customer">
            Earlier challans for this invoice:{" "}
            {prefill.challans.map((challan) => `${challan.code} (${challan.status.toLowerCase()}, ${displayDate(challan.date)})`).join(", ")}
          </p>
        )}
      </section>

      <section className="panel challan-section">
        <div className="challan-section-heading">
          <h2>Customer and delivery address</h2>
          <span>
            Lead {lead.code} · {lead.name || lead.organization}
          </span>
        </div>
        <div className="challan-grid challan-grid-three">
          <div className="field">
            <span>Customer</span>
            <output>{invoice.customerName || lead.organization || "—"}</output>
          </div>
          <div className="field">
            <span>Lead email</span>
            <output>{lead.email || "—"}</output>
          </div>
          <div className="field">
            <span>Lead phone</span>
            <output>{lead.phone || "—"}</output>
          </div>
          <label className="field challan-span-two">
            <span>Billing address</span>
            <textarea rows={3} maxLength={500} value={draft.billingAddress} onChange={(event) => set("billingAddress", event.target.value)} />
          </label>
          <label className="field">
            <span>Shipping address</span>
            <textarea rows={3} maxLength={500} value={draft.shippingAddress} onChange={(event) => set("shippingAddress", event.target.value)} />
          </label>
          <label className="field">
            <span>Contact person</span>
            <input value={draft.contactPerson} maxLength={160} onChange={(event) => set("contactPerson", event.target.value)} />
          </label>
          <label className="field">
            <span>Contact mobile</span>
            <input type="tel" value={draft.contactMobile} maxLength={40} onChange={(event) => set("contactMobile", event.target.value)} />
          </label>
        </div>
      </section>

      <section className="panel challan-section">
        <div className="challan-section-heading">
          <h2>Dispatch</h2>
        </div>
        <div className="challan-grid challan-grid-three">
          <label className="field">
            <span>Dispatched through</span>
            <input value={draft.dispatchedThrough} maxLength={160} placeholder="Courier or transporter" onChange={(event) => set("dispatchedThrough", event.target.value)} />
          </label>
          <label className="field">
            <span>Destination</span>
            <input value={draft.destination} maxLength={160} onChange={(event) => set("destination", event.target.value)} />
          </label>
          <label className="field">
            <span>Tracking / docket number</span>
            <input value={draft.trackingNumber} maxLength={80} onChange={(event) => set("trackingNumber", event.target.value)} />
          </label>
        </div>
      </section>

      <section className="panel challan-section">
        <div className="challan-section-heading">
          <h2>Dispatch from</h2>
          <span>From the invoice’s company information</span>
        </div>
        <div className="challan-grid challan-grid-three">
          <label className="field">
            <span>Company name</span>
            <input value={draft.senderName} maxLength={160} onChange={(event) => set("senderName", event.target.value)} />
          </label>
          <label className="field">
            <span>Business type</span>
            <input value={draft.senderBusinessType} maxLength={120} onChange={(event) => set("senderBusinessType", event.target.value)} />
          </label>
          <label className="field">
            <span>Phone</span>
            <input type="tel" value={draft.senderPhone} maxLength={40} onChange={(event) => set("senderPhone", event.target.value)} />
          </label>
          <label className="field challan-span-three">
            <span>Company address</span>
            <textarea rows={2} maxLength={500} value={draft.senderAddress} onChange={(event) => set("senderAddress", event.target.value)} />
          </label>
        </div>
      </section>

      <section className="panel challan-section" data-tour="challan-items">
        <div className="challan-section-heading">
          <h2>Dispatch items</h2>
          <span>Quantities are limited to what the invoice still has left</span>
        </div>
        {prefill.lines.length > 0 && (
          <div className="challan-table-wrap">
            <table className="challan-list-table challan-lines-table">
              <caption className="challan-intro">Goods on invoice {invoice.code}</caption>
              <thead>
                <tr>
                  <th>Line</th>
                  <th>Item</th>
                  <th>Invoiced</th>
                  <th>Already dispatched</th>
                  <th>Left to dispatch</th>
                </tr>
              </thead>
              <tbody>
                {prefill.lines.map((line) => (
                  <tr key={line.line}>
                    <td>{line.line}</td>
                    <td>{[line.name, line.description].filter(Boolean).join(" — ") || "—"}</td>
                    <td>{line.quantityText || line.quantity || "—"}</td>
                    <td>{line.dispatched}</td>
                    <td>
                      {line.remaining ?? "Not measurable"}
                      {!hasDispatchableQuantity(line) && <span className="einv-badge einv-badge--muted"> Done</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {fullyDispatched && (
          <p className="challan-error" role="alert">
            Every line on this invoice has already been dispatched. Cancel an earlier challan to free its quantity.
          </p>
        )}
        <div className="challan-table-wrap">
          <table className="challan-table">
            <thead>
              <tr>
                <th>Invoice line</th>
                {itemColumns.map((column) => (
                  <th key={column.key}>{column.label}</th>
                ))}
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {draft.items.map((item, index) => (
                <tr key={index}>
                  <td>
                    <select
                      aria-label={`Item ${index + 1} invoice line`}
                      value={item.invoiceLine === null ? "" : String(item.invoiceLine)}
                      onChange={(event) => chooseLine(index, event.target.value)}
                    >
                      <option value="">Other item</option>
                      {prefill.lines.map((line) => (
                        <option key={line.line} value={line.line}>
                          Line {line.line}
                          {line.remaining !== null ? ` (${line.remaining} left)` : ""}
                        </option>
                      ))}
                    </select>
                  </td>
                  {itemColumns.map((column) => (
                    <td key={column.key}>
                      <input
                        aria-label={`Item ${index + 1} ${column.label.toLowerCase()}`}
                        type={column.type ?? "text"}
                        inputMode={column.key === "quantity" ? "decimal" : undefined}
                        value={item[column.key]}
                        maxLength={column.key === "name" ? 200 : 120}
                        onChange={(event) => updateItem(index, column.key, event.target.value)}
                      />
                      {column.key === "quantity" && item.remaining !== null && <small>max {item.remaining}</small>}
                    </td>
                  ))}
                  <td>
                    <button
                      className="challan-remove-item"
                      type="button"
                      aria-label={`Remove item ${index + 1}`}
                      disabled={draft.items.length === 1}
                      onClick={() => setDraft((current) => ({ ...current, items: current.items.filter((_, itemIndex) => itemIndex !== index) }))}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          className="leads-action-secondary challan-add-item"
          onClick={() =>
            setDraft((current) => ({
              ...current,
              items: [...current.items, { ...blankItem(), orderMemoNumber: prefill.details.orderNumber }],
            }))
          }
        >
          + Add item
        </button>
      </section>

      <section className="panel challan-section">
        <div className="challan-section-heading">
          <h2>Authorized signatory</h2>
        </div>
        <div className="challan-grid challan-grid-three">
          <label className="field">
            <span>Name</span>
            <input value={draft.signatoryName} maxLength={120} onChange={(event) => set("signatoryName", event.target.value)} />
          </label>
          <label className="field">
            <span>Title</span>
            <input value={draft.signatoryTitle} maxLength={120} onChange={(event) => set("signatoryTitle", event.target.value)} />
          </label>
          <label className="field">
            <span>PDF signature stamp</span>
            <select value={draft.signatureStamp} onChange={(event) => set("signatureStamp", event.target.value)}>
              <option value="">No stamp</option>
              {stamps.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                  {option.isDefault ? " (default)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="field challan-span-three">
            <span>Notes</span>
            <textarea rows={2} maxLength={2000} value={draft.notes} onChange={(event) => set("notes", event.target.value)} />
          </label>
        </div>
        {stamp && (
          <div className="challan-signature-preview">
            <span>Signature preview</span>
            <img src={stamp.preview} alt="Selected signature stamp" />
          </div>
        )}
        {!stamps.length && <p className="settings-note">Upload signature stamps in Admin → Signatures.</p>}
      </section>

      {error && (
        <p className="challan-error" role="alert">
          {error}
        </p>
      )}
      <div className="challan-actions">
        <button type="submit" className="leads-action-primary" disabled={saving || fullyDispatched} data-tour="challan-save">
          {saving ? "Saving…" : "Save & download PDF"}
        </button>
      </div>
    </form>
  );
}