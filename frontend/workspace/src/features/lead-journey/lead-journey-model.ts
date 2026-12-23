import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";
import type { JourneyEvent, JourneyEventKind, LeadJourney } from "./lead-journey-api";

export type Tone = "paid" | "registered" | "partial" | "unpaid" | "overdue" | "muted";

export type StageKey = "lead" | "outreach" | "quotation" | "proforma" | "tax_invoice" | "payment" | "e_invoice" | "e_waybill" | "challan" | "order";
export type StageState = "done" | "started" | "none" | "locked";

type KindMeta = { label: string; glyph: string; href: string | null; stage: StageKey | null };

const kindMeta = {
  lead: { label: "Lead", glyph: "LD", href: "/leads", stage: "lead" },
  archive: { label: "Archive", glyph: "AR", href: null, stage: null },
  outreach: { label: "Sales outreach", glyph: "OUT", href: "/sales-documents/introductions", stage: "outreach" },
  quotation: { label: "Quotation", glyph: "QT", href: "/sales-documents/quotations", stage: "quotation" },
  proforma: { label: "Proforma invoice", glyph: "PI", href: "/sales-documents/proforma-invoices", stage: "proforma" },
  tax_invoice: { label: "Tax invoice", glyph: "INV", href: "/sales-documents/tax-invoices", stage: "tax_invoice" },
  payment: { label: "Payment", glyph: "PAY", href: "/finance/payments", stage: "payment" },
  e_invoice: { label: "E-invoice", glyph: "EI", href: "/operations/e-invoice", stage: "e_invoice" },
  e_waybill: { label: "E-way bill", glyph: "EW", href: "/operations/e-waybill", stage: "e_waybill" },
  challan: { label: "Delivery challan", glyph: "DC", href: "/operations/delivery-challans", stage: "challan" },
  order: { label: "Order tracking", glyph: "OT", href: "/operations/order-tracking", stage: "order" },
} as const satisfies Record<JourneyEventKind, KindMeta>;

export function kindInfo(kind: JourneyEventKind): KindMeta {
  return kindMeta[kind];
}

/** Statuses that mean the step has really happened (as opposed to a draft or a cancelled record). */
const completedStatuses: Record<StageKey, readonly string[]> = {
  lead: [],
  outreach: ["Sent"],
  quotation: ["Sent", "Accepted"],
  proforma: ["Issued"],
  tax_invoice: ["Issued"],
  payment: ["Received"],
  e_invoice: ["Registered"],
  e_waybill: ["Active", "Expired"],
  challan: ["Created"],
  order: ["Completed"],
};

export const stageOrder: readonly StageKey[] = [
  "lead",
  "outreach",
  "quotation",
  "proforma",
  "tax_invoice",
  "payment",
  "e_invoice",
  "e_waybill",
  "challan",
  "order",
];

export type Stage = { key: StageKey; label: string; state: StageState; count: number; done: number };

function stageCount(journey: LeadJourney, key: StageKey): number {
  switch (key) {
    case "lead":
      return 1;
    case "outreach":
      return journey.counts.outreach;
    case "quotation":
      return journey.counts.quotations;
    case "proforma":
      return journey.counts.proformas;
    case "tax_invoice":
      return journey.counts.taxInvoices;
    case "payment":
      return journey.counts.payments;
    case "e_invoice":
      return journey.counts.eInvoices;
    case "e_waybill":
      return journey.counts.eWaybills;
    case "challan":
      return journey.counts.challans;
    case "order":
      return journey.counts.orders;
    default: {
      const unreachable: never = key;
      return unreachable;
    }
  }
}

function stageLocked(journey: LeadJourney, key: StageKey): boolean {
  switch (key) {
    case "lead":
      return false;
    case "outreach":
    case "quotation":
    case "proforma":
    case "tax_invoice":
      return !journey.access.documents;
    case "payment":
      return !journey.access.payments;
    case "e_invoice":
    case "e_waybill":
    case "challan":
    case "order":
      return !journey.access.operations;
    default: {
      const unreachable: never = key;
      return unreachable;
    }
  }
}

/** One entry per step of the lead's path, so the admin can see at a glance how far it has got. */
export function buildStages(journey: LeadJourney): Stage[] {
  return stageOrder.map((key) => {
    const label = key === "lead" ? "Lead" : kindMeta[key].label;
    if (key === "lead") return { key, label, state: "done", count: 1, done: 1 };
    if (stageLocked(journey, key)) return { key, label, state: "locked", count: 0, done: 0 };
    const count = stageCount(journey, key);
    const done = journey.events.filter(
      (event) => kindMeta[event.kind].stage === key && completedStatuses[key].includes(event.status),
    ).length;
    const state: StageState = done > 0 ? "done" : count > 0 ? "started" : "none";
    return { key, label, state, count, done };
  });
}

export type JourneyState = { label: string; tone: Tone };

export function journeyState(journey: LeadJourney): JourneyState {
  if (journey.lead.journeyArchivedAt) return { label: "Archived", tone: "muted" };
  const money = journey.money;
  if (money && Number(money.invoiced) > 0 && Number(money.outstanding) === 0) return { label: "Paid in full", tone: "paid" };
  if (money && money.overdueCount > 0) return { label: "Payment overdue", tone: "overdue" };
  if (journey.counts.issuedTaxInvoices > 0) return { label: "Invoiced, payment due", tone: "partial" };
  return { label: "In progress", tone: "registered" };
}

export function canArchive(journey: LeadJourney): boolean {
  return !journey.lead.journeyArchivedAt && journey.counts.issuedTaxInvoices > 0;
}

export function statusTone(status: string): Tone {
  switch (status) {
    case "Received":
    case "Accepted":
    case "Paid":
      return "paid";
    case "Sent":
    case "Issued":
    case "Registered":
    case "Active":
    case "Created":
      return "registered";
    case "Pending":
    case "Email draft opened":
    case "Partially paid":
      return "partial";
    case "Overdue":
    case "Rejected":
    case "Expired":
      return "overdue";
    case "Cancelled":
    case "Archived":
      return "muted";
    default:
      return "unpaid";
  }
}

export function paymentTone(payment: NonNullable<JourneyEvent["payment"]>): Tone {
  if (payment.status === "Paid") return "paid";
  if (payment.overdue) return "overdue";
  return payment.status === "Partially paid" ? "partial" : "unpaid";
}

export function money(amount: string | null, currency: string | null, fallback: string): string {
  if (amount === null) return "—";
  return formatInvoiceMoney(amount, currency ?? fallback);
}

export function journeyMoney(value: string, currency: string | null, hasValue: boolean): string {
  if (currency) return formatInvoiceMoney(value, currency);
  return hasValue ? "Mixed currencies" : formatInvoiceMoney(value, null);
}

const dateFormat: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" };

export function formatDay(value: string): string {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-IN", dateFormat);
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("en-IN", { ...dateFormat, hour: "2-digit", minute: "2-digit" });
}

function localDayNumber(value: string): number | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

/** Whole calendar days between the lead being created and an event, or null when a date cannot be read. */
export function dayOffset(startIso: string, eventIso: string): number | null {
  const start = localDayNumber(startIso);
  const end = localDayNumber(eventIso);
  return start === null || end === null ? null : Math.max(0, end - start);
}

export function dayLabel(offset: number | null): string {
  if (offset === null) return "";
  return offset === 0 ? "Same day" : offset === 1 ? "Day 1" : `Day ${offset}`;
}

export function leadDisplayName(lead: { firstName: string; lastName: string; organization: string; code: string }): string {
  return [lead.firstName, lead.lastName].filter(Boolean).join(" ") || lead.organization || lead.code;
}

export function visibleEvents(events: JourneyEvent[], filter: StageKey | "all", newestFirst: boolean): JourneyEvent[] {
  const selected =
    filter === "all" ? events : events.filter((event) => event.kind === "archive" || kindMeta[event.kind].stage === filter);
  return newestFirst ? [...selected].reverse() : selected;
}