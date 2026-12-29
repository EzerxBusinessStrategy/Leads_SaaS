import { noSignatureStampId } from "../admin/signature-stamp";
import type { ChallanCreateValues, ChallanItem, ChallanPrefill, PrefillLine } from "./challan-api";

/** A dispatch row in the form: the saved fields plus what the invoice still has left on that line. */
export type ChallanItemDraft = ChallanItem & { remaining: string | null };

export type ChallanDraft = Omit<ChallanCreateValues, "taxInvoiceCode" | "items"> & { items: ChallanItemDraft[] };

export type DraftDefaults = { today: string; companyName: string; stampId: string };

const quantityPattern = /^\d{1,9}(\.\d{1,3})?$/;
const calendarDate = /^\d{4}-\d{2}-\d{2}$/;

/** Quantity in thousandths so sums are exact; null when the text is not a quantity of up to three decimals. */
export function toMilli(value: string): number | null {
  const text = value.trim();
  if (!quantityPattern.test(text)) return null;
  const [whole = "0", fraction = ""] = text.split(".");
  return Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
}

export function fromMilli(value: number): string {
  const whole = Math.floor(value / 1000);
  const fraction = String(value % 1000).padStart(3, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}

export function blankItem(): ChallanItemDraft {
  return {
    invoiceLine: null,
    orderMemoNumber: "",
    date: "",
    quantity: "",
    unit: "",
    name: "",
    deviceNumber: "",
    manufacturingDate: "",
    warrantyPeriod: "",
    hsnCode: "",
    remaining: null,
  };
}

export function emptyDraft(defaults: DraftDefaults): ChallanDraft {
  return {
    challanDate: defaults.today,
    billingAddress: "",
    shippingAddress: "",
    contactPerson: "",
    contactMobile: "",
    dispatchedThrough: "",
    destination: "",
    trackingNumber: "",
    senderName: defaults.companyName,
    senderBusinessType: "",
    senderAddress: "",
    senderPhone: "",
    items: [blankItem()],
    signatoryName: "",
    signatoryTitle: "",
    signatureStamp: defaults.stampId || noSignatureStampId,
    notes: "",
  };
}

function lineName(line: PrefillLine) {
  return [line.name, line.description].filter(Boolean).join(" — ").slice(0, 200);
}

/** True while some quantity is still to be dispatched (or cannot be measured from the invoice). */
export function hasDispatchableQuantity(line: PrefillLine) {
  return line.remaining === null || (toMilli(line.remaining) ?? 0) > 0;
}

export function itemFromLine(line: PrefillLine, prefill: ChallanPrefill): ChallanItemDraft {
  const { details } = prefill;
  return {
    invoiceLine: line.line,
    orderMemoNumber: details.orderNumber,
    date: calendarDate.test(details.orderDate) ? details.orderDate : "",
    quantity: line.remaining ?? line.quantity ?? "",
    unit: line.unit,
    name: lineName(line),
    deviceNumber: details.deviceSerial,
    manufacturingDate: "",
    warrantyPeriod: details.warrantyTill,
    hsnCode: line.hsnCode,
    remaining: line.remaining,
  };
}

/** Everything the invoice, its lead and its company information already know, ready to review. */
export function draftFromPrefill(prefill: ChallanPrefill, defaults: DraftDefaults): ChallanDraft {
  const { details } = prefill;
  const rows = prefill.lines.filter(hasDispatchableQuantity).map((line) => itemFromLine(line, prefill));
  const fallback: ChallanItemDraft = {
    ...blankItem(),
    orderMemoNumber: details.orderNumber,
    date: calendarDate.test(details.orderDate) ? details.orderDate : "",
  };
  return {
    ...emptyDraft(defaults),
    billingAddress: details.billingAddress || prefill.lead.address,
    shippingAddress: details.shippingAddress || details.billingAddress || prefill.lead.address,
    contactPerson: details.contactPerson || prefill.lead.name,
    contactMobile: details.contactMobile || prefill.lead.phone,
    dispatchedThrough: details.dispatchedThrough,
    destination: details.destination,
    trackingNumber: details.trackingNumber,
    senderName: details.senderName || defaults.companyName,
    senderAddress: details.senderAddress,
    senderPhone: details.senderPhone,
    signatoryName: details.signatoryName,
    signatoryTitle: details.signatoryTitle,
    items: rows.length ? rows : prefill.lines.length ? [] : [fallback],
  };
}

/** True when every invoice line has been dispatched in full. */
export function isFullyDispatched(prefill: ChallanPrefill) {
  return prefill.lines.length > 0 && !prefill.lines.some(hasDispatchableQuantity);
}

/** The first problem with the draft, or null. The API re-checks everything, including remaining quantities. */
export function validateDraft(draft: ChallanDraft, prefill: ChallanPrefill | null): string | null {
  if (!prefill) return "Select a tax invoice before saving the challan.";
  if (!calendarDate.test(draft.challanDate)) return "Choose the challan date.";
  if (draft.items.length === 0) return "Add at least one dispatch item.";
  const used = new Map<number, number>();
  for (const [index, item] of draft.items.entries()) {
    const label = `Item ${index + 1}`;
    if (!item.name.trim()) return `Enter a name for ${label.toLowerCase()}.`;
    const quantity = toMilli(item.quantity);
    if (quantity === null || quantity <= 0) {
      return `Enter a quantity greater than zero for ${label.toLowerCase()}, with up to three decimals.`;
    }
    if (item.invoiceLine !== null) used.set(item.invoiceLine, (used.get(item.invoiceLine) ?? 0) + quantity);
  }
  for (const [lineNumber, quantity] of used) {
    const line = prefill.lines.find((candidate) => candidate.line === lineNumber);
    if (!line) return "A dispatch item refers to an invoice line that does not exist.";
    const remaining = line.remaining === null ? null : toMilli(line.remaining);
    if (remaining !== null && quantity > remaining) {
      return `Invoice line ${lineNumber} has only ${fromMilli(remaining)} left to dispatch; you entered ${fromMilli(quantity)}.`;
    }
  }
  return null;
}

export function toCreateValues(taxInvoiceCode: string, draft: ChallanDraft): ChallanCreateValues {
  const { items, ...rest } = draft;
  return {
    ...rest,
    taxInvoiceCode,
    signatureStamp: draft.signatureStamp || noSignatureStampId,
    items: items.map((item) => ({
      invoiceLine: item.invoiceLine,
      orderMemoNumber: item.orderMemoNumber,
      date: item.date,
      quantity: item.quantity.trim(),
      unit: item.unit,
      name: item.name.trim(),
      deviceNumber: item.deviceNumber,
      manufacturingDate: item.manufacturingDate,
      warrantyPeriod: item.warrantyPeriod,
      hsnCode: item.hsnCode,
    })),
  };
}

export function displayDate(value: string) {
  if (!calendarDate.test(value)) return value || "—";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

export function financialYearStart(date: Date) {
  return date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
}

export function financialYearRange(year: number) {
  return { from: `${year}-04-01`, to: `${year + 1}-03-31` };
}

export type ChallanListFilters = { search: string; status: string; from: string; to: string };

export function listQuery(filters: ChallanListFilters, offset: number, limit: number) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  const search = filters.search.trim().replace(/\s+/g, " ").slice(0, 100);
  if (search) params.set("search", search);
  if (filters.status) params.set("status", filters.status);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  return params.toString();
}
/** A saved signature stamp; the image stays in the browser, only its id is stored with a challan. */
export type ChallanStamp = { id: string; label: string; preview: string; isDefault: boolean };
