import { isCalendarDate, readMoney, readText } from "./tenant-input.js";

export type InvoiceDetailField = { label: string; value: string };
export type InvoiceDetailSection = { section: string; fields: InvoiceDetailField[] };

export type TaxInvoiceCreateInput = {
  leadCode: string;
  invoiceDate: string;
  dueDate: string | null;
  customerName: string;
  currency: string;
  subtotal: string;
  taxAmount: string;
  notes: string;
  details: InvoiceDetailSection[];
};

export type EInvoiceCreateInput = {
  taxInvoiceCode: string;
  irn: string | null;
  ackNumber: string | null;
  ackDate: string | null;
  notes: string;
};

export const taxInvoiceStatuses = ["Issued", "Cancelled"] as const;
export const eInvoiceStatuses = ["Registered", "Cancelled"] as const;
export const invoicePaymentStatuses = ["Paid", "Partially paid", "Unpaid", "Overdue"] as const;
export const eInvoicePresence = ["with", "without"] as const;

export type TaxInvoiceFilters = {
  search?: string;
  leadCode?: string;
  status?: (typeof taxInvoiceStatuses)[number];
  paymentStatus?: (typeof invoicePaymentStatuses)[number];
  eInvoice?: (typeof eInvoicePresence)[number];
  eligible?: boolean;
  includeDetails?: boolean;
  from?: string;
  to?: string;
  timezone?: string;
};

export type EInvoiceFilters = {
  search?: string;
  leadCode?: string;
  status?: (typeof eInvoiceStatuses)[number];
  paymentStatus?: (typeof invoicePaymentStatuses)[number];
  owner?: string;
  from?: string;
  to?: string;
  timezone?: string;
};

export type Paging = { limit: number; offset: number };

const leadCodePattern = /^LD-\d{1,12}$/;
const taxInvoiceCodePattern = /^INV-\d{1,12}$/;
const eInvoiceCodePattern = /^EI-\d{1,12}$/;
const irnPattern = /^[0-9a-f]{64}$/;
const timezonePattern = /^[A-Za-z0-9_+\-/]{1,64}$/;
const maxSections = 40;
const maxFieldsPerSection = 200;
const maxDetailsBytes = 60_000;

export const isEInvoiceCode = (value: string) => eInvoiceCodePattern.test(value);

function readOptionalText(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  return readText(value, max);
}

export function readDetails(value: unknown): InvoiceDetailSection[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maxSections) return null;
  const sections: InvoiceDetailSection[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const { section, fields } = item as Record<string, unknown>;
    const title = readText(section, 80);
    if (!title || !Array.isArray(fields) || fields.length > maxFieldsPerSection) return null;
    const cleanFields: InvoiceDetailField[] = [];
    for (const field of fields) {
      if (!field || typeof field !== "object" || Array.isArray(field)) return null;
      const { label, value: fieldValue } = field as Record<string, unknown>;
      const cleanLabel = readText(label, 80);
      const cleanValue = readText(fieldValue ?? "", 500);
      if (!cleanLabel || cleanValue === null) return null;
      cleanFields.push({ label: cleanLabel, value: cleanValue });
    }
    sections.push({ section: title, fields: cleanFields });
  }
  if (JSON.stringify(sections).length > maxDetailsBytes) return null;
  return sections;
}

export function readTaxInvoiceCreate(body: Record<string, unknown>): TaxInvoiceCreateInput | string {
  if (typeof body.leadCode !== "string" || !leadCodePattern.test(body.leadCode)) {
    return "Choose the lead this invoice belongs to.";
  }
  if (typeof body.invoiceDate !== "string" || !isCalendarDate(body.invoiceDate)) {
    return "Choose a valid invoice date.";
  }
  let dueDate: string | null = null;
  if (body.dueDate !== undefined && body.dueDate !== null && body.dueDate !== "") {
    if (typeof body.dueDate !== "string" || !isCalendarDate(body.dueDate)) return "Choose a valid due date.";
    if (body.dueDate < body.invoiceDate) return "The due date must be on or after the invoice date.";
    dueDate = body.dueDate;
  }
  const customerName = readOptionalText(body.customerName, 160);
  if (customerName === null) return "Enter a valid customer name.";
  let currency = "INR";
  if (body.currency !== undefined && body.currency !== "") {
    const text = readText(body.currency, 3);
    if (!text || !/^[A-Za-z]{3}$/.test(text)) return "Enter a valid three-letter currency code.";
    currency = text.toUpperCase();
  }
  const subtotal = readMoney(body.subtotal);
  if (!subtotal) return "Enter a valid invoice subtotal.";
  const taxAmount = body.taxAmount === undefined || body.taxAmount === "" ? "0" : readMoney(body.taxAmount);
  if (!taxAmount) return "Enter a valid tax amount.";
  if (Number(subtotal) + Number(taxAmount) <= 0) return "The invoice total must be greater than zero.";
  const notes = readOptionalText(body.notes, 2000);
  if (notes === null) return "Enter valid invoice notes.";
  const details = readDetails(body.details);
  if (!details) return "The invoice details are not valid.";
  return { leadCode: body.leadCode, invoiceDate: body.invoiceDate, dueDate, customerName, currency, subtotal, taxAmount, notes, details };
}

export function readEInvoiceCreate(body: Record<string, unknown>): EInvoiceCreateInput | string {
  if (typeof body.taxInvoiceCode !== "string" || !taxInvoiceCodePattern.test(body.taxInvoiceCode)) {
    return "Choose the tax invoice to register.";
  }
  let irn: string | null = null;
  if (body.irn !== undefined && body.irn !== null && body.irn !== "") {
    const text = typeof body.irn === "string" ? body.irn.trim().toLowerCase() : "";
    if (!irnPattern.test(text)) return "The IRN must be a 64-character hexadecimal value.";
    irn = text;
  }
  let ackNumber: string | null = null;
  if (body.ackNumber !== undefined && body.ackNumber !== null && body.ackNumber !== "") {
    ackNumber = readText(body.ackNumber, 40);
    if (!ackNumber) return "Enter a valid acknowledgement number.";
  }
  let ackDate: string | null = null;
  if (body.ackDate !== undefined && body.ackDate !== null && body.ackDate !== "") {
    if (typeof body.ackDate !== "string" || !isCalendarDate(body.ackDate)) {
      return "Choose a valid acknowledgement date.";
    }
    ackDate = body.ackDate;
  }
  const notes = readOptionalText(body.notes, 2000);
  if (notes === null) return "Enter valid notes.";
  return { taxInvoiceCode: body.taxInvoiceCode, irn, ackNumber, ackDate, notes };
}

export function readEInvoiceCancel(body: Record<string, unknown>): { reason: string } | string {
  const reason = readText(body.reason, 300);
  return reason ? { reason } : "Enter the reason for cancelling this e-invoice.";
}

function readPick<T extends string>(value: unknown, options: readonly T[]): T | null {
  return options.find((option) => option === value) ?? null;
}

type FilterValue = string | undefined;
function single(query: Record<string, unknown>, key: string): FilterValue | null {
  const value = query[key];
  if (value === undefined || value === "") return undefined;
  return typeof value === "string" ? value : null;
}

function readSharedFilters(query: Record<string, unknown>) {
  const shared: { search?: string; leadCode?: string; from?: string; to?: string; timezone?: string } = {};
  const search = single(query, "search");
  if (search === null) return "Enter valid search text.";
  if (search !== undefined) {
    const text = readText(search, 100);
    if (!text) return "Enter valid search text.";
    shared.search = text;
  }
  const leadCode = single(query, "leadCode");
  if (leadCode === null || (leadCode !== undefined && !leadCodePattern.test(leadCode))) {
    return "Choose a valid lead.";
  }
  if (leadCode !== undefined) shared.leadCode = leadCode;
  for (const key of ["from", "to"] as const) {
    const value = single(query, key);
    if (value === null || (value !== undefined && !isCalendarDate(value))) return "Choose a valid date range.";
    if (value !== undefined) shared[key] = value;
  }
  if (shared.from && shared.to && shared.from > shared.to) {
    return "The start date must be on or before the end date.";
  }
  const timezone = single(query, "timezone");
  if (timezone === null || (timezone !== undefined && !timezonePattern.test(timezone))) {
    return "Choose a valid time zone.";
  }
  if (timezone !== undefined) shared.timezone = timezone;
  return shared;
}

export function readPaging(query: Record<string, unknown>, defaultLimit: number, maxLimit: number): Paging | string {
  const parse = (key: string, fallback: number, min: number, max: number) => {
    const value = query[key];
    if (value === undefined || value === "") return fallback;
    if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return null;
    const number = Number(value);
    return number >= min && number <= max ? number : null;
  };
  const limit = parse("limit", defaultLimit, 1, maxLimit);
  const offset = parse("offset", 0, 0, 1_000_000);
  if (limit === null || offset === null) return "Choose a valid page.";
  return { limit, offset };
}

export function readTaxInvoiceFilters(query: Record<string, unknown>): TaxInvoiceFilters | string {
  const shared = readSharedFilters(query);
  if (typeof shared === "string") return shared;
  const filters: TaxInvoiceFilters = { ...shared };
  const status = single(query, "status");
  if (status === null) return "Choose a valid status.";
  if (status !== undefined) {
    const picked = readPick(status, taxInvoiceStatuses);
    if (!picked) return "Choose a valid status.";
    filters.status = picked;
  }
  const payment = single(query, "paymentStatus");
  if (payment === null) return "Choose a valid payment status.";
  if (payment !== undefined) {
    const picked = readPick(payment, invoicePaymentStatuses);
    if (!picked) return "Choose a valid payment status.";
    filters.paymentStatus = picked;
  }
  const presence = single(query, "eInvoice");
  if (presence === null) return "Choose a valid e-invoice filter.";
  if (presence !== undefined) {
    const picked = readPick(presence, eInvoicePresence);
    if (!picked) return "Choose a valid e-invoice filter.";
    filters.eInvoice = picked;
  }
  for (const key of ["eligible", "includeDetails"] as const) {
    const value = single(query, key);
    if (value === null || (value !== undefined && value !== "true" && value !== "false")) {
      return "Choose a valid filter.";
    }
    if (value !== undefined) filters[key] = value === "true";
  }
  return filters;
}

export function readEInvoiceFilters(query: Record<string, unknown>): EInvoiceFilters | string {
  const shared = readSharedFilters(query);
  if (typeof shared === "string") return shared;
  const filters: EInvoiceFilters = { ...shared };
  const status = single(query, "status");
  if (status === null) return "Choose a valid status.";
  if (status !== undefined) {
    const picked = readPick(status, eInvoiceStatuses);
    if (!picked) return "Choose a valid status.";
    filters.status = picked;
  }
  const payment = single(query, "paymentStatus");
  if (payment === null) return "Choose a valid payment status.";
  if (payment !== undefined) {
    const picked = readPick(payment, invoicePaymentStatuses);
    if (!picked) return "Choose a valid payment status.";
    filters.paymentStatus = picked;
  }
  const owner = single(query, "owner");
  if (owner === null) return "Choose a valid owner.";
  if (owner !== undefined) {
    const text = readText(owner, 254);
    if (!text) return "Choose a valid owner.";
    filters.owner = text;
  }
  return filters;
}

export { single as readQueryValue, readPick, readSharedFilters };
