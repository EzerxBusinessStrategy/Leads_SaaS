import { readDetails, readPaging, type InvoiceDetailSection, type Paging } from "./invoicing-input.js";
import {
  currencyPattern,
  emailPattern,
  isQuotationCode,
  leadCodePattern,
  optionalText,
  pick,
  quotationDocumentTypes,
  readDocumentAmounts,
  type QuotationDocumentType,
} from "./quotation-input.js";
import { isCalendarDate, readText } from "./tenant-input.js";

export const proformaStatuses = ["Draft", "Issued", "Cancelled"] as const;
export const proformaTransitions = ["Issued", "Cancelled"] as const;

export type ProformaStatus = (typeof proformaStatuses)[number];
export type ProformaTransition = (typeof proformaTransitions)[number];

export type ProformaCreateInput = {
  leadCode: string;
  quotationCode: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  documentType: QuotationDocumentType;
  proformaDate: string;
  currency: string;
  subtotal: string | null;
  taxAmount: string | null;
  details: InvoiceDetailSection[];
};

export type ProformaFilters = {
  search?: string;
  leadCode?: string;
  quotationCode?: string;
  status?: ProformaStatus;
  currency?: string;
  from?: string;
  to?: string;
  includeDetails?: boolean;
};

const proformaCodePattern = /^PI-\d{1,12}$/;

export const isProformaCode = (value: string) => proformaCodePattern.test(value);

export function readProformaCreate(body: Record<string, unknown>): ProformaCreateInput | string {
  if (typeof body.leadCode !== "string" || !leadCodePattern.test(body.leadCode)) {
    return "Choose a lead for this proforma invoice.";
  }
  if (typeof body.quotationCode !== "string" || !isQuotationCode(body.quotationCode)) {
    return "Choose a quotation for this proforma invoice.";
  }
  const leadCode = body.leadCode;
  const quotationCode = body.quotationCode;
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
  if (typeof body.proformaDate !== "string" || !isCalendarDate(body.proformaDate)) {
    return "Choose a valid proforma invoice date.";
  }
  let currency = "INR";
  if (body.currency !== undefined && body.currency !== "") {
    const text = readText(body.currency, 3);
    if (!text || !currencyPattern.test(text)) return "Enter a valid three-letter currency code.";
    currency = text.toUpperCase();
  }
  const amounts = readDocumentAmounts(body, "proforma invoice");
  if (typeof amounts === "string") return amounts;
  const details = readDetails(body.details);
  if (!details) return "The proforma invoice details are not valid.";
  return {
    leadCode,
    quotationCode,
    customerName,
    customerEmail,
    subject,
    documentType,
    proformaDate: body.proformaDate,
    currency,
    ...amounts,
    details,
  };
}

export function readProformaStatusChange(body: Record<string, unknown>): { status: ProformaTransition } | string {
  const status = pick(body.status, proformaTransitions);
  return status ? { status } : "Choose Issued or Cancelled.";
}

function single(query: Record<string, unknown>, key: string): string | undefined | null {
  const value = query[key];
  if (value === undefined || value === "") return undefined;
  return typeof value === "string" ? value : null;
}

export function readProformaFilters(query: Record<string, unknown>): ProformaFilters | string {
  const filters: ProformaFilters = {};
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
  const quotationCode = single(query, "quotationCode");
  if (quotationCode === null || (quotationCode !== undefined && !isQuotationCode(quotationCode))) {
    return "Choose a valid quotation.";
  }
  if (quotationCode !== undefined) filters.quotationCode = quotationCode;
  const status = single(query, "status");
  if (status === null) return "Choose a valid status.";
  if (status !== undefined) {
    const picked = pick(status, proformaStatuses);
    if (!picked) return "Choose a valid status.";
    filters.status = picked;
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

export function readProformaPaging(query: Record<string, unknown>): Paging | string {
  return readPaging(query, 25, 200);
}