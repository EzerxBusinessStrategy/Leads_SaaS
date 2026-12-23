import { readDetails, readPaging, type InvoiceDetailSection, type Paging } from "./invoicing-input.js";
import { isCalendarDate, readMoney, readText } from "./tenant-input.js";

export const quotationStatuses = ["Draft", "Sent", "Accepted", "Rejected", "Expired"] as const;
export const quotationTransitions = ["Sent", "Accepted", "Rejected"] as const;
export const quotationDocumentTypes = ["Domestic", "Export"] as const;

export type QuotationStatus = (typeof quotationStatuses)[number];
export type QuotationTransition = (typeof quotationTransitions)[number];
export type QuotationDocumentType = (typeof quotationDocumentTypes)[number];

export type QuotationCreateInput = {
  leadCode: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  documentType: QuotationDocumentType;
  quotationDate: string;
  expiryDate: string;
  currency: string;
  subtotal: string | null;
  taxAmount: string | null;
  details: InvoiceDetailSection[];
};

export const quotationBuckets = ["drafts", "issued"] as const;
export type QuotationBucket = (typeof quotationBuckets)[number];

export type QuotationFilters = {
  search?: string;
  leadCode?: string;
  status?: QuotationStatus;
  bucket?: QuotationBucket;
  currency?: string;
  from?: string;
  to?: string;
  includeDetails?: boolean;
};

export const leadCodePattern = /^LD-\d{1,12}$/;
const quotationCodePattern = /^QT-\d{1,12}$/;
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const currencyPattern = /^[A-Za-z]{3}$/;
const maximumTotal = 1_000_000_000_000;

export const isQuotationCode = (value: string) => quotationCodePattern.test(value);

export function pick<T extends string>(value: unknown, options: readonly T[]): T | null {
  return options.find((option) => option === value) ?? null;
}

export function optionalText(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  return readText(value, max);
}

/**
 * Optional exact amounts shared by the quotation and proforma invoice forms. Tax is entered, not
 * calculated: a subtotal alone means no tax, and tax without a subtotal is refused.
 */
export function readDocumentAmounts(
  body: Record<string, unknown>,
  noun: string,
): { subtotal: string | null; taxAmount: string | null } | string {
  const blank = (value: unknown) => value === undefined || value === null || value === "";
  if (blank(body.subtotal)) {
    return blank(body.taxAmount)
      ? { subtotal: null, taxAmount: null }
      : "Enter the subtotal together with the tax amount.";
  }
  const subtotal = readMoney(body.subtotal);
  if (!subtotal) return `Enter a valid ${noun} subtotal.`;
  const taxAmount = blank(body.taxAmount) ? "0" : readMoney(body.taxAmount);
  if (!taxAmount) return "Enter a valid tax amount.";
  const total = Number(subtotal) + Number(taxAmount);
  if (total <= 0) return `The ${noun} total must be greater than zero.`;
  if (total >= maximumTotal) return `The ${noun} total is too large.`;
  return { subtotal, taxAmount };
}

export function readQuotationCreate(body: Record<string, unknown>): QuotationCreateInput | string {
  if (typeof body.leadCode !== "string" || !leadCodePattern.test(body.leadCode)) {
    return "Choose a lead for this quotation. Create the lead first.";
  }
  const leadCode = body.leadCode;
  const customerName = optionalText(body.customerName, 160);
  if (customerName === null) return "Enter a valid customer name.";
  const customerEmail = optionalText(body.customerEmail, 254);
  if (customerEmail === null || (customerEmail && !emailPattern.test(customerEmail))) {
    return "Enter a valid customer email address.";
  }
  const subject = optionalText(body.subject, 200);
  if (subject === null) return "Enter a valid subject.";
  const documentType =
    body.documentType === undefined || body.documentType === ""
      ? "Domestic"
      : pick(body.documentType, quotationDocumentTypes);
  if (!documentType) return "Choose Domestic or Export as the document type.";
  if (typeof body.quotationDate !== "string" || !isCalendarDate(body.quotationDate)) {
    return "Choose a valid quotation date.";
  }
  if (typeof body.expiryDate !== "string" || !isCalendarDate(body.expiryDate)) {
    return "Choose a valid expiry date.";
  }
  if (body.expiryDate < body.quotationDate) return "The expiry date must be on or after the quotation date.";
  let currency = "INR";
  if (body.currency !== undefined && body.currency !== "") {
    const text = readText(body.currency, 3);
    if (!text || !currencyPattern.test(text)) return "Enter a valid three-letter currency code.";
    currency = text.toUpperCase();
  }
  const amounts = readDocumentAmounts(body, "quotation");
  if (typeof amounts === "string") return amounts;
  const details = readDetails(body.details);
  if (!details) return "The quotation details are not valid.";
  return {
    leadCode,
    customerName,
    customerEmail,
    subject,
    documentType,
    quotationDate: body.quotationDate,
    expiryDate: body.expiryDate,
    currency,
    ...amounts,
    details,
  };
}

export function readQuotationStatusChange(body: Record<string, unknown>): { status: QuotationTransition } | string {
  const status = pick(body.status, quotationTransitions);
  return status ? { status } : "Choose Sent, Accepted, or Rejected.";
}

export const proformaDecisions = ["yes", "no"] as const;
export type ProformaDecision = (typeof proformaDecisions)[number];

export function readProformaDecision(body: Record<string, unknown>): { decision: ProformaDecision } | string {
  const decision = typeof body.decision === "string" ? body.decision.trim().toLowerCase() : "";
  const picked = pick(decision, proformaDecisions);
  return picked ? { decision: picked } : "Choose Yes or No.";
}

function single(query: Record<string, unknown>, key: string): string | undefined | null {
  const value = query[key];
  if (value === undefined || value === "") return undefined;
  return typeof value === "string" ? value : null;
}

export function readQuotationFilters(query: Record<string, unknown>): QuotationFilters | string {
  const filters: QuotationFilters = {};
  const search = single(query, "search");
  if (search === null) return "Enter valid search text.";
  if (search !== undefined) {
    const text = readText(search, 100);
    if (!text) return "Enter valid search text.";
    filters.search = text;
  }
  const leadCode = single(query, "leadCode");
  if (leadCode === null || (leadCode !== undefined && !leadCodePattern.test(leadCode))) return "Choose a valid lead.";
  if (leadCode !== undefined) filters.leadCode = leadCode;
  const status = single(query, "status");
  if (status === null) return "Choose a valid status.";
  if (status !== undefined) {
    const picked = pick(status, quotationStatuses);
    if (!picked) return "Choose a valid status.";
    filters.status = picked;
  }
  const bucket = single(query, "bucket");
  if (bucket === null) return "Choose a valid quotation list.";
  if (bucket !== undefined) {
    const picked = pick(bucket, quotationBuckets);
    if (!picked) return "Choose a valid quotation list.";
    filters.bucket = picked;
  }
  const currency = single(query, "currency");
  if (currency === null || (currency !== undefined && !currencyPattern.test(currency))) {
    return "Choose a valid currency.";
  }
  if (currency !== undefined) filters.currency = currency.toUpperCase();
  for (const key of ["from", "to"] as const) {
    const value = single(query, key);
    if (value === null || (value !== undefined && !isCalendarDate(value))) return "Choose a valid date range.";
    if (value !== undefined) filters[key] = value;
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    return "The start date must be on or before the end date.";
  }
  const details = single(query, "includeDetails");
  if (details === null || (details !== undefined && details !== "true" && details !== "false")) {
    return "Choose a valid filter.";
  }
  if (details !== undefined) filters.includeDetails = details === "true";
  return filters;
}

export function readQuotationPaging(query: Record<string, unknown>): Paging | string {
  return readPaging(query, 25, 200);
}
