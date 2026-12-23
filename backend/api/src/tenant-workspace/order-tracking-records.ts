import { parsePayment, type InvoicePaymentState } from "./invoicing-records.js";
import { nullableString } from "./quotation-records.js";
import {
  orderStatuses,
  stageStatuses,
  workflowTemplateIds,
  type OrderStatus,
  type StageStatus,
  type WorkflowStageInput,
  type WorkflowTemplateId,
} from "./order-tracking-input.js";
import { asRecord, count, parseJson, str, type JsonRecord } from "./tenant-records.js";

export type OrderStage = {
  key: string;
  name: string;
  sequence: number;
  required: boolean;
  status: StageStatus;
  expectedHours: number | null;
  startedAt: string | null;
  dueAt: string | null;
  completedAt: string | null;
  assignedTo: string;
  notes: string;
  details: Record<string, string>;
  actualHours: number | null;
  delayHours: number | null;
};

export type OrderActivity = {
  id: string;
  stageKey: string | null;
  stageName: string | null;
  action: string;
  previousValue: string;
  newValue: string;
  actor: string;
  at: string;
};

export type OrderLinks = {
  payment: InvoicePaymentState;
  dispatch: Array<{
    line: number;
    name: string;
    unit: string;
    quantityText: string;
    dispatched: string;
    remaining: string | null;
  }>;
  challans: Array<{
    code: string;
    status: string;
    date: string;
    dispatchedThrough: string;
    trackingNumber: string;
    goods: string;
  }>;
  eWaybills: Array<{
    code: string;
    status: string;
    ewbNumber: string;
    validUntil: string | null;
    transporterName: string;
    vehicleNumber: string;
  }>;
  eInvoices: Array<{ code: string; status: string; ackNumber: string }>;
};

export type TenantOrder = {
  code: string;
  status: OrderStatus;
  orderDate: string;
  invoiceDate: string;
  customerName: string;
  assignedTo: string;
  contactPerson: string;
  contactMobile: string;
  email: string;
  billingAddress: string;
  shippingAddress: string;
  productDetails: string;
  quantity: string;
  invoiceValue: string;
  currency: string;
  courierName: string;
  trackingNumber: string;
  remarks: string;
  workflowTemplate: string;
  workflowVersion: number;
  startedAt: string | null;
  completedAt: string | null;
  ownerRef: string;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  progress: number;
  delayed: boolean;
  currentStage: { key: string; name: string; status: StageStatus } | null;
  quotationCode: string;
  dispatched: boolean;
  received: boolean;
  invoiceSendStatus: string;
  taxInvoice: { code: string; date: string; total: string; currency: string; status: string } | null;
  lead: { code: string; name: string; organization: string; email: string; phone: string };
  stages: OrderStage[];
};

export type TenantOrderDetail = TenantOrder & { activities: OrderActivity[]; links: OrderLinks };

export type OrderSummary = { pending: number; inProgress: number; completed: number; delayed: number };

export type OrderPage = {
  total: number;
  items: TenantOrder[];
  summary: OrderSummary;
  filterOptions: {
    workflowVersions: number[];
    assignees: string[];
    stages: Array<{ key: string; name: string }>;
  };
};

export type EligibleOrderQuotation = {
  code: string;
  leadCode: string;
  leadName: string;
  leadOrganization: string;
  leadEmail: string;
  customerName: string;
  quotationDate: string;
  total: string;
  currency: string;
  subject: string;
};

export type EligibleOrderQuotationPage = { total: number; items: EligibleOrderQuotation[] };

export type OrderWorkflow = {
  template: WorkflowTemplateId;
  version: number;
  stages: Array<WorkflowStageInput & { sequence: number }>;
  saved: boolean;
  updatedAt: string | null;
  updatedBy: string;
};

const orderDetailKeys = [
  "orderDate",
  "contactPerson",
  "contactMobile",
  "email",
  "billingAddress",
  "shippingAddress",
  "productDetails",
  "quantity",
  "courierName",
  "trackingNumber",
  "courierSource",
  "trackingSource",
] as const;

export type OrderPrefill = {
  quotation: { code: string; date: string; status: string; customerName: string; total: string; currency: string; subject: string };
  lead: { code: string; name: string; organization: string; email: string; phone: string; address: string };
  details: Record<(typeof orderDetailKeys)[number], string>;
  today: string;
  workflow: OrderWorkflow;
  existingOrder: string | null;
};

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

function nullableNumber(record: JsonRecord, key: string): number | null | undefined {
  const value = record[key];
  if (value === null || value === undefined) return null;
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function parseStage(value: unknown): OrderStage | null {
  const record = asRecord(value);
  if (!record) return null;
  const text = allStrings(record, ["key", "name", "assignedTo", "notes"] as const);
  const sequence = count(record, "sequence");
  const status = stageStatuses.find((candidate) => candidate === record.status);
  const expectedHours = nullableNumber(record, "expectedHours");
  const actualHours = nullableNumber(record, "actualHours");
  const delayHours = nullableNumber(record, "delayHours");
  const startedAt = nullableString(record, "startedAt");
  const dueAt = nullableString(record, "dueAt");
  const completedAt = nullableString(record, "completedAt");
  const detailRecord = asRecord(record.details);
  if (
    !text ||
    sequence === null ||
    !status ||
    typeof record.required !== "boolean" ||
    expectedHours === undefined ||
    actualHours === undefined ||
    delayHours === undefined ||
    startedAt === undefined ||
    dueAt === undefined ||
    completedAt === undefined ||
    !detailRecord
  ) {
    return null;
  }
  const details: Record<string, string> = {};
  for (const [key, entry] of Object.entries(detailRecord)) {
    if (typeof entry !== "string") return null;
    details[key] = entry;
  }
  return {
    ...text,
    sequence,
    required: record.required,
    status,
    expectedHours,
    startedAt,
    dueAt,
    completedAt,
    details,
    actualHours,
    delayHours,
  };
}

const orderTextKeys = [
  "code",
  "orderDate",
  "invoiceDate",
  "customerName",
  "assignedTo",
  "contactPerson",
  "contactMobile",
  "email",
  "billingAddress",
  "shippingAddress",
  "productDetails",
  "quantity",
  "invoiceValue",
  "currency",
  "courierName",
  "trackingNumber",
  "remarks",
  "workflowTemplate",
  "ownerRef",
  "ownerName",
  "createdAt",
  "updatedAt",
] as const;

export function parseTenantOrder(value: unknown): TenantOrder | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.stages)) return null;
  const text = allStrings(record, orderTextKeys);
  const status = orderStatuses.find((candidate) => candidate === record.status);
  const workflowVersion = count(record, "workflowVersion");
  const progress = count(record, "progress");
  const startedAt = nullableString(record, "startedAt");
  const completedAt = nullableString(record, "completedAt");
  const invoiceText =
    record.taxInvoice === null
      ? null
      : allStrings(asRecord(record.taxInvoice), ["code", "date", "total", "currency", "status"] as const);
  const lead = allStrings(asRecord(record.lead), ["code", "name", "organization", "email", "phone"] as const);
  const quotationCode = typeof record.quotationCode === "string" ? record.quotationCode : "";
  const invoiceSendStatus = typeof record.invoiceSendStatus === "string" ? record.invoiceSendStatus : "";
  const currentRecord = record.currentStage === null ? null : asRecord(record.currentStage);
  let currentStage: TenantOrder["currentStage"] = null;
  if (currentRecord) {
    const key = str(currentRecord, "key");
    const name = str(currentRecord, "name");
    const currentStatus = stageStatuses.find((candidate) => candidate === currentRecord.status);
    if (key === null || name === null || !currentStatus) return null;
    currentStage = { key, name, status: currentStatus };
  } else if (record.currentStage !== null) {
    return null;
  }
  if (
    !text ||
    !status ||
    workflowVersion === null ||
    progress === null ||
    startedAt === undefined ||
    completedAt === undefined ||
    typeof record.delayed !== "boolean" ||
    typeof record.dispatched !== "boolean" ||
    typeof record.received !== "boolean" ||
    (record.taxInvoice !== null && !invoiceText) ||
    !lead
  ) {
    return null;
  }
  const stages: OrderStage[] = [];
  for (const raw of record.stages) {
    const stage = parseStage(raw);
    if (!stage) return null;
    stages.push(stage);
  }
  return {
    ...text,
    status,
    workflowVersion,
    startedAt,
    completedAt,
    progress,
    delayed: record.delayed,
    quotationCode,
    dispatched: record.dispatched,
    received: record.received,
    invoiceSendStatus,
    currentStage,
    taxInvoice: invoiceText,
    lead,
    stages,
  };
}

function parseActivity(value: unknown): OrderActivity | null {
  const record = asRecord(value);
  if (!record) return null;
  const text = allStrings(record, ["id", "action", "previousValue", "newValue", "actor", "at"] as const);
  const stageKey = nullableString(record, "stageKey");
  const stageName = nullableString(record, "stageName");
  if (!text || stageKey === undefined || stageName === undefined) return null;
  return { ...text, stageKey, stageName };
}

function parseList<T>(value: unknown, parse: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value)) return null;
  const items: T[] = [];
  for (const raw of value) {
    const item = parse(raw);
    if (item === null) return null;
    items.push(item);
  }
  return items;
}

function parseLinks(value: unknown): OrderLinks | null {
  const record = asRecord(value);
  if (!record) return null;
  const payment = parsePayment(record.payment);
  const dispatch = parseList(record.dispatch, (raw) => {
    const item = asRecord(raw);
    const text = allStrings(item, ["name", "unit", "quantityText", "dispatched"] as const);
    const remaining = item ? nullableString(item, "remaining") : undefined;
    const line = item ? count(item, "line") : null;
    if (!text || remaining === undefined || line === null) return null;
    return { line, ...text, remaining };
  });
  const challans = parseList(record.challans, (raw) => {
    const item = asRecord(raw);
    const text = allStrings(item, ["code", "status", "date", "dispatchedThrough", "trackingNumber"] as const);
    const goods = item ? nullableString(item, "goods") : undefined;
    if (!text || goods === undefined) return null;
    return { ...text, goods: goods ?? "" };
  });
  const eWaybills = parseList(record.eWaybills, (raw) => {
    const item = asRecord(raw);
    const text = allStrings(item, ["code", "status", "ewbNumber", "transporterName", "vehicleNumber"] as const);
    const validUntil = item ? nullableString(item, "validUntil") : undefined;
    if (!text || validUntil === undefined) return null;
    return { ...text, validUntil };
  });
  const eInvoices = parseList(record.eInvoices, (raw) => {
    const item = asRecord(raw);
    const text = allStrings(item, ["code", "status", "ackNumber"] as const);
    return text ?? null;
  });
  if (!payment || !dispatch || !challans || !eWaybills || !eInvoices) return null;
  return { payment, dispatch, challans, eWaybills, eInvoices };
}

export function parseTenantOrderDetail(value: unknown): TenantOrderDetail | null {
  const record = asRecord(parseJson(value));
  const order = parseTenantOrder(record);
  if (!record || !order) return null;
  const activities = parseList(record.activities, parseActivity);
  const links = parseLinks(record.links);
  if (!activities || !links) return null;
  return { ...order, activities, links };
}

export function parseOrderPage(value: unknown): OrderPage | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const total = count(record, "total");
  const summary = asRecord(record.summary);
  const pending = summary ? count(summary, "pending") : null;
  const inProgress = summary ? count(summary, "inProgress") : null;
  const completed = summary ? count(summary, "completed") : null;
  const delayed = summary ? count(summary, "delayed") : null;
  const items = parseList(record.items, parseTenantOrder);
  const options = asRecord(record.filterOptions);
  const versions = options
    ? parseList(options.workflowVersions, (raw) => (typeof raw === "number" && Number.isInteger(raw) ? raw : null))
    : null;
  const assignees = options ? parseList(options.assignees, (raw) => (typeof raw === "string" ? raw : null)) : null;
  const stages = options
    ? parseList(options.stages, (raw) => {
        const item = asRecord(raw);
        const key = item ? str(item, "key") : null;
        const name = item ? str(item, "name") : null;
        return key === null || name === null ? null : { key, name };
      })
    : null;
  if (
    total === null ||
    pending === null ||
    inProgress === null ||
    completed === null ||
    delayed === null ||
    !items ||
    !versions ||
    !assignees ||
    !stages
  ) {
    return null;
  }
  return {
    total,
    items,
    summary: { pending, inProgress, completed, delayed },
    filterOptions: { workflowVersions: versions, assignees, stages },
  };
}

export function parseEligibleOrderQuotations(value: unknown): EligibleOrderQuotationPage | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const total = count(record, "total");
  const items = parseList(record.items, (raw) =>
    allStrings(asRecord(raw), [
      "code",
      "leadCode",
      "leadName",
      "leadOrganization",
      "leadEmail",
      "customerName",
      "quotationDate",
      "total",
      "currency",
      "subject",
    ] as const),
  );
  if (total === null || !items) return null;
  return { total, items };
}

export function parseOrderWorkflow(value: unknown): OrderWorkflow | null {
  const record = asRecord(parseJson(value));
  if (!record || !Array.isArray(record.stages)) return null;
  const template = workflowTemplateIds.find((candidate) => candidate === record.template);
  const version = count(record, "version");
  const updatedAt = nullableString(record, "updatedAt");
  const updatedBy = str(record, "updatedBy");
  if (!template || version === null || updatedAt === undefined || updatedBy === null || typeof record.saved !== "boolean") {
    return null;
  }
  const stages = parseList(record.stages, (raw) => {
    const item = asRecord(raw);
    const text = allStrings(item, ["id", "name"] as const);
    const sequence = item ? count(item, "sequence") : null;
    const hours = item ? nullableNumber(item, "defaultExpectedHours") : undefined;
    if (!item || !text || sequence === null || hours === undefined) return null;
    if (typeof item.enabled !== "boolean" || typeof item.required !== "boolean") return null;
    return { ...text, sequence, defaultExpectedHours: hours, enabled: item.enabled, required: item.required };
  });
  if (!stages) return null;
  return { template, version, stages, saved: record.saved, updatedAt, updatedBy };
}

export function parseOrderPrefill(value: unknown): OrderPrefill | null {
  const record = asRecord(parseJson(value));
  if (!record) return null;
  const quotation = allStrings(asRecord(record.quotation), [
    "code",
    "date",
    "status",
    "customerName",
    "total",
    "currency",
    "subject",
  ] as const);
  const lead = allStrings(asRecord(record.lead), ["code", "name", "organization", "email", "phone", "address"] as const);
  const details = allStrings(asRecord(record.details), orderDetailKeys);
  const today = str(record, "today");
  const workflow = parseOrderWorkflow(record.workflow);
  const existingOrder = nullableString(record, "existingOrder");
  if (!quotation || !lead || !details || today === null || !workflow || existingOrder === undefined) {
    return null;
  }
  return { quotation, lead, details, today, workflow, existingOrder };
}
