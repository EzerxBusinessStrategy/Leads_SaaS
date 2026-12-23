import type {
  ApiOrder,
  OrderCreateValues,
  OrderPrefill,
  OrderStage,
  StageStatus,
  StageUpdateValues,
} from "./order-tracking-api";

export const orderStatusOptions = ["Pending", "In Progress", "Completed"] as const;
export const delayOptions = ["Delayed", "Within SLA", "Not started"] as const;
export const stageFilterStatuses = ["Pending", "In Progress", "Completed", "Delayed", "Not Applicable"] as const;
export const sortOptions = [
  { value: "orderDate", label: "Order date" },
  { value: "progress", label: "Progress" },
  { value: "status", label: "Status" },
  { value: "invoice", label: "Tax invoice" },
  { value: "customer", label: "Customer" },
  { value: "code", label: "Order ID" },
] as const;

export type SortField = (typeof sortOptions)[number]["value"];

export type OrderListFilters = {
  search: string;
  status: string;
  delay: string;
  assignedTo: string;
  currentStage: string;
  workflowVersion: string;
  orderFrom: string;
  orderTo: string;
  invoiceFrom: string;
  invoiceTo: string;
  completedFrom: string;
  completedTo: string;
  courier: string;
  tracking: string;
  progressMin: string;
  progressMax: string;
  stageKey: string;
  stageStatus: string;
  sortBy: SortField;
  sortDir: "asc" | "desc";
};

export const emptyFilters: OrderListFilters = {
  search: "",
  status: "",
  delay: "",
  assignedTo: "",
  currentStage: "",
  workflowVersion: "",
  orderFrom: "",
  orderTo: "",
  invoiceFrom: "",
  invoiceTo: "",
  completedFrom: "",
  completedTo: "",
  courier: "",
  tracking: "",
  progressMin: "",
  progressMax: "",
  stageKey: "",
  stageStatus: "",
  sortBy: "orderDate",
  sortDir: "desc",
};

const filterLabels: Array<[keyof OrderListFilters, string]> = [
  ["search", "Search"],
  ["status", "Status"],
  ["delay", "Delay"],
  ["assignedTo", "Assigned to"],
  ["currentStage", "Current stage"],
  ["workflowVersion", "Workflow version"],
  ["orderFrom", "Order from"],
  ["orderTo", "Order to"],
  ["invoiceFrom", "Invoice from"],
  ["invoiceTo", "Invoice to"],
  ["completedFrom", "Completed from"],
  ["completedTo", "Completed to"],
  ["courier", "Delivery provider"],
  ["tracking", "Tracking reference"],
  ["progressMin", "Progress at least"],
  ["progressMax", "Progress at most"],
  ["stageKey", "Stage"],
  ["stageStatus", "Stage status"],
];

/** The filters the person has set, as label and value pairs for the chips above the table. */
export function activeFilters(filters: OrderListFilters): Array<{ key: keyof OrderListFilters; label: string; value: string }> {
  return filterLabels
    .filter(([key]) => String(filters[key]).trim() !== "")
    .map(([key, label]) => ({ key, label, value: String(filters[key]) }));
}

/** The stage filter only makes sense with a stage; the server rejects a stage status without one. */
export function listQuery(filters: OrderListFilters, offset: number, limit: number): string {
  const params = new URLSearchParams();
  for (const [key] of filterLabels) {
    const value = String(filters[key]).trim();
    if (!value) continue;
    if (key === "stageStatus" && !filters.stageKey) continue;
    params.set(key, value);
  }
  params.set("sortBy", filters.sortBy);
  params.set("sortDir", filters.sortDir);
  params.set("limit", String(limit));
  params.set("offset", String(offset));
  return params.toString();
}

/** Returns a message when the ranges are impossible, so the request is not sent. */
export function filterProblem(filters: OrderListFilters): string {
  if (filters.orderFrom && filters.orderTo && filters.orderFrom > filters.orderTo) return "The order date range ends before it starts.";
  if (filters.invoiceFrom && filters.invoiceTo && filters.invoiceFrom > filters.invoiceTo) return "The invoice date range ends before it starts.";
  if (filters.completedFrom && filters.completedTo && filters.completedFrom > filters.completedTo) return "The completion date range ends before it starts.";
  const min = filters.progressMin.trim();
  const max = filters.progressMax.trim();
  for (const value of [min, max]) {
    if (value && !(/^\d{1,3}$/.test(value) && Number(value) <= 100)) return "Progress must be a whole number from 0 to 100.";
  }
  if (min && max && Number(min) > Number(max)) return "The minimum progress is above the maximum.";
  return "";
}

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function displayDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormat.format(date);
}

export function displayDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateTimeFormat.format(date);
}

export function formatHours(value: number | null): string {
  return value === null ? "—" : `${Number.parseFloat(value.toFixed(2))} h`;
}

const pad = (value: number) => String(value).padStart(2, "0");

/** A UTC timestamp as the local "YYYY-MM-DDTHH:mm" value a datetime-local input expects. */
export function toLocalInput(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A datetime-local value (local time) as a UTC ISO timestamp; empty when it is not a real date and time. */
export function fromLocalInput(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

export function localToday(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Whether the stage is past its expected hours while still running. */
export function isStageDelayed(stage: OrderStage): boolean {
  return stage.status === "In Progress" && stage.delayHours !== null && stage.delayHours > 0;
}

/**
 * When the order should finish if every remaining stage takes its expected hours, counted from the running stage's
 * start (or the previous stage's completion). Empty when a remaining stage has no SLA or there is no anchor.
 */
export function expectedCompletion(order: Pick<ApiOrder, "stages">): string {
  const remaining = order.stages.filter((stage) => stage.status !== "Completed" && stage.status !== "Skipped");
  const current = remaining[0];
  if (!current) return "";
  const previous = order.stages
    .filter((stage) => stage.sequence < current.sequence && stage.status === "Completed")
    .sort((left, right) => right.sequence - left.sequence)[0];
  const anchor = current.status === "In Progress" ? current.startedAt : previous?.completedAt;
  if (!anchor || remaining.some((stage) => stage.expectedHours === null)) return "";
  const hours = remaining.reduce((total, stage) => total + (stage.expectedHours ?? 0), 0);
  const expected = new Date(new Date(anchor).getTime() + hours * 3_600_000);
  return Number.isNaN(expected.getTime()) ? "" : expected.toISOString();
}

/** The stage a person should work on next: the first one that is not Completed or Skipped. */
export function nextStage(order: Pick<ApiOrder, "stages">): OrderStage | null {
  return order.stages.find((stage) => stage.status !== "Completed" && stage.status !== "Skipped") ?? null;
}

/** A stage can start or complete only when every earlier stage is Completed or Skipped. */
export function isStageAvailable(order: Pick<ApiOrder, "stages">, stage: OrderStage): boolean {
  return order.stages.every(
    (other) => other.sequence >= stage.sequence || other.status === "Completed" || other.status === "Skipped",
  );
}

/** Receipt stages are the ones whose names record customer acceptance or receipt. */
export function isReceiptStage(name: string): boolean {
  return /(accept|received|receipt)/i.test(name);
}

/**
 * The order row can offer a tax invoice once fulfillment has reached receipt, or once dispatch or receipt
 * is already recorded, and no invoice exists yet.
 */
export function readyForTaxInvoice(
  order: Pick<ApiOrder, "taxInvoice" | "received" | "dispatched" | "currentStage" | "stages">,
): boolean {
  if (order.taxInvoice) return false;
  if (order.received || order.dispatched) return true;
  const receipt = order.stages.find((stage) => isReceiptStage(stage.name));
  if (!receipt) return false;
  if (receipt.status === "In Progress" || receipt.status === "Completed") return true;
  return order.currentStage?.key === receipt.key;
}

export type StageMoveStatus = "Pending" | "In Progress" | "Completed";
export type StageMoveStep = { key: string; values: StageUpdateValues };

function stageStamp(existing: string | null, now: Date): string {
  return existing ?? now.toISOString();
}

/**
 * Builds the stage writes that move an order to the chosen stage and status. Later stages return to Pending,
 * then earlier unfinished stages are completed or skipped, so the list shows the chosen stage as soon as the
 * save returns.
 */
export function stageMoveUpdates(
  order: Pick<ApiOrder, "stages">,
  stageKey: string,
  status: StageMoveStatus,
  now: Date = new Date(),
): StageMoveStep[] | string {
  const target = order.stages.find((stage) => stage.key === stageKey);
  if (!target) return "Choose a valid stage.";
  const steps: StageMoveStep[] = [];
  const later = order.stages
    .filter((stage) => stage.sequence > target.sequence && stage.status !== "Pending")
    .sort((left, right) => right.sequence - left.sequence);
  for (const stage of later) {
    steps.push({ key: stage.key, values: { status: "Pending" } });
  }
  const earlier = order.stages
    .filter((stage) => stage.sequence < target.sequence && stage.status !== "Completed" && stage.status !== "Skipped")
    .sort((left, right) => left.sequence - right.sequence);
  for (const stage of earlier) {
    if (!stage.required && stage.status === "Pending") {
      steps.push({ key: stage.key, values: { status: "Skipped" } });
      continue;
    }
    const startedAt = stageStamp(stage.startedAt, now);
    const completedAt = new Date(Math.max(now.getTime(), new Date(startedAt).getTime())).toISOString();
    steps.push({
      key: stage.key,
      values: { status: "Completed", startedAt, completedAt },
    });
  }
  const values: StageUpdateValues = { status };
  if (status !== "Pending") values.startedAt = stageStamp(target.startedAt, now);
  if (status === "Completed") {
    values.startedAt = stageStamp(target.startedAt, now);
    values.completedAt = now.toISOString();
  }
  steps.push({ key: target.key, values });
  return steps;
}

export function laterStagesProgressed(order: Pick<ApiOrder, "stages">, stage: OrderStage): boolean {
  return order.stages.some(
    (other) => other.sequence > stage.sequence && (other.status === "In Progress" || other.status === "Completed"),
  );
}

function csvCell(value: unknown): string {
  const text = String(value ?? "");
  // A leading formula character would be executed by spreadsheet software; keep the cell as text.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

const csvColumns: Array<[string, (order: ApiOrder) => unknown]> = [
  ["Order ID", (order) => order.code],
  ["Quotation", (order) => order.quotationCode],
  ["Tax invoice", (order) => order.taxInvoice?.code ?? ""],
  ["Lead", (order) => order.lead.code],
  ["Customer", (order) => order.customerName],
  ["Order date", (order) => order.orderDate],
  ["Invoice date", (order) => order.invoiceDate],
  ["Assigned to", (order) => order.assignedTo],
  ["Status", (order) => order.status],
  ["Progress %", (order) => order.progress],
  ["Current stage", (order) => order.currentStage?.name ?? ""],
  ["Delayed", (order) => (order.delayed ? "Yes" : "No")],
  ["Contact person", (order) => order.contactPerson],
  ["Contact mobile", (order) => order.contactMobile],
  ["Email", (order) => order.email],
  ["Product details", (order) => order.productDetails],
  ["Quantity", (order) => order.quantity],
  ["Invoice value", (order) => order.invoiceValue],
  ["Currency", (order) => order.currency],
  ["Delivery provider", (order) => order.courierName],
  ["Tracking reference", (order) => order.trackingNumber],
  ["Workflow version", (order) => order.workflowVersion],
  ["Expected completion", (order) => expectedCompletion(order)],
  ["Completed at", (order) => order.completedAt ?? ""],
  ["Last updated", (order) => order.updatedAt],
  ["Remarks", (order) => order.remarks],
];

export function ordersToCsv(orders: ApiOrder[]): string {
  const header = csvColumns.map(([label]) => csvCell(label)).join(",");
  const rows = orders.map((order) => csvColumns.map(([, read]) => csvCell(read(order))).join(","));
  return [header, ...rows].join("\r\n");
}

// ---------------------------------------------------------------------------------------------------------
// Stage form
// ---------------------------------------------------------------------------------------------------------

export type DetailField = { key: string; label: string; multiline?: boolean; max: number };

const shippingStage = /(dispatch|ship|courier|deliver|handover)/i;

/**
 * Details a stage records. Stages that dispatch or deliver goods record the delivery provider and tracking
 * reference (the order's own fields follow them); every other stage records who handled it and a reference.
 */
export function stageDetailFields(stage: Pick<OrderStage, "name">): DetailField[] {
  if (shippingStage.test(stage.name)) {
    return [
      { key: "courierName", label: "Delivery provider", max: 160 },
      { key: "trackingNumber", label: "Tracking / reference number", max: 120 },
      { key: "receivedBy", label: "Received by", max: 160 },
    ];
  }
  return [
    { key: "handledBy", label: "Handled by", max: 160 },
    { key: "reference", label: "Method / reference", max: 160 },
  ];
}

export type StageDraft = {
  status: Exclude<StageStatus, "Skipped">;
  startedAt: string;
  completedAt: string;
  expectedHours: string;
  assignedTo: string;
  notes: string;
  details: Record<string, string>;
  confirmReopen: boolean;
};

export function stageDraftFrom(stage: OrderStage, previous: OrderStage | undefined, now: Date = new Date()): StageDraft {
  const status = stage.status === "Skipped" ? "Pending" : stage.status;
  return {
    status,
    startedAt: toLocalInput(stage.startedAt ?? previous?.completedAt ?? now.toISOString()),
    completedAt: toLocalInput(stage.completedAt ?? now.toISOString()),
    expectedHours: stage.expectedHours === null ? "" : String(stage.expectedHours),
    assignedTo: stage.assignedTo,
    notes: stage.notes,
    details: { ...stage.details },
    confirmReopen: false,
  };
}

const hoursPattern = /^\d{1,4}(\.\d{1,2})?$/;

export function parseHours(value: string): number | null | undefined {
  const text = value.trim();
  if (!text) return null;
  if (!hoursPattern.test(text)) return undefined;
  const number = Number(text);
  return number > 0 && number <= 8760 ? number : undefined;
}

/** Checks a stage form the way the database will, so the person sees the problem before saving. */
export function validateStageDraft(
  draft: StageDraft,
  stage: OrderStage,
  order: Pick<ApiOrder, "stages">,
  now: Date = new Date(),
): string {
  if (parseHours(draft.expectedHours) === undefined) return "Expected hours must be above zero, up to 8,760, with at most two decimals, or blank for no SLA.";
  const limit = now.getTime() + 5 * 60_000;
  if (draft.status !== "Pending") {
    const started = fromLocalInput(draft.startedAt);
    if (!started) return "Enter a valid start date and time.";
    if (new Date(started).getTime() > limit) return "The start time cannot be in the future.";
    if (draft.status === "Completed") {
      const completed = fromLocalInput(draft.completedAt);
      if (!completed) return "Enter a valid completion date and time.";
      if (new Date(completed) < new Date(started)) return "Completion cannot be before the start.";
      if (new Date(completed).getTime() > limit) return "The completion time cannot be in the future.";
    }
    if (!isStageAvailable(order, stage)) return "Complete or skip the earlier stages first.";
  }
  if (draft.status !== "Completed" && laterStagesProgressed(order, stage) && !draft.confirmReopen) {
    return "Later stages have already progressed. Tick the confirmation to move this stage back.";
  }
  return "";
}

export function toStageUpdate(draft: StageDraft): StageUpdateValues {
  const values: StageUpdateValues = {
    status: draft.status,
    expectedHours: parseHours(draft.expectedHours) ?? null,
    assignedTo: draft.assignedTo.trim(),
    notes: draft.notes.trim(),
    details: Object.fromEntries(
      Object.entries(draft.details)
        .map(([key, value]) => [key, value.trim()] as const)
        .filter(([, value]) => value !== ""),
    ),
  };
  if (draft.status !== "Pending") values.startedAt = fromLocalInput(draft.startedAt);
  if (draft.status === "Completed") values.completedAt = fromLocalInput(draft.completedAt);
  if (draft.confirmReopen) values.confirmReopen = true;
  return values;
}

// ---------------------------------------------------------------------------------------------------------
// Create form
// ---------------------------------------------------------------------------------------------------------

export type CreateStageDraft = { id: string; name: string; required: boolean; included: boolean; expectedHours: string };

export type CreateDraft = {
  orderDate: string;
  assignedTo: string;
  courierName: string;
  trackingNumber: string;
  remarks: string;
  stages: CreateStageDraft[];
};

/** Starts the order form from what the server read from the invoice and the saved workflow. */
export function draftFromPrefill(prefill: OrderPrefill, defaultAssignee: string): CreateDraft {
  const buyerDate = prefill.details.orderDate;
  const orderDate = buyerDate && buyerDate <= prefill.today ? buyerDate : prefill.today;
  return {
    orderDate,
    assignedTo: defaultAssignee,
    courierName: prefill.details.courierName,
    trackingNumber: prefill.details.trackingNumber,
    remarks: "",
    stages: prefill.workflow.stages
      .filter((stage) => stage.enabled)
      .map((stage) => ({
        id: stage.id,
        name: stage.name,
        required: stage.required,
        included: true,
        expectedHours: stage.defaultExpectedHours === null ? "" : String(stage.defaultExpectedHours),
      })),
  };
}

export function validateCreateDraft(draft: CreateDraft, prefill: OrderPrefill): string {
  if (prefill.existingOrder) return `${prefill.existingOrder} already tracks this quotation.`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.orderDate)) return "Choose the order date.";
  if (draft.orderDate > prefill.today) return "The order date cannot be in the future.";
  for (const stage of draft.stages) {
    if (parseHours(stage.expectedHours) === undefined) {
      return `Expected hours for ${stage.name} must be above zero, up to 8,760, with at most two decimals, or blank.`;
    }
  }
  if (!draft.stages.some((stage) => stage.included)) return "Keep at least one stage.";
  return "";
}

export function toCreateValues(code: string, draft: CreateDraft): OrderCreateValues {
  return {
    quotationCode: code,
    orderDate: draft.orderDate,
    assignedTo: draft.assignedTo.trim(),
    courierName: draft.courierName.trim(),
    trackingNumber: draft.trackingNumber.trim(),
    remarks: draft.remarks.trim(),
    stages: draft.stages.map((stage) => ({
      id: stage.id,
      included: stage.required ? true : stage.included,
      expectedHours: parseHours(stage.expectedHours) ?? null,
    })),
  };
}
