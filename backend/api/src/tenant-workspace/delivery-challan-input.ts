import { readQueryValue, readPaging, readPick, readSharedFilters, type Paging } from "./invoicing-input.js";
import { readMultilineText } from "./outreach-input.js";
import { isCalendarDate, readText } from "./tenant-input.js";

export const challanStatuses = ["Created", "Cancelled"] as const;
export type ChallanStatus = (typeof challanStatuses)[number];

export type ChallanItemInput = {
  /** The invoice's "Item N" this row dispatches (null for a free-form row). */
  invoiceLine: number | null;
  orderMemoNumber: string;
  date: string;
  quantity: string;
  unit: string;
  name: string;
  deviceNumber: string;
  manufacturingDate: string;
  warrantyPeriod: string;
  hsnCode: string;
};

export type ChallanCreateInput = {
  taxInvoiceCode: string;
  challanDate: string;
  billingAddress: string;
  shippingAddress: string;
  contactPerson: string;
  contactMobile: string;
  dispatchedThrough: string;
  destination: string;
  trackingNumber: string;
  senderName: string;
  senderBusinessType: string;
  senderAddress: string;
  senderPhone: string;
  items: ChallanItemInput[];
  signatoryName: string;
  signatoryTitle: string;
  signatureStamp: string;
  notes: string;
};

export type ChallanFilters = {
  search?: string;
  leadCode?: string;
  invoiceCode?: string;
  status?: ChallanStatus;
  owner?: string;
  from?: string;
  to?: string;
};

const taxInvoiceCodePattern = /^INV-\d{1,12}$/;
const challanCodePattern = /^DC-\d{1,12}$/;
const quantityPattern = /^\d{1,9}(\.\d{1,3})?$/;
const maxItems = 100;

export const isChallanCode = (value: string) => challanCodePattern.test(value);
export const isChallanInvoiceCode = (value: string) => taxInvoiceCodePattern.test(value);

/** Single-line text that may be left out: undefined becomes empty, invalid text becomes null. */
function line(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  return readText(value, max);
}

function block(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  return readMultilineText(value, max);
}

function optionalDate(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return "";
  return typeof value === "string" && isCalendarDate(value) ? value : null;
}

function readItem(value: unknown, position: number): ChallanItemInput | string {
  const label = `Item ${position}`;
  if (!value || typeof value !== "object" || Array.isArray(value)) return `${label} is not valid.`;
  const item = value as Record<string, unknown>;
  const name = line(item.name, 200);
  if (!name) return `Enter a name for ${label.toLowerCase()}.`;
  const quantityText = typeof item.quantity === "number" ? String(item.quantity) : item.quantity;
  const quantity = typeof quantityText === "string" ? quantityText.trim() : "";
  if (!quantityPattern.test(quantity) || Number(quantity) <= 0) {
    return `Enter a quantity greater than zero for ${label.toLowerCase()}, with up to three decimals.`;
  }
  let invoiceLine: number | null = null;
  if (item.invoiceLine !== undefined && item.invoiceLine !== null && item.invoiceLine !== "") {
    const raw = typeof item.invoiceLine === "string" ? Number(item.invoiceLine) : item.invoiceLine;
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1 || raw > 999) {
      return `${label} refers to an invalid invoice line.`;
    }
    invoiceLine = raw;
  }
  const orderMemoNumber = line(item.orderMemoNumber, 80);
  const unit = line(item.unit, 40);
  const deviceNumber = line(item.deviceNumber, 120);
  const warrantyPeriod = line(item.warrantyPeriod, 80);
  const hsnCode = line(item.hsnCode, 20);
  if (orderMemoNumber === null || unit === null || deviceNumber === null || warrantyPeriod === null || hsnCode === null) {
    return `${label} has a value that is too long or not valid.`;
  }
  const date = optionalDate(item.date);
  const manufacturingDate = optionalDate(item.manufacturingDate);
  if (date === null || manufacturingDate === null) return `Choose valid dates for ${label.toLowerCase()}.`;
  return { invoiceLine, orderMemoNumber, date, quantity, unit, name, deviceNumber, manufacturingDate, warrantyPeriod, hsnCode };
}

export function readChallanCreate(body: Record<string, unknown>): ChallanCreateInput | string {
  if (typeof body.taxInvoiceCode !== "string" || !taxInvoiceCodePattern.test(body.taxInvoiceCode)) {
    return "Choose the tax invoice this challan belongs to.";
  }
  if (typeof body.challanDate !== "string" || !isCalendarDate(body.challanDate)) return "Choose the challan date.";
  if (!Array.isArray(body.items) || body.items.length === 0) return "Add at least one dispatch item.";
  if (body.items.length > maxItems) return `A challan can have at most ${maxItems} items.`;
  const items: ChallanItemInput[] = [];
  for (const [index, raw] of body.items.entries()) {
    const item = readItem(raw, index + 1);
    if (typeof item === "string") return item;
    items.push(item);
  }
  const billingAddress = block(body.billingAddress, 500);
  const shippingAddress = block(body.shippingAddress, 500);
  const senderAddress = block(body.senderAddress, 500);
  const notes = block(body.notes, 2000);
  if (billingAddress === null || shippingAddress === null || senderAddress === null) return "Enter valid addresses.";
  if (notes === null) return "Enter valid notes.";
  const contactPerson = line(body.contactPerson, 160);
  const contactMobile = line(body.contactMobile, 40);
  const dispatchedThrough = line(body.dispatchedThrough, 160);
  const destination = line(body.destination, 160);
  const trackingNumber = line(body.trackingNumber, 80);
  if (
    contactPerson === null ||
    contactMobile === null ||
    dispatchedThrough === null ||
    destination === null ||
    trackingNumber === null
  ) {
    return "Enter valid contact and dispatch details.";
  }
  const senderName = line(body.senderName, 160);
  const senderBusinessType = line(body.senderBusinessType, 120);
  const senderPhone = line(body.senderPhone, 40);
  if (senderName === null || senderBusinessType === null || senderPhone === null) {
    return "Enter valid dispatch-from details.";
  }
  const signatoryName = line(body.signatoryName, 120);
  const signatoryTitle = line(body.signatoryTitle, 120);
  const signatureStamp = line(body.signatureStamp, 80);
  if (signatoryName === null || signatoryTitle === null || signatureStamp === null) {
    return "Enter valid signatory details.";
  }
  return {
    taxInvoiceCode: body.taxInvoiceCode,
    challanDate: body.challanDate,
    billingAddress,
    shippingAddress,
    contactPerson,
    contactMobile,
    dispatchedThrough,
    destination,
    trackingNumber,
    senderName,
    senderBusinessType,
    senderAddress,
    senderPhone,
    items,
    signatoryName,
    signatoryTitle,
    signatureStamp,
    notes,
  };
}

export function readChallanCancel(body: Record<string, unknown>): { reason: string } | string {
  const reason = readText(body.reason, 300);
  return reason ? { reason } : "Enter the reason for cancelling this challan.";
}

export function readChallanFilters(query: Record<string, unknown>): ChallanFilters | string {
  const shared = readSharedFilters({ search: query.search, leadCode: query.leadCode, from: query.from, to: query.to });
  if (typeof shared === "string") return shared;
  const filters: ChallanFilters = {};
  if (shared.search) filters.search = shared.search;
  if (shared.leadCode) filters.leadCode = shared.leadCode;
  if (shared.from) filters.from = shared.from;
  if (shared.to) filters.to = shared.to;
  const invoiceCode = readQueryValue(query, "invoiceCode");
  if (invoiceCode === null || (invoiceCode !== undefined && !taxInvoiceCodePattern.test(invoiceCode))) {
    return "Choose a valid tax invoice.";
  }
  if (invoiceCode !== undefined) filters.invoiceCode = invoiceCode;
  const status = readQueryValue(query, "status");
  if (status === null) return "Choose a valid status.";
  if (status !== undefined) {
    const picked = readPick(status, challanStatuses);
    if (!picked) return "Choose a valid status.";
    filters.status = picked;
  }
  const owner = readQueryValue(query, "owner");
  if (owner === null) return "Choose a valid owner.";
  if (owner !== undefined) {
    const text = readText(owner, 254);
    if (!text) return "Choose a valid owner.";
    filters.owner = text;
  }
  return filters;
}

export function readChallanPaging(query: Record<string, unknown>): Paging | string {
  return readPaging(query, 25, 100);
}