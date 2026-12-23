import type { DemoRecord } from "../workspace/mock-data";
import { relativeUpdatedLabel } from "../leads/lead-records";
import { quotationLeadCode } from "../quotations/quotation-records";
import { deriveInvoiceAmounts, upsertDetailField } from "../tax-invoices/tax-invoice-records";
import { createProforma, fetchProformas, setProformaStatus, type ApiProforma } from "./proforma-api";

type Sections = ApiProforma["details"];
type CreateRequest = Parameters<typeof createProforma>[0];

const amountLabels = ["Subtotal", "CGST", "SGST", "IGST", "Grand total"];
const quotationCodePattern = /^QT-\d{1,12}$/;

/** The next statuses a user can move a proforma invoice to from the status shown. */
export function proformaNextStatuses(status: string): Array<"Issued" | "Cancelled"> {
  if (status === "Draft") return ["Issued", "Cancelled"];
  if (status === "Issued") return ["Cancelled"];
  return [];
}

/**
 * Maps a stored proforma invoice into the record shape the rest of the workspace (record details,
 * tax invoice source picker) already reads. The saved form sections are kept as they were entered;
 * stored values override the matching display fields.
 */
export function proformaToRecord(proforma: ApiProforma, now = Date.now()): DemoRecord {
  let sections: Sections = proforma.details.map((item) => ({ section: item.section, fields: [...item.fields] }));
  sections = upsertDetailField(sections, "Invoice header", "Invoice number", proforma.code, true);
  sections = upsertDetailField(sections, "Invoice header", "Dated", proforma.proformaDate);
  if (proforma.quotationCode) {
    sections = upsertDetailField(sections, "Reference details", "Quotation reference number", proforma.quotationCode);
  }
  sections = upsertDetailField(sections, "Document type and currency", "Document type", proforma.documentType);
  sections = upsertDetailField(sections, "Document type and currency", "Currency", proforma.currency);
  sections = upsertDetailField(sections, "Customer details", "Customer / organization name", proforma.customerName);
  if (proforma.customerEmail) {
    sections = upsertDetailField(sections, "Customer details", "Customer email", proforma.customerEmail);
  }
  if (proforma.subtotal !== null && proforma.total !== null) {
    sections = upsertDetailField(sections, "Amount summary", "Subtotal", proforma.subtotal);
    sections = upsertDetailField(sections, "Amount summary", "Grand total", proforma.total);
  }
  const amount = Number(proforma.total ?? 0);
  return {
    id: proforma.code,
    name: proforma.customerName,
    detail: proforma.subject || "Proforma invoice",
    status: proforma.status,
    owner: proforma.ownerName,
    ownerId: proforma.ownerRef,
    amount: Number.isFinite(amount) ? amount : 0,
    updated: relativeUpdatedLabel(proforma.updatedAt, now),
    kind: "Proforma invoice",
    createdAt: proforma.createdAt,
    ...(proforma.leadCode ? { leadId: proforma.leadCode } : {}),
    ...(proforma.quotationCode ? { quotationId: proforma.quotationCode } : {}),
    invoiceDetails: sections,
    quotation: {
      date: proforma.proformaDate,
      expiry: "",
      currency: proforma.currency,
      documentType: proforma.documentType,
      total: proforma.total ?? "",
      email: proforma.customerEmail,
    },
  };
}

/**
 * Turns the proforma form output into an API request, or explains what to fix. Amounts are optional,
 * but when any is entered they must reduce to an exact subtotal and tax (see deriveInvoiceAmounts).
 */
export function buildProformaRequest(record: DemoRecord): { request: CreateRequest } | { error: string } {
  const details = record.invoiceDetails ?? [];
  const read = (section: string, label: string) =>
    details.find((item) => item.section === section)?.fields.find((field) => field.label === label)?.value.trim() ?? "";
  const proforma = record.quotation;
  if (!proforma?.date) return { error: "Enter the proforma invoice date." };
  if (!record.leadId || !quotationLeadCode.test(record.leadId)) {
    return { error: "Choose a lead for this proforma invoice." };
  }
  if (!record.quotationId || !quotationCodePattern.test(record.quotationId)) {
    return { error: "Choose a quotation for this proforma invoice." };
  }
  const hasAmounts = amountLabels.some((label) => read("Amount summary", label));
  let amounts: { subtotal: string; taxAmount: string } | null = null;
  if (hasAmounts) {
    const derived = deriveInvoiceAmounts(details);
    if ("error" in derived) return { error: derived.error };
    amounts = derived;
  }
  const subject = read("Customer details", "Subject");
  const email = proforma.email.trim();
  return {
    request: {
      leadCode: record.leadId,
      quotationCode: record.quotationId,
      customerName: record.name,
      ...(email ? { customerEmail: email } : {}),
      ...(subject ? { subject } : {}),
      documentType: proforma.documentType === "Export" ? "Export" : "Domestic",
      proformaDate: proforma.date,
      ...(proforma.currency ? { currency: proforma.currency } : {}),
      ...(amounts ?? {}),
      details: details.filter((section) => section.fields.length > 0),
    },
  };
}

export async function fetchProformaRecords(signal?: AbortSignal): Promise<DemoRecord[]> {
  const page = await fetchProformas("limit=200&includeDetails=true", signal);
  const now = Date.now();
  return page.items.map((proforma) => proformaToRecord(proforma, now));
}

export async function saveProforma(request: CreateRequest): Promise<DemoRecord> {
  return proformaToRecord(await createProforma(request));
}

export async function moveProforma(code: string, status: "Issued" | "Cancelled"): Promise<DemoRecord> {
  return proformaToRecord(await setProformaStatus(code, status));
}