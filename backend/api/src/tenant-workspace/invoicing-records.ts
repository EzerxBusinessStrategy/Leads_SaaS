import type { InvoiceDetailSection } from "./invoicing-input.js";
import { asRecord, count, parseJson, str, type JsonRecord } from "./tenant-records.js";

export type InvoicePaymentState = {
  status: "Paid" | "Partially paid" | "Unpaid";
  paid: string;
  outstanding: string;
  overdue: boolean;
};

export type TenantTaxInvoice = {
  code: string;
  leadCode: string;
  leadName: string;
  leadOrganization: string;
  leadEmail: string;
  customerName: string;
  invoiceDate: string;
  dueDate: string | null;
  currency: string;
  subtotal: string;
  taxAmount: string;
  total: string;
  status: "Issued" | "Cancelled";
  notes: string;
  details: InvoiceDetailSection[];
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  payment: InvoicePaymentState;
  eInvoice: { code: string; status: string } | null;
};

export type TenantEInvoice = {
  code: string;
  status: "Registered" | "Cancelled";
  irn: string | null;
  ackNumber: string | null;
  ackDate: string | null;
  notes: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  customerName: string;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  taxInvoice: { code: string; date: string; dueDate: string | null; total: string; currency: string };
  lead: { code: string; name: string; organization: string; email: string };
  payment: InvoicePaymentState;
};

export type EInvoiceSummary = {
  registeredCount: number;
  cancelledCount: number;
  paidCount: number;
  awaitingCount: number;
  overdueCount: number;
  registeredValue: string;
  paidValue: string;
  outstandingValue: string;
  currency: string | null;
};

export type TaxInvoicePage = { total: number; items: TenantTaxInvoice[] };
export type EInvoicePage = {
  total: number;
  items: TenantEInvoice[];
  summary: EInvoiceSummary;
  filterOptions: { owners: Array<{ ref: string; name: string }> };
};

function optionalString(record: JsonRecord, key: string): string | null | undefined {
  const value = record[key];
  if (value === null || value === undefined) return null;
  return typeof value === "string" ? value : undefined;
}

export function parsePayment(value: unknown): InvoicePaymentState | null {
  const record = asRecord(value);
  if (!record) return null;
  const status = str(record, "status");
  const paid = str(record, "paid");
  const outstanding = str(record, "outstanding");
  if (
    (status !== "Paid" && status !== "Partially paid" && status !== "Unpaid") ||
    paid === null ||
    outstanding === null ||
    typeof record.overdue !== "boolean"
  ) {
    return null;
  }
  return { status, paid, outstanding, overdue: record.overdue };
}

function parseDetails(value: unknown): InvoiceDetailSection[] | null {
  if (!Array.isArray(value)) return null;
  const sections: InvoiceDetailSection[] = [];
  for (const item of value) {
    const record = asRecord(item);
    const section = record ? str(record, "section") : null;
    if (!record || section === null || !Array.isArray(record.fields)) return null;
    const fields: InvoiceDetailSection["fields"] = [];
    for (const field of record.fields) {
      const fieldRecord = asRecord(field);
      const label = fieldRecord ? str(fieldRecord, "label") : null;
      const fieldValue = fieldRecord ? str(fieldRecord, "value") : null;
      if (label === null || fieldValue === null) return null;
      fields.push({ label, value: fieldValue });
    }
    sections.push({ section, fields });
  }
  return sections;
}

export function parseTenantTaxInvoice(value: unknown): TenantTaxInvoice | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const status = str(record, "status");
  const dueDate = optionalString(record, "dueDate");
  const payment = parsePayment(record.payment);
  const details = parseDetails(record.details);
  const eInvoiceRecord = asRecord(record.eInvoice);
  const eInvoice = eInvoiceRecord
    ? { code: str(eInvoiceRecord, "code"), status: str(eInvoiceRecord, "status") }
    : null;
  const fields = {
    code: str(record, "code"),
    leadCode: str(record, "leadCode"),
    leadName: str(record, "leadName"),
    leadOrganization: str(record, "leadOrganization"),
    leadEmail: str(record, "leadEmail"),
    customerName: str(record, "customerName"),
    invoiceDate: str(record, "invoiceDate"),
    currency: str(record, "currency"),
    subtotal: str(record, "subtotal"),
    taxAmount: str(record, "taxAmount"),
    total: str(record, "total"),
    notes: str(record, "notes"),
    ownerRef: str(record, "ownerRef"),
    ownerName: str(record, "ownerName"),
    createdAt: str(record, "createdAt"),
    updatedAt: str(record, "updatedAt"),
  };
  if (
    Object.values(fields).some((field) => field === null) ||
    (status !== "Issued" && status !== "Cancelled") ||
    dueDate === undefined ||
    !payment ||
    !details ||
    (eInvoice && (eInvoice.code === null || eInvoice.status === null))
  ) {
    return null;
  }
  return {
    ...(fields as { [Key in keyof typeof fields]: string }),
    status,
    dueDate,
    details,
    payment,
    eInvoice: eInvoice ? { code: eInvoice.code ?? "", status: eInvoice.status ?? "" } : null,
  };
}

export function parseTenantEInvoice(value: unknown): TenantEInvoice | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const status = str(record, "status");
  const taxInvoice = asRecord(record.taxInvoice);
  const lead = asRecord(record.lead);
  const payment = parsePayment(record.payment);
  const irn = optionalString(record, "irn");
  const ackNumber = optionalString(record, "ackNumber");
  const ackDate = optionalString(record, "ackDate");
  const cancelledAt = optionalString(record, "cancelledAt");
  const cancelReason = optionalString(record, "cancelReason");
  const fields = {
    code: str(record, "code"),
    notes: str(record, "notes"),
    customerName: str(record, "customerName"),
    ownerRef: str(record, "ownerRef"),
    ownerName: str(record, "ownerName"),
    createdAt: str(record, "createdAt"),
    updatedAt: str(record, "updatedAt"),
  };
  const invoiceFields = taxInvoice && {
    code: str(taxInvoice, "code"),
    date: str(taxInvoice, "date"),
    total: str(taxInvoice, "total"),
    currency: str(taxInvoice, "currency"),
  };
  const invoiceDue = taxInvoice ? optionalString(taxInvoice, "dueDate") : undefined;
  const leadFields = lead && {
    code: str(lead, "code"),
    name: str(lead, "name"),
    organization: str(lead, "organization"),
    email: str(lead, "email"),
  };
  if (
    Object.values(fields).some((field) => field === null) ||
    (status !== "Registered" && status !== "Cancelled") ||
    !invoiceFields ||
    Object.values(invoiceFields).some((field) => field === null) ||
    invoiceDue === undefined ||
    !leadFields ||
    Object.values(leadFields).some((field) => field === null) ||
    !payment ||
    [irn, ackNumber, ackDate, cancelledAt, cancelReason].includes(undefined)
  ) {
    return null;
  }
  return {
    ...(fields as { [Key in keyof typeof fields]: string }),
    status,
    irn: irn ?? null,
    ackNumber: ackNumber ?? null,
    ackDate: ackDate ?? null,
    notes: fields.notes ?? "",
    cancelledAt: cancelledAt ?? null,
    cancelReason: cancelReason ?? null,
    taxInvoice: { ...(invoiceFields as { [Key in keyof typeof invoiceFields]: string }), dueDate: invoiceDue },
    lead: leadFields as { [Key in keyof typeof leadFields]: string },
    payment,
  };
}

function parsePage<T>(
  value: unknown,
  parseItem: (item: unknown) => T | null,
): { record: JsonRecord; total: number; items: T[] } | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.items)) return null;
  const total = count(record, "total");
  if (total === null) return null;
  const items: T[] = [];
  for (const item of record.items) {
    const parsed = parseItem(item);
    if (!parsed) return null;
    items.push(parsed);
  }
  return { record, total, items };
}

export function parseTaxInvoicePage(value: unknown): TaxInvoicePage | null {
  const page = parsePage(value, parseTenantTaxInvoice);
  return page ? { total: page.total, items: page.items } : null;
}

function parseSummary(value: unknown): EInvoiceSummary | null {
  const record = asRecord(value);
  if (!record) return null;
  const numbers = {
    registeredCount: count(record, "registeredCount"),
    cancelledCount: count(record, "cancelledCount"),
    paidCount: count(record, "paidCount"),
    awaitingCount: count(record, "awaitingCount"),
    overdueCount: count(record, "overdueCount"),
  };
  const amounts = {
    registeredValue: str(record, "registeredValue"),
    paidValue: str(record, "paidValue"),
    outstandingValue: str(record, "outstandingValue"),
  };
  const currency = optionalString(record, "currency");
  if (
    Object.values(numbers).some((item) => item === null) ||
    Object.values(amounts).some((item) => item === null) ||
    currency === undefined
  ) {
    return null;
  }
  return {
    ...(numbers as { [Key in keyof typeof numbers]: number }),
    ...(amounts as { [Key in keyof typeof amounts]: string }),
    currency,
  };
}

export function parseEInvoicePage(value: unknown): EInvoicePage | null {
  const page = parsePage(value, parseTenantEInvoice);
  if (!page) return null;
  const summary = parseSummary(page.record.summary);
  const options = asRecord(page.record.filterOptions);
  if (!summary || !options || !Array.isArray(options.owners)) return null;
  const owners: Array<{ ref: string; name: string }> = [];
  for (const owner of options.owners) {
    const ownerRecord = asRecord(owner);
    const ref = ownerRecord ? str(ownerRecord, "ref") : null;
    const name = ownerRecord ? str(ownerRecord, "name") : null;
    if (ref === null || name === null) return null;
    owners.push({ ref, name });
  }
  return { total: page.total, items: page.items, summary, filterOptions: { owners } };
}
