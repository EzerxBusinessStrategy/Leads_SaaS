import type { DemoRecord } from "../workspace/mock-data";
import { relativeUpdatedLabel } from "../leads/lead-records";
import { deriveInvoiceAmounts, upsertDetailField } from "../tax-invoices/tax-invoice-records";
import {
  createQuotation,
  deleteQuotation,
  fetchQuotations,
  recordProformaDecision,
  setQuotationStatus,
  updateQuotation,
  type ApiQuotation,
} from "./quotation-api";

type Sections = ApiQuotation["details"];
type CreateRequest = Parameters<typeof createQuotation>[0];

const amountLabels = ["Subtotal", "CGST", "SGST", "IGST", "Grand total"];

export const quotationLeadCode = /^LD-\d{1,12}$/;

/** The status a user sees: a Draft or Sent quotation past its expiry date reads as Expired. */
export function quotationDisplayStatus(quotation: Pick<ApiQuotation, "status" | "expired">): string {
  if (quotation.expired) return "Expired";
  return quotation.status === "Rejected" ? "Denied" : quotation.status;
}

/** The next status a user can move a quotation to from the status shown, or none. */
export function quotationNextStatuses(status: string): Array<"Sent" | "Accepted" | "Rejected"> {
  if (status === "Draft") return ["Sent"];
  if (status === "Sent") return ["Accepted", "Rejected"];
  return [];
}

/**
 * Maps a stored quotation into the record shape the rest of the workspace (lead journey,
 * proforma and tax invoice source pickers, record details) already reads. The saved form sections
 * are kept as they were entered; stored values override the matching display fields.
 */
export function quotationToRecord(quotation: ApiQuotation, now = Date.now()): DemoRecord {
  let sections: Sections = quotation.details.map((item) => ({ section: item.section, fields: [...item.fields] }));
  sections = upsertDetailField(sections, "Quotation details", "Quotation number", quotation.code, true);
  sections = upsertDetailField(sections, "Quotation details", "Quotation date", quotation.quotationDate);
  sections = upsertDetailField(sections, "Quotation details", "Expiry date", quotation.expiryDate);
  sections = upsertDetailField(sections, "Document type and currency", "Document type", quotation.documentType);
  sections = upsertDetailField(sections, "Document type and currency", "Currency", quotation.currency);
  sections = upsertDetailField(sections, "Customer details", "Customer / organization name", quotation.customerName);
  if (quotation.customerEmail) {
    sections = upsertDetailField(sections, "Customer details", "Customer email", quotation.customerEmail);
  }
  if (quotation.subtotal !== null && quotation.total !== null) {
    sections = upsertDetailField(sections, "Amount summary", "Subtotal", quotation.subtotal);
    sections = upsertDetailField(sections, "Amount summary", "Grand total", quotation.total);
  }
  const amount = Number(quotation.total ?? 0);
  return {
    id: quotation.code,
    name: quotation.customerName,
    detail: quotation.subject || "Quotation",
    status: quotationDisplayStatus(quotation),
    owner: quotation.ownerName,
    ownerId: quotation.ownerRef,
    amount: Number.isFinite(amount) ? amount : 0,
    updated: relativeUpdatedLabel(quotation.updatedAt, now),
    kind: "Quotation",
    createdAt: quotation.createdAt,
    ...(quotation.leadCode ? { leadId: quotation.leadCode } : {}),
    invoiceDetails: sections,
    quotation: {
      date: quotation.quotationDate,
      expiry: quotation.expiryDate,
      currency: quotation.currency,
      documentType: quotation.documentType,
      total: quotation.total ?? "",
      email: quotation.customerEmail,
    },
  };
}

/**
 * Turns the quotation form output into an API request, or explains what to fix. Amounts are optional,
 * but when any is entered they must reduce to an exact subtotal and tax (see deriveInvoiceAmounts).
 */
export function buildQuotationRequest(record: DemoRecord): { request: CreateRequest } | { error: string } {
  const details = record.invoiceDetails ?? [];
  const read = (section: string, label: string) =>
    details.find((item) => item.section === section)?.fields.find((field) => field.label === label)?.value.trim() ?? "";
  const quotation = record.quotation;
  if (!quotation?.date || !quotation.expiry) return { error: "Enter the quotation and expiry dates." };
  if (quotation.expiry < quotation.date) return { error: "The expiry date must be on or after the quotation date." };
  if (!record.leadId || !quotationLeadCode.test(record.leadId)) {
    return { error: "Choose a lead for this quotation. Create the lead first." };
  }
  const hasAmounts = amountLabels.some((label) => read("Amount summary", label));
  let amounts: { subtotal: string; taxAmount: string } | null = null;
  if (hasAmounts) {
    const derived = deriveInvoiceAmounts(details);
    if ("error" in derived) return { error: derived.error.replace(/invoice/g, "quotation") };
    amounts = derived;
  }
  const subject = read("Customer details", "Subject");
  const email = quotation.email.trim();
  return {
    request: {
      leadCode: record.leadId,
      customerName: record.name,
      ...(email ? { customerEmail: email } : {}),
      ...(subject ? { subject } : {}),
      documentType: quotation.documentType === "Export" ? "Export" : "Domestic",
      quotationDate: quotation.date,
      expiryDate: quotation.expiry,
      ...(quotation.currency ? { currency: quotation.currency } : {}),
      ...(amounts ?? {}),
      details: details.filter((section) => section.fields.length > 0),
    },
  };
}

export async function fetchQuotationRecords(signal?: AbortSignal): Promise<DemoRecord[]> {
  const page = await fetchQuotations("limit=200&includeDetails=true", signal);
  const now = Date.now();
  return page.items.map((quotation) => quotationToRecord(quotation, now));
}

export async function saveQuotation(request: CreateRequest): Promise<DemoRecord> {
  return quotationToRecord(await createQuotation(request));
}

export async function saveQuotationDraft(code: string | undefined, request: CreateRequest): Promise<DemoRecord> {
  return quotationToRecord(code ? await updateQuotation(code, request) : await createQuotation(request));
}

export async function removeQuotationDraft(code: string): Promise<void> {
  await deleteQuotation(code);
}

export async function moveQuotation(code: string, status: "Sent" | "Accepted" | "Rejected"): Promise<DemoRecord> {
  return quotationToRecord(await setQuotationStatus(code, status));
}

export function quotationStoredStatus(record: DemoRecord): string {
  if (record.status === "Denied") return "Rejected";
  if (record.status === "Expired") return "Expired";
  return record.status;
}

export async function saveProformaDecision(code: string, decision: "yes" | "no") {
  return recordProformaDecision(code, decision);
}
