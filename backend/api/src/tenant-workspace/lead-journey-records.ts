import { asRecord, count, parseJson, parseTenantLead, str, type JsonRecord, type TenantLead } from "./tenant-records.js";

export const journeyEventKinds = [
  "lead",
  "archive",
  "outreach",
  "quotation",
  "proforma",
  "tax_invoice",
  "payment",
  "e_invoice",
  "e_waybill",
  "challan",
  "order",
] as const;
export const journeyRefKinds = ["quotation", "tax_invoice"] as const;

export type JourneyEventKind = (typeof journeyEventKinds)[number];
export type JourneyRefKind = (typeof journeyRefKinds)[number];

export type JourneyEvent = {
  kind: JourneyEventKind;
  code: string;
  title: string;
  status: string;
  at: string;
  amount: string | null;
  currency: string | null;
  ownerName: string;
  facts: Array<{ label: string; value: string }>;
  refs: Array<{ kind: JourneyRefKind; code: string }>;
  payment: { status: string; paid: string; outstanding: string; overdue: boolean } | null;
};

export type JourneyCounts = {
  outreach: number;
  quotations: number;
  proformas: number;
  taxInvoices: number;
  issuedTaxInvoices: number;
  payments: number;
  eInvoices: number;
  eWaybills: number;
  challans: number;
  orders: number;
};

export type JourneyMoney = {
  currency: string | null;
  invoiced: string;
  received: string;
  outstanding: string;
  overdue: string;
  overdueCount: number;
};

export type LeadJourney = {
  lead: TenantLead;
  today: string;
  generatedAt: string;
  access: { documents: boolean; operations: boolean; payments: boolean };
  counts: JourneyCounts;
  money: JourneyMoney | null;
  truncated: boolean;
  events: JourneyEvent[];
};

function nullableText(record: JsonRecord, key: string): string | null | undefined {
  const value = record[key];
  if (value === null) return null;
  return typeof value === "string" ? value : undefined;
}

function parseFacts(value: unknown): JourneyEvent["facts"] | null {
  if (!Array.isArray(value)) return null;
  const facts: JourneyEvent["facts"] = [];
  for (const item of value) {
    const record = asRecord(item);
    const label = record ? str(record, "label") : null;
    const text = record ? str(record, "value") : null;
    if (label === null || text === null) return null;
    facts.push({ label, value: text });
  }
  return facts;
}

function parseRefs(value: unknown): JourneyEvent["refs"] | null {
  if (!Array.isArray(value)) return null;
  const refs: JourneyEvent["refs"] = [];
  for (const item of value) {
    const record = asRecord(item);
    const kind = journeyRefKinds.find((candidate) => candidate === record?.kind);
    const code = record ? str(record, "code") : null;
    if (!kind || code === null) return null;
    refs.push({ kind, code });
  }
  return refs;
}

function parsePayment(value: unknown): JourneyEvent["payment"] | undefined {
  if (value === null) return null;
  const record = asRecord(value);
  const status = record ? str(record, "status") : null;
  const paid = record ? str(record, "paid") : null;
  const outstanding = record ? str(record, "outstanding") : null;
  if (!record || status === null || paid === null || outstanding === null || typeof record.overdue !== "boolean") {
    return undefined;
  }
  return { status, paid, outstanding, overdue: record.overdue };
}

function parseEvent(value: unknown): JourneyEvent | null {
  const record = asRecord(value);
  if (!record) return null;
  const kind = journeyEventKinds.find((candidate) => candidate === record.kind);
  const code = str(record, "code");
  const title = str(record, "title");
  const status = str(record, "status");
  const at = str(record, "at");
  const ownerName = str(record, "ownerName");
  const amount = nullableText(record, "amount");
  const currency = nullableText(record, "currency");
  const facts = parseFacts(record.facts);
  const refs = parseRefs(record.refs);
  const payment = parsePayment(record.payment);
  if (
    !kind ||
    code === null ||
    title === null ||
    status === null ||
    at === null ||
    ownerName === null ||
    amount === undefined ||
    currency === undefined ||
    !facts ||
    !refs ||
    payment === undefined
  ) {
    return null;
  }
  return { kind, code, title, status, at, amount, currency, ownerName, facts, refs, payment };
}

function parseCounts(value: unknown): JourneyCounts | null {
  const record = asRecord(value);
  if (!record) return null;
  const outreach = count(record, "outreach");
  const quotations = count(record, "quotations");
  const proformas = count(record, "proformas");
  const taxInvoices = count(record, "taxInvoices");
  const issuedTaxInvoices = count(record, "issuedTaxInvoices");
  const payments = count(record, "payments");
  const eInvoices = count(record, "eInvoices");
  const eWaybills = count(record, "eWaybills");
  const challans = count(record, "challans");
  const orders = count(record, "orders");
  if (
    outreach === null ||
    quotations === null ||
    proformas === null ||
    taxInvoices === null ||
    issuedTaxInvoices === null ||
    payments === null ||
    eInvoices === null ||
    eWaybills === null ||
    challans === null ||
    orders === null
  ) {
    return null;
  }
  return { outreach, quotations, proformas, taxInvoices, issuedTaxInvoices, payments, eInvoices, eWaybills, challans, orders };
}

function parseMoney(value: unknown): JourneyMoney | null | undefined {
  if (value === null) return null;
  const record = asRecord(value);
  if (!record) return undefined;
  const currency = nullableText(record, "currency");
  const invoiced = str(record, "invoiced");
  const received = str(record, "received");
  const outstanding = str(record, "outstanding");
  const overdue = str(record, "overdue");
  const overdueCount = count(record, "overdueCount");
  if (
    currency === undefined ||
    invoiced === null ||
    received === null ||
    outstanding === null ||
    overdue === null ||
    overdueCount === null
  ) {
    return undefined;
  }
  return { currency, invoiced, received, outstanding, overdue, overdueCount };
}

export function parseLeadJourney(value: unknown): LeadJourney | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.events)) return null;
  const lead = parseTenantLead(record.lead);
  const today = str(record, "today");
  const generatedAt = str(record, "generatedAt");
  const access = asRecord(record.access);
  const counts = parseCounts(record.counts);
  const money = parseMoney(record.money);
  if (
    !lead ||
    today === null ||
    generatedAt === null ||
    !access ||
    typeof access.documents !== "boolean" ||
    typeof access.operations !== "boolean" ||
    typeof access.payments !== "boolean" ||
    !counts ||
    money === undefined ||
    typeof record.truncated !== "boolean"
  ) {
    return null;
  }
  const events: JourneyEvent[] = [];
  for (const item of record.events) {
    const event = parseEvent(item);
    if (!event) return null;
    events.push(event);
  }
  return {
    lead,
    today,
    generatedAt,
    access: { documents: access.documents, operations: access.operations, payments: access.payments },
    counts,
    money,
    truncated: record.truncated,
    events,
  };
}