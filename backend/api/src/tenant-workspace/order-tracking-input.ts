import { readQueryValue, readPaging, readPick, type Paging } from "./invoicing-input.js";
import { readMultilineText } from "./outreach-input.js";
import { isCalendarDate, readText } from "./tenant-input.js";

export const orderStatuses = ["Pending", "In Progress", "Completed"] as const;
export type OrderStatus = (typeof orderStatuses)[number];

export const stageStatuses = ["Pending", "In Progress", "Completed", "Skipped"] as const;
export type StageStatus = (typeof stageStatuses)[number];

export const stageFilterStatuses = ["Pending", "In Progress", "Completed", "Delayed", "Not Applicable"] as const;
export const delayFilters = ["Delayed", "Within SLA", "Not started"] as const;
export const orderSortFields = ["orderDate", "progress", "status", "invoice", "customer", "code"] as const;
export type OrderSortField = (typeof orderSortFields)[number];

export const workflowTemplateIds = [
  "general-business",
  "medical-devices",
  "manufacturing",
  "wholesale-distribution",
  "professional-services",
  "software-it",
  "retail-ecommerce",
  "custom",
] as const;
export type WorkflowTemplateId = (typeof workflowTemplateIds)[number];

export type OrderTrackingFilters = {
  search?: string;
  status?: OrderStatus;
  workflowVersion?: number;
  currentStage?: string;
  assignedTo?: string;
  delay?: (typeof delayFilters)[number];
  orderFrom?: string;
  orderTo?: string;
  invoiceFrom?: string;
  invoiceTo?: string;
  completedFrom?: string;
  completedTo?: string;
  courier?: string;
  tracking?: string;
  progressMin?: number;
  progressMax?: number;
  stageKey?: string;
  stageStatus?: (typeof stageFilterStatuses)[number];
  leadCode?: string;
  invoiceCode?: string;
  sortBy?: OrderSortField;
  sortDir?: "asc" | "desc";
};

export type OrderCreateStageInput = { id: string; included: boolean; expectedHours?: number | null };

export type OrderCreateInput = {
  quotationCode: string;
  orderDate: string;
  assignedTo: string;
  /** Present only when the person edited the value; otherwise the database pre-fills it from the invoice. */
  courierName?: string;
  trackingNumber?: string;
  remarks: string;
  stages: OrderCreateStageInput[];
};

export type StageUpdateInput = {
  status: StageStatus;
  startedAt?: string;
  completedAt?: string;
  expectedHours?: number | null;
  assignedTo?: string;
  notes?: string;
  details?: Record<string, string>;
  confirmReopen?: boolean;
};

export type OrderUpdateInput = {
  assignedTo?: string;
  courierName?: string;
  trackingNumber?: string;
  remarks?: string;
};

export type WorkflowStageInput = {
  id: string;
  name: string;
  defaultExpectedHours: number | null;
  enabled: boolean;
  required: boolean;
};

export type WorkflowSaveInput = { template: WorkflowTemplateId; stages: WorkflowStageInput[] };

const orderCodePattern = /^OT-\d{1,12}$/;
const taxInvoiceCodePattern = /^INV-\d{1,12}$/;
const quotationCodePattern = /^QT-\d{1,12}$/;
const leadCodePattern = /^LD-\d{1,12}$/;
const stageKeyPattern = /^[a-z0-9][a-z0-9-]{0,63}$/;
const detailKeyPattern = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
const maxStages = 20;
const maxDetails = 30;

export const isOrderCode = (value: string) => orderCodePattern.test(value);
export const isOrderInvoiceCode = (value: string) => taxInvoiceCodePattern.test(value);
export const isQuotationCode = (value: string) => quotationCodePattern.test(value);
export const isStageKey = (value: string) => stageKeyPattern.test(value);

/** Single-line text that may be left out: undefined and null become empty, invalid text becomes null. */
function line(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  return readText(value, max);
}

function block(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  return readMultilineText(value, max);
}

/** Expected hours: a number above zero and up to 8760 (one year), with at most two decimals, or null for no SLA. */
function readHours(value: unknown): number | null | undefined {
  if (value === null || value === "") return null;
  const number = typeof value === "string" ? Number(value.trim()) : value;
  if (typeof number !== "number" || !Number.isFinite(number)) return undefined;
  if (number <= 0 || number > 8760) return undefined;
  return Math.round(number * 100) / 100 === number ? number : undefined;
}

function readIsoInstant(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(text)) return null;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function readOrderCreate(body: Record<string, unknown>): OrderCreateInput | string {
  if (typeof body.quotationCode !== "string" || !quotationCodePattern.test(body.quotationCode)) {
    return "Choose the accepted quotation this order belongs to.";
  }
  if (typeof body.orderDate !== "string" || !isCalendarDate(body.orderDate)) return "Choose the order date.";
  const assignedTo = line(body.assignedTo, 120);
  const remarks = block(body.remarks, 2000);
  if (assignedTo === null) return "Enter a valid assignee.";
  if (remarks === null) return "Enter valid remarks.";
  const input: OrderCreateInput = {
    quotationCode: body.quotationCode,
    orderDate: body.orderDate,
    assignedTo,
    remarks,
    stages: [],
  };
  for (const key of ["courierName", "trackingNumber"] as const) {
    if (body[key] === undefined) continue;
    const value = line(body[key], key === "courierName" ? 160 : 120);
    if (value === null) return key === "courierName" ? "Enter a valid delivery provider." : "Enter a valid tracking reference.";
    input[key] = value;
  }
  if (body.stages !== undefined) {
    if (!Array.isArray(body.stages) || body.stages.length > maxStages) return "Check the workflow stages.";
    const seen = new Set<string>();
    for (const raw of body.stages) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "Check the workflow stages.";
      const stage = raw as Record<string, unknown>;
      if (typeof stage.id !== "string" || !stageKeyPattern.test(stage.id) || seen.has(stage.id)) {
        return "Check the workflow stages.";
      }
      seen.add(stage.id);
      if (typeof stage.included !== "boolean") return "Check the workflow stages.";
      const entry: OrderCreateStageInput = { id: stage.id, included: stage.included };
      if (stage.expectedHours !== undefined) {
        const hours = readHours(stage.expectedHours);
        if (hours === undefined) return "Enter expected hours above zero, up to 8,760, with at most two decimals.";
        entry.expectedHours = hours;
      }
      input.stages.push(entry);
    }
  }
  return input;
}

function readDetails(value: unknown): Record<string, string> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > maxDetails) return null;
  const details: Record<string, string> = {};
  for (const [key, raw] of entries) {
    if (!detailKeyPattern.test(key)) return null;
    const text = line(raw, 500);
    if (text === null) return null;
    details[key] = text;
  }
  return details;
}

export function readStageUpdate(body: Record<string, unknown>): StageUpdateInput | string {
  const status = readPick(typeof body.status === "string" ? body.status : "", stageStatuses);
  if (!status) return "Choose a valid stage status.";
  const input: StageUpdateInput = { status };
  if (body.startedAt !== undefined && body.startedAt !== null && body.startedAt !== "") {
    const at = readIsoInstant(body.startedAt);
    if (!at) return "Enter a valid start date and time.";
    input.startedAt = at;
  }
  if (body.completedAt !== undefined && body.completedAt !== null && body.completedAt !== "") {
    const at = readIsoInstant(body.completedAt);
    if (!at) return "Enter a valid completion date and time.";
    input.completedAt = at;
  }
  if (status === "In Progress" || status === "Completed") {
    if (!input.startedAt) return "Enter when the stage started.";
  }
  if (status === "Completed") {
    if (!input.completedAt) return "Enter when the stage was completed.";
    if (input.startedAt && new Date(input.completedAt) < new Date(input.startedAt)) {
      return "Completion cannot be earlier than the start.";
    }
  }
  if (body.expectedHours !== undefined) {
    const hours = readHours(body.expectedHours);
    if (hours === undefined) return "Enter expected hours above zero, up to 8,760, with at most two decimals.";
    input.expectedHours = hours;
  }
  if (body.assignedTo !== undefined) {
    const assignedTo = line(body.assignedTo, 120);
    if (assignedTo === null) return "Enter a valid assignee.";
    input.assignedTo = assignedTo;
  }
  if (body.notes !== undefined) {
    const notes = block(body.notes, 1200);
    if (notes === null) return "Enter valid remarks.";
    input.notes = notes;
  }
  if (body.details !== undefined) {
    const details = readDetails(body.details);
    if (!details) return "Check the stage details.";
    input.details = details;
  }
  if (body.confirmReopen !== undefined) {
    if (typeof body.confirmReopen !== "boolean") return "Check the confirmation.";
    input.confirmReopen = body.confirmReopen;
  }
  return input;
}

export function readOrderUpdate(body: Record<string, unknown>): OrderUpdateInput | string {
  const input: OrderUpdateInput = {};
  if (body.assignedTo !== undefined) {
    const value = line(body.assignedTo, 120);
    if (value === null) return "Enter a valid assignee.";
    input.assignedTo = value;
  }
  if (body.courierName !== undefined) {
    const value = line(body.courierName, 160);
    if (value === null) return "Enter a valid delivery provider.";
    input.courierName = value;
  }
  if (body.trackingNumber !== undefined) {
    const value = line(body.trackingNumber, 120);
    if (value === null) return "Enter a valid tracking reference.";
    input.trackingNumber = value;
  }
  if (body.remarks !== undefined) {
    const value = block(body.remarks, 2000);
    if (value === null) return "Enter valid remarks.";
    input.remarks = value;
  }
  return Object.keys(input).length === 0 ? "Change at least one field." : input;
}

export function readWorkflowSave(body: Record<string, unknown>): WorkflowSaveInput | string {
  const template = readPick(typeof body.template === "string" ? body.template : "", workflowTemplateIds);
  if (!template) return "Choose a valid workflow template.";
  if (!Array.isArray(body.stages) || body.stages.length === 0 || body.stages.length > maxStages) {
    return `A workflow needs between 1 and ${maxStages} stages.`;
  }
  const stages: WorkflowStageInput[] = [];
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const raw of body.stages) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "Check the workflow stages.";
    const stage = raw as Record<string, unknown>;
    if (typeof stage.id !== "string" || !stageKeyPattern.test(stage.id) || ids.has(stage.id)) {
      return "Every stage needs a unique identifier.";
    }
    const name = readText(stage.name, 80);
    if (!name) return "Every stage needs a name of up to 80 characters.";
    const lowered = name.toLowerCase();
    if (names.has(lowered)) return "Stage names must be unique.";
    if (typeof stage.enabled !== "boolean" || typeof stage.required !== "boolean") return "Check the workflow stages.";
    const hours = stage.defaultExpectedHours === undefined ? null : readHours(stage.defaultExpectedHours);
    if (hours === undefined) return "Enter expected hours above zero, up to 8,760, with at most two decimals.";
    ids.add(stage.id);
    names.add(lowered);
    stages.push({ id: stage.id, name, defaultExpectedHours: hours, enabled: stage.enabled, required: stage.required });
  }
  if (!stages.some((stage) => stage.enabled && stage.required)) return "Keep at least one enabled required stage.";
  return { template, stages };
}

function readDateFilter(query: Record<string, unknown>, key: string): string | null | undefined {
  const value = readQueryValue(query, key);
  if (value === undefined) return undefined;
  return value !== null && isCalendarDate(value) ? value : null;
}

function readTextFilter(query: Record<string, unknown>, key: string, max: number): string | null | undefined {
  const value = readQueryValue(query, key);
  if (value === undefined) return undefined;
  if (value === null) return null;
  const text = readText(value, max);
  return text ? text : null;
}

function readPercent(query: Record<string, unknown>, key: string): number | null | undefined {
  const value = readQueryValue(query, key);
  if (value === undefined) return undefined;
  if (value === null || !/^\d{1,3}$/.test(value)) return null;
  const number = Number(value);
  return number <= 100 ? number : null;
}

export function readOrderTrackingFilters(query: Record<string, unknown>): OrderTrackingFilters | string {
  const filters: OrderTrackingFilters = {};

  const search = readTextFilter(query, "search", 100);
  if (search === null) return "Enter valid search text.";
  if (search !== undefined) filters.search = search;

  const status = readQueryValue(query, "status");
  if (status === null) return "Choose a valid status.";
  if (status !== undefined) {
    const picked = readPick(status, orderStatuses);
    if (!picked) return "Choose a valid status.";
    filters.status = picked;
  }

  const version = readQueryValue(query, "workflowVersion");
  if (version === null || (version !== undefined && !/^\d{1,6}$/.test(version))) return "Choose a valid workflow version.";
  if (version !== undefined) filters.workflowVersion = Number(version);

  const current = readQueryValue(query, "currentStage");
  if (current === null || (current !== undefined && !stageKeyPattern.test(current))) return "Choose a valid stage.";
  if (current !== undefined) filters.currentStage = current;

  const assigned = readTextFilter(query, "assignedTo", 120);
  if (assigned === null) return "Choose a valid assignee.";
  if (assigned !== undefined) filters.assignedTo = assigned;

  const delay = readQueryValue(query, "delay");
  if (delay === null) return "Choose a valid delay filter.";
  if (delay !== undefined) {
    const picked = readPick(delay, delayFilters);
    if (!picked) return "Choose a valid delay filter.";
    filters.delay = picked;
  }

  for (const key of ["orderFrom", "orderTo", "invoiceFrom", "invoiceTo", "completedFrom", "completedTo"] as const) {
    const value = readDateFilter(query, key);
    if (value === null) return "Choose a valid date range.";
    if (value !== undefined) filters[key] = value;
  }
  if (
    (filters.orderFrom && filters.orderTo && filters.orderFrom > filters.orderTo) ||
    (filters.invoiceFrom && filters.invoiceTo && filters.invoiceFrom > filters.invoiceTo) ||
    (filters.completedFrom && filters.completedTo && filters.completedFrom > filters.completedTo)
  ) {
    return "The end date cannot be before the start date.";
  }

  const courier = readTextFilter(query, "courier", 160);
  if (courier === null) return "Enter a valid delivery provider.";
  if (courier !== undefined) filters.courier = courier;
  const tracking = readTextFilter(query, "tracking", 120);
  if (tracking === null) return "Enter a valid tracking reference.";
  if (tracking !== undefined) filters.tracking = tracking;

  const min = readPercent(query, "progressMin");
  const max = readPercent(query, "progressMax");
  if (min === null || max === null) return "Choose a progress between 0 and 100.";
  if (min !== undefined) filters.progressMin = min;
  if (max !== undefined) filters.progressMax = max;
  if (min !== undefined && max !== undefined && min > max) return "The minimum progress cannot be above the maximum.";

  const stageKey = readQueryValue(query, "stageKey");
  if (stageKey === null || (stageKey !== undefined && !stageKeyPattern.test(stageKey))) return "Choose a valid stage.";
  const stageStatus = readQueryValue(query, "stageStatus");
  if (stageStatus === null) return "Choose a valid stage status.";
  if (stageStatus !== undefined) {
    const picked = readPick(stageStatus, stageFilterStatuses);
    if (!picked) return "Choose a valid stage status.";
    if (stageKey === undefined) return "Choose the stage to filter by status.";
    filters.stageStatus = picked;
  }
  if (stageKey !== undefined) filters.stageKey = stageKey;

  const leadCode = readQueryValue(query, "leadCode");
  if (leadCode === null || (leadCode !== undefined && !leadCodePattern.test(leadCode))) return "Choose a valid lead.";
  if (leadCode !== undefined) filters.leadCode = leadCode;
  const invoiceCode = readQueryValue(query, "invoiceCode");
  if (invoiceCode === null || (invoiceCode !== undefined && !taxInvoiceCodePattern.test(invoiceCode))) {
    return "Choose a valid tax invoice.";
  }
  if (invoiceCode !== undefined) filters.invoiceCode = invoiceCode;

  const sortBy = readQueryValue(query, "sortBy");
  if (sortBy === null) return "Choose a valid sort.";
  if (sortBy !== undefined) {
    const picked = readPick(sortBy, orderSortFields);
    if (!picked) return "Choose a valid sort.";
    filters.sortBy = picked;
  }
  const sortDir = readQueryValue(query, "sortDir");
  if (sortDir === null || (sortDir !== undefined && sortDir !== "asc" && sortDir !== "desc")) return "Choose a valid sort.";
  if (sortDir !== undefined) filters.sortDir = sortDir;
  return filters;
}

export function readOrderTrackingPaging(query: Record<string, unknown>): Paging | string {
  return readPaging(query, 25, 100);
}
