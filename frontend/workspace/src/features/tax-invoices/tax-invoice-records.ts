import type { DemoRecord } from "../workspace/mock-data";
import { relativeUpdatedLabel } from "../leads/lead-records";
import { createTaxInvoice, fetchTaxInvoices, type ApiTaxInvoice } from "../e-invoices/e-invoice-api";

type Sections = ApiTaxInvoice["details"];
type FieldValue = (section: string, label: string) => string;

const moneyText = /^\d{1,12}(\.\d{1,2})?$/;

/** Parses a typed amount into integer minor units without floating point. */
export function parseMinorUnits(value: string): bigint | null {
  const text = value.replace(/[\s,]/g, "");
  if (!moneyText.test(text)) return null;
  const [whole = "0", fraction = ""] = text.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

export function formatMinorUnits(amount: bigint): string {
  return `${amount / 100n}.${String(amount % 100n).padStart(2, "0")}`;
}

function fieldReader(details: Sections): FieldValue {
  return (section, label) =>
    details.find((item) => item.section === section)?.fields.find((field) => field.label === label)?.value.trim() ?? "";
}

/**
 * The invoice form collects amounts as free text. The API stores subtotal and tax exactly, and the
 * database derives the total, so this reduces the form to those two values or explains what to fix.
 * Subtotal is the taxable value (after any discount). Tax is Grand total minus Subtotal when a grand
 * total is entered, otherwise the sum of CGST, SGST and IGST.
 */
export function deriveInvoiceAmounts(
  details: Sections,
): { subtotal: string; taxAmount: string } | { error: string } {
  const read = fieldReader(details);
  const subtotalText = read("Amount summary", "Subtotal");
  const subtotal = subtotalText ? parseMinorUnits(subtotalText) : null;
  if (subtotal === null) return { error: "Enter the subtotal in Amount summary as a number with up to two decimals." };
  const grandText = read("Amount summary", "Grand total");
  let tax = 0n;
  if (grandText) {
    const grand = parseMinorUnits(grandText);
    if (grand === null) return { error: "Enter the grand total as a number with up to two decimals." };
    if (grand < subtotal) {
      return { error: "The grand total cannot be lower than the subtotal. Enter the subtotal after discounts." };
    }
    tax = grand - subtotal;
  } else {
    for (const label of ["CGST", "SGST", "IGST"]) {
      const text = read("Amount summary", label);
      if (!text) continue;
      const part = parseMinorUnits(text);
      if (part === null) return { error: `Enter ${label} as a number with up to two decimals.` };
      tax += part;
    }
  }
  if (subtotal + tax <= 0n) return { error: "The invoice total must be greater than zero." };
  return { subtotal: formatMinorUnits(subtotal), taxAmount: formatMinorUnits(tax) };
}

export function upsertDetailField(sections: Sections, section: string, label: string, value: string, first = false): Sections {
  const existing = sections.find((item) => item.section === section);
  if (!existing) return [...sections, { section, fields: [{ label, value }] }];
  const others = existing.fields.filter((field) => field.label !== label);
  const fields = first ? [{ label, value }, ...others] : [...others, { label, value }];
  return sections.map((item) => (item === existing ? { section, fields } : item));
}

export function taxInvoiceToRecord(invoice: ApiTaxInvoice, now = Date.now()): DemoRecord {
  let sections: Sections = invoice.details.map((item) => ({ section: item.section, fields: [...item.fields] }));
  sections = upsertDetailField(sections, "Invoice header", "Invoice date", invoice.invoiceDate);
  sections = upsertDetailField(sections, "Invoice header", "Invoice number", invoice.code, true);
  sections = upsertDetailField(sections, "Document type & currency", "Currency", invoice.currency);
  sections = upsertDetailField(sections, "Customer details", "Customer / organization name", invoice.customerName);
  sections = upsertDetailField(sections, "Amount summary", "Subtotal", invoice.subtotal);
  sections = upsertDetailField(sections, "Amount summary", "Grand total", invoice.total);
  const amount = Number(invoice.total);
  const paymentLabel = invoice.payment.overdue && invoice.payment.status !== "Paid" ? `${invoice.payment.status}, overdue` : invoice.payment.status;
  return {
    id: invoice.code,
    name: invoice.customerName,
    detail: [invoice.leadCode, paymentLabel, invoice.eInvoice ? invoice.eInvoice.code : ""].filter(Boolean).join(" · "),
    status: invoice.status,
    owner: invoice.ownerName,
    ownerId: invoice.ownerRef,
    amount: Number.isFinite(amount) ? amount : 0,
    updated: relativeUpdatedLabel(invoice.updatedAt, now),
    kind: "Tax invoice",
    createdAt: invoice.createdAt,
    issuedAt: invoice.createdAt,
    leadId: invoice.leadCode,
    invoiceDetails: sections,
  };
}

export async function fetchTaxInvoiceRecords(signal?: AbortSignal): Promise<DemoRecord[]> {
  const page = await fetchTaxInvoices("limit=200&includeDetails=true", signal);
  const now = Date.now();
  return page.items.map((invoice) => taxInvoiceToRecord(invoice, now));
}

export async function issueTaxInvoice(values: Parameters<typeof createTaxInvoice>[0]): Promise<DemoRecord> {
  return taxInvoiceToRecord(await createTaxInvoice(values));
}
