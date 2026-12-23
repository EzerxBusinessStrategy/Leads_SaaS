import { nullableString } from "./quotation-records.js";
import { challanStatuses, type ChallanItemInput, type ChallanStatus } from "./delivery-challan-input.js";
import { asRecord, count, parseJson, str, type JsonRecord } from "./tenant-records.js";

export type TenantChallan = {
  code: string;
  status: ChallanStatus;
  challanDate: string;
  customerName: string;
  billingAddress: string;
  shippingAddress: string;
  contactPerson: string;
  contactMobile: string;
  dispatchedThrough: string;
  destination: string;
  trackingNumber: string;
  sender: { name: string; businessType: string; address: string; phone: string };
  items: ChallanItemInput[];
  signatory: { name: string; title: string; stamp: string };
  notes: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  taxInvoice: { code: string; date: string; total: string; currency: string };
  lead: { code: string; name: string; organization: string; email: string; phone: string };
};

export type ChallanSummary = { createdCount: number; cancelledCount: number };

export type ChallanPage = {
  total: number;
  items: TenantChallan[];
  summary: ChallanSummary;
  filterOptions: { owners: Array<{ ref: string; name: string }> };
};

export type EligibleChallanInvoice = {
  code: string;
  leadCode: string;
  leadName: string;
  leadOrganization: string;
  leadEmail: string;
  customerName: string;
  invoiceDate: string;
  total: string;
  currency: string;
  challanCount: number;
  fullyDispatched: boolean;
};

export type EligibleChallanInvoicePage = { total: number; items: EligibleChallanInvoice[] };

export type PrefillLine = {
  line: number;
  name: string;
  description: string;
  hsnCode: string;
  unit: string;
  /** Invoiced quantity, or null when the invoice quantity cannot be read as a number. */
  quantity: string | null;
  quantityText: string;
  dispatched: string;
  /** Quantity still to dispatch, or null when the invoiced quantity is unknown. */
  remaining: string | null;
};

export type ChallanPrefill = {
  invoice: { code: string; date: string; dueDate: string | null; status: string; customerName: string; total: string; currency: string };
  lead: { code: string; name: string; organization: string; email: string; phone: string; address: string };
  details: Record<(typeof prefillDetailKeys)[number], string>;
  lines: PrefillLine[];
  challans: Array<{ code: string; status: ChallanStatus; date: string }>;
};

const prefillDetailKeys = [
  "billingAddress",
  "shippingAddress",
  "contactPerson",
  "contactMobile",
  "orderNumber",
  "orderDate",
  "dispatchedThrough",
  "destination",
  "trackingNumber",
  "deviceSerial",
  "warrantyTill",
  "senderName",
  "senderAddress",
  "senderPhone",
  "signatoryName",
  "signatoryTitle",
] as const;

function allStrings<K extends string>(record: JsonRecord | null, keys: readonly K[]): Record<K, string> | null {
  if (!record) return null;
  const out = {} as Record<K, string>;
  for (const key of keys) {
    const value = str(record, key);
    if (value === null) return null;
    out[key] = value;
  }
  return out;
}

const itemTextKeys = ["orderMemoNumber", "date", "quantity", "unit", "name", "deviceNumber", "manufacturingDate", "warrantyPeriod", "hsnCode"] as const;

function parseItem(value: unknown): ChallanItemInput | null {
  const record = asRecord(value);
  const text = allStrings(record, itemTextKeys);
  if (!record || !text) return null;
  const line = record.invoiceLine;
  if (line !== null && line !== undefined && (typeof line !== "number" || !Number.isInteger(line))) return null;
  return { invoiceLine: line ?? null, ...text };
}

const textKeys = [
  "code",
  "challanDate",
  "customerName",
  "billingAddress",
  "shippingAddress",
  "contactPerson",
  "contactMobile",
  "dispatchedThrough",
  "destination",
  "trackingNumber",
  "notes",
  "ownerRef",
  "ownerName",
  "createdAt",
  "updatedAt",
] as const;

export function parseTenantChallan(value: unknown): TenantChallan | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.items)) return null;
  const text = allStrings(record, textKeys);
  const sender = allStrings(asRecord(record.sender), ["name", "businessType", "address", "phone"] as const);
  const signatory = allStrings(asRecord(record.signatory), ["name", "title", "stamp"] as const);
  const invoice = allStrings(asRecord(record.taxInvoice), ["code", "date", "total", "currency"] as const);
  const lead = allStrings(asRecord(record.lead), ["code", "name", "organization", "email", "phone"] as const);
  const cancelledAt = nullableString(record, "cancelledAt");
  const cancelReason = nullableString(record, "cancelReason");
  const status = challanStatuses.find((item) => item === record.status);
  if (!text || !sender || !signatory || !invoice || !lead || cancelledAt === undefined || cancelReason === undefined || !status) {
    return null;
  }
  const items: ChallanItemInput[] = [];
  for (const raw of record.items) {
    const item = parseItem(raw);
    if (!item) return null;
    items.push(item);
  }
  return { ...text, status, sender, signatory, taxInvoice: invoice, lead, cancelledAt, cancelReason, items };
}

export function parseChallanPage(value: unknown): ChallanPage | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.items)) return null;
  const total = count(record, "total");
  const summary = asRecord(record.summary);
  const createdCount = summary ? count(summary, "createdCount") : null;
  const cancelledCount = summary ? count(summary, "cancelledCount") : null;
  const options = asRecord(record.filterOptions);
  if (total === null || createdCount === null || cancelledCount === null || !options || !Array.isArray(options.owners)) {
    return null;
  }
  const items: TenantChallan[] = [];
  for (const raw of record.items) {
    const item = parseTenantChallan(raw);
    if (!item) return null;
    items.push(item);
  }
  const owners: Array<{ ref: string; name: string }> = [];
  for (const raw of options.owners) {
    const owner = asRecord(raw);
    const ref = owner ? str(owner, "ref") : null;
    const name = owner ? str(owner, "name") : null;
    if (ref === null || name === null) return null;
    owners.push({ ref, name });
  }
  return { total, items, summary: { createdCount, cancelledCount }, filterOptions: { owners } };
}

export function parseEligibleChallanInvoices(value: unknown): EligibleChallanInvoicePage | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.items)) return null;
  const total = count(record, "total");
  if (total === null) return null;
  const items: EligibleChallanInvoice[] = [];
  for (const raw of record.items) {
    const item = asRecord(raw);
    const text = allStrings(item, [
      "code",
      "leadCode",
      "leadName",
      "leadOrganization",
      "leadEmail",
      "customerName",
      "invoiceDate",
      "total",
      "currency",
    ] as const);
    const challanCount = item ? count(item, "challanCount") : null;
    if (!item || !text || challanCount === null || typeof item.fullyDispatched !== "boolean") return null;
    items.push({ ...text, challanCount, fullyDispatched: item.fullyDispatched });
  }
  return { total, items };
}

function parseLine(value: unknown): PrefillLine | null {
  const record = asRecord(value);
  const text = allStrings(record, ["name", "description", "hsnCode", "unit", "quantityText", "dispatched"] as const);
  const quantity = record ? nullableString(record, "quantity") : undefined;
  const remaining = record ? nullableString(record, "remaining") : undefined;
  const line = record?.line;
  if (!text || quantity === undefined || remaining === undefined || typeof line !== "number" || !Number.isInteger(line)) {
    return null;
  }
  return { line, ...text, quantity, remaining };
}

export function parseChallanPrefill(value: unknown): ChallanPrefill | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.lines) || !Array.isArray(record.challans)) return null;
  const invoiceRecord = asRecord(record.invoice);
  const invoiceText = allStrings(invoiceRecord, ["code", "date", "status", "customerName", "total", "currency"] as const);
  const dueDate = invoiceRecord ? nullableString(invoiceRecord, "dueDate") : undefined;
  const lead = allStrings(asRecord(record.lead), ["code", "name", "organization", "email", "phone", "address"] as const);
  const details = allStrings(asRecord(record.details), prefillDetailKeys);
  if (!invoiceText || dueDate === undefined || !lead || !details) return null;
  const lines: PrefillLine[] = [];
  for (const raw of record.lines) {
    const line = parseLine(raw);
    if (!line) return null;
    lines.push(line);
  }
  const challans: ChallanPrefill["challans"] = [];
  for (const raw of record.challans) {
    const item = asRecord(raw);
    const code = item ? str(item, "code") : null;
    const date = item ? str(item, "date") : null;
    const status = challanStatuses.find((candidate) => candidate === item?.status);
    if (code === null || date === null || !status) return null;
    challans.push({ code, status, date });
  }
  return { invoice: { ...invoiceText, dueDate }, lead, details, lines, challans };
}