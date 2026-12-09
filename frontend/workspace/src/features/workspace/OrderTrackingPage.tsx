"use client";

import { useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@crms/ui";
import type { DemoRecord, OrderTrackingDetails, OrderTrackingStage } from "./mock-data";
import { orderTrackingWorkflowTemplates, type DemoOrderTrackingStageDefinition, type OrderTrackingWorkflowTemplate } from "./demo-tenant-config";
import { expectedCompletion, isValidOrderTrackingWorkflow, stageForWorkflowDefinition } from "./order-tracking-logic";

const STAGE_DESCRIPTIONS: Record<string, string> = {
  "courier-booking": "Confirm the customer's order.",
  "device-handover": "Prepare the product or service for fulfillment.",
  "customer-onboarding": "Dispatch the product or execute the service.",
  "product-received": "Confirm delivery of the product or service.",
  training: "Confirm successful fulfillment with the customer.",
  feedback: "Complete the remaining activities and close the order.",
};

const PAGE_SIZE = 10;
const STATUS_OPTIONS = ["All statuses", "Pending", "In Progress", "Completed"] as const;
const STAGE_FILTER_OPTIONS = ["All", "Pending", "In Progress", "Completed", "Delayed", "Not Applicable"] as const;
const STAGE_DETAIL_LABELS: Record<string, string> = {
  courierName: "Delivery provider",
  trackingNumber: "Tracking / reference number",
  confirmationMethod: "Confirmation method",
  confirmedWith: "Confirmed with",
  processingMethod: "Processing method",
  processedBy: "Processed by",
  onboardingMethod: "Onboarding method",
  onboardingContact: "Onboarding completed with",
  receivedBy: "Received by",
  deviceSerialNumbers: "Items / identifiers",
  receiptCondition: "Delivery condition",
  acceptedBy: "Accepted by",
  acceptanceMethod: "Acceptance method",
  trainingMethod: "Training method",
  trainingParticipants: "Participants",
  feedbackRating: "Feedback rating",
  feedbackContact: "Feedback received from",
};

type StageFilter = (typeof STAGE_FILTER_OPTIONS)[number];
type TimingMetric = "Expected hours" | "Actual hours" | "Delay hours";
type Props = {
  onCreateTourChange: (open: boolean) => void;
  records: DemoRecord[];
  invoices: DemoRecord[];
  users: { id: string; name: string }[];
  currentUser: string;
  isAdmin: boolean;
  currency: string;
  workflowStages: DemoOrderTrackingStageDefinition[];
  workflowTemplate: OrderTrackingWorkflowTemplate;
  workflowVersion: number;
  onSaveWorkflow: (stages: DemoOrderTrackingStageDefinition[], template: OrderTrackingWorkflowTemplate) => void;
  onCreate: (record: DemoRecord) => boolean;
  onUpdate: (record: DemoRecord) => void;
  onOpenInvoice: (record: DemoRecord) => void;
};
type DateRange = { from: string; to: string };
type FilterToken = { label: string; clear: () => void };

function normalized(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function invoiceField(record: DemoRecord, ...labels: string[]) {
  const keys = labels.map(normalized);
  return (
    record.invoiceDetails
      ?.flatMap((section) => section.fields)
      .find((field) => keys.includes(normalized(field.label)))?.value ?? ""
  );
}

function isoDate(value: string) {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const dayFirst = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dayFirst) return dayFirst[3] + "-" + dayFirst[2]!.padStart(2, "0") + "-" + dayFirst[1]!.padStart(2, "0");
  return "";
}

function dateInputValue(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-") + "T" + String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
}

function dateTimeValue(value: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function displayDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? value + "T00:00:00" : value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(date);
}

function displayDateTime(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function localDate() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function money(value: number, currency: string) {
  if (!currency) return value.toLocaleString("en-IN");
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return currency + " " + value.toLocaleString("en-IN");
  }
}

function stageHours(stage: OrderTrackingStage, now = Date.now()) {
  if (!stage.startedAt) return { actual: null, delay: null };
  const started = new Date(stage.startedAt).getTime();
  const ended = stage.completedAt ? new Date(stage.completedAt).getTime() : now;
  if (!Number.isFinite(started) || !Number.isFinite(ended) || ended < started)
    return { actual: null, delay: null };
  const actual = (ended - started) / 3_600_000;
  return {
    actual,
    delay: stage.expectedHours === null ? null : Math.max(actual - stage.expectedHours, 0),
  };
}

function orderStatus(details: OrderTrackingDetails) {
  const included = details.stages.filter((stage) => stage.included !== false && (stage.required !== false || stage.status !== "Skipped"));
  if (included.length > 0 && included.every((stage) => stage.status === "Completed" || (!stage.required && stage.status === "Skipped")))
    return "Completed";
  return details.stages.some((stage) => stage.status !== "Pending")
    ? "In Progress"
    : "Pending";
}

function activeDelay(details: OrderTrackingDetails, now = Date.now()) {
  return details.stages.some((stage) => {
    if (stage.status !== "In Progress" || stage.expectedHours === null || !stage.startedAt)
      return false;
    const timing = stageHours(stage, now);
    return timing.actual !== null && timing.actual > stage.expectedHours;
  });
}

function progress(details: OrderTrackingDetails) {
  const included = details.stages.filter((stage) => stage.included !== false && (stage.required !== false || stage.status !== "Skipped"));
  if (!included.length) return 0;
  return Math.round(
    (included.filter((stage) => stage.status === "Completed" || (!stage.required && stage.status === "Skipped")).length /
      included.length) *
      100,
  );
}

function activity(action: string, updatedBy: string, stageId?: string, previousValue?: string, newValue?: string) {
  return {
    id: "ACT-" + crypto.randomUUID(),
    ...(stageId ? { stageId } : {}),
    action,
    ...(previousValue ? { previousValue } : {}),
    ...(newValue ? { newValue } : {}),
    updatedBy,
    timestamp: new Date().toISOString(),
  };
}

function stageSnapshot(stage: OrderTrackingStage) {
  return [
    "Status: " + stage.status,
    "Started: " + (stage.startedAt ? displayDateTime(stage.startedAt) : "not recorded"),
    "Completed: " + (stage.completedAt ? displayDateTime(stage.completedAt) : "not recorded"),
    "Expected: " + (stage.expectedHours === null ? "no SLA" : stage.expectedHours + " hours"),
    "Assigned: " + (stage.ownerId || "unassigned"),
    "Remarks: " + (stage.notes || "none"),
    ...Object.entries(stage.details).map(([key, value]) => key + ": " + value),
  ].join(" · ");
}

function invoiceProduct(record: DemoRecord) {
  const items = record.invoiceDetails
    ?.flatMap((section) => section.fields)
    .filter((field) => ["itemname", "itemdescription"].includes(normalized(field.label)))
    .map((field) => field.value.trim())
    .filter(Boolean);
  return items?.length
    ? Array.from(new Set(items)).join(", ")
    : invoiceField(record, "Subject");
}

type StageDefinition = { id: string; name: string; expectedHours: number | null; required: boolean };

function newOrderDetails(
  invoice: DemoRecord,
  assignedUserId: string,
  orderDate: string,
  stageDefaults: StageDefinition[],
  workflowVersion: string,
  workspaceCurrency: string,
): OrderTrackingDetails {
  const allFields = invoice.invoiceDetails?.flatMap((section) => section.fields) ?? [];
  const quantity = allFields
    .filter((field) => normalized(field.label) === "quantity")
    .map((field) => field.value.trim())
    .filter(Boolean)
    .join(", ");
  const totalText = invoiceField(invoice, "Grand total").replace(/[^\d.-]/g, "");
  const invoiceValue = Number(totalText);
  return {
    invoiceId: invoice.id,
    invoiceDate: isoDate(invoiceField(invoice, "Invoice date")) || invoice.issuedAt?.slice(0, 10) || "",
    orderDate,
    assignedUserId,
    contactPerson: invoiceField(invoice, "Contact person"),
    contactMobile: invoiceField(invoice, "Contact mobile"),
    email: invoiceField(invoice, "Customer email", "Email"),
    billingAddress: invoiceField(invoice, "Billing address"),
    shippingAddress: invoiceField(invoice, "Shipping address"),
    productDetails: invoiceProduct(invoice),
    quantity,
    invoiceValue: Number.isFinite(invoiceValue) && invoiceValue > 0 ? invoiceValue : invoice.amount,
    currency: invoiceField(invoice, "Currency") || workspaceCurrency,
    courierName: invoiceField(invoice, "Dispatched through"),
    trackingNumber: invoiceField(invoice, "Tracking number"),
    remarks: "",
    workflowVersion,
    stages: stageDefaults.map((stage, index) => ({
      id: stage.id,
      name: stage.name,
      sequence: index + 1,
      expectedHours: stage.expectedHours,
      required: stage.required,
      included: true,
      status: "Pending" as const,
      notes: "",
      details: {},
    })),
    activityHistory: [],
  };
}

function recordFor(details: OrderTrackingDetails, previous: DemoRecord, users: Props["users"]) {
  const assigned = users.find((user) => user.id === details.assignedUserId);
  const status = orderStatus(details);
  const previousWithoutOwnerId = { ...previous };
  delete previousWithoutOwnerId.ownerId;
  return {
    ...previousWithoutOwnerId,
    status,
    owner: assigned?.name ?? "Unassigned",
    ...(details.assignedUserId ? { ownerId: details.assignedUserId } : {}),
    orderTracking: details,
    updated: "Just now",
  };
}

function csvCell(value: unknown) {
  return '"' + String(value ?? "").replaceAll('"', '""') + '"';
}

function Modal({
  title,
  description,
  children,
  onClose,
  wide = false,
  compact = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  compact?: boolean;
}) {
  const titleId = useId();
  const descriptionId = useId();
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={"modal-card team-followups-modal order-tracking-dialog" + (wide ? " order-tracking-dialog-wide" : "") + (compact ? " order-tracking-confirm-dialog" : "")}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
      >
        <button className="modal-close" type="button" onClick={onClose} aria-label="Close dialog">
          ×
        </button>
        <h2 id={titleId}>{title}</h2>
        {description && <p id={descriptionId} className="modal-description">{description}</p>}
        {children}
      </section>
    </div>
  );
}

function StageDialog({
  order,
  stage,
  previousStage,
  followingStagesCompleted,
  isAdmin,
  users,
  onClose,
  onSave,
}: {
  order: DemoRecord;
  stage: OrderTrackingStage;
  previousStage?: OrderTrackingStage;
  followingStagesCompleted: boolean;
  isAdmin: boolean;
  users: Props["users"];
  onClose: () => void;
  onSave: (updates: {
    status: OrderTrackingStage["status"];
    startedAt: string;
    completedAt: string;
    expectedHours: number | null;
    ownerId: string;
    notes: string;
    details: Record<string, string>;
  }) => void;
}) {
  const [status, setStatus] = useState(stage.status);
  const [startedAt, setStartedAt] = useState(
    dateInputValue(stage.startedAt || previousStage?.completedAt || new Date().toISOString()),
  );
  const [completedAt, setCompletedAt] = useState(
    dateInputValue(stage.completedAt || new Date().toISOString()),
  );
  const [expectedHours, setExpectedHours] = useState(
    stage.expectedHours === null ? "" : String(stage.expectedHours),
  );
  const [ownerId, setOwnerId] = useState(stage.ownerId ?? "");
  const [notes, setNotes] = useState(stage.notes);
  const [courierName, setCourierName] = useState(stage.details.courierName ?? order.orderTracking?.courierName ?? "");
  const [trackingNumber, setTrackingNumber] = useState(stage.details.trackingNumber ?? order.orderTracking?.trackingNumber ?? "");
  const [stageDetails, setStageDetails] = useState<Record<string, string>>(stage.details);
  const [error, setError] = useState("");
  const completionLabel: Record<string, string> = {
    "courier-booking": "Confirmed at",
    "device-handover": "Processing completed at",
    "customer-onboarding": "Fulfillment completed at",
    "product-received": "Delivered at",
    training: "Accepted at",
    feedback: "Closed at",
  };
  const remarksLabel: Record<string, string> = {
    "courier-booking": "Confirmation notes",
    "device-handover": "Processing notes",
    "customer-onboarding": "Fulfillment notes",
    "product-received": "Delivery notes",
    training: "Acceptance notes",
    feedback: "Closure notes",
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (expectedHours.trim() && (!Number.isFinite(Number(expectedHours)) || Number(expectedHours) <= 0)) {
      setError("Expected hours must be greater than zero or left blank.");
      return;
    }
    const start = status === "Pending" ? "" : dateTimeValue(startedAt);
    const completion = status === "Completed" ? dateTimeValue(completedAt) : "";
    if (status !== "Pending" && !start) {
      setError("Add a valid stage start date and time.");
      return;
    }
    if (start && new Date(start).getTime() > Date.now()) {
      setError("Stage start time cannot be in the future.");
      return;
    }
    if (completion) {
      if (!start || new Date(completion) < new Date(start)) {
        setError("Completion time must be after the stage start time.");
        return;
      }
      if (new Date(completion).getTime() > Date.now()) {
        setError("Completion time cannot be in the future.");
        return;
      }
    }
    if (status !== "Pending" && status !== stage.status && previousStage && previousStage.status !== "Completed" && !(previousStage.status === "Skipped" && !previousStage.required)) {
      setError("Complete the previous stage before starting this one.");
      return;
    }
    if (stage.status === "Completed" && status !== "Completed" && !isAdmin) {
      setError("Only a workspace admin can reopen a completed stage.");
      return;
    }
    if (stage.status === "Completed" && status !== "Completed" && followingStagesCompleted) {
      if (!isAdmin || !window.confirm("Later stages are complete. Reopen this stage and keep their history for review?"))
        return;
    }
    const details = { ...stageDetails };
    if (stage.id === "customer-onboarding") {
      details.courierName = courierName.trim();
      details.trackingNumber = trackingNumber.trim();
    }
    onSave({
      status,
      startedAt: start,
      completedAt: completion,
      expectedHours: expectedHours.trim() ? Number(expectedHours) : null,
      ownerId,
      notes: notes.trim(),
      details,
    });
  };

  return (
    <Modal
      title={stage.name}
      description={STAGE_DESCRIPTIONS[stage.id] ?? ("Update " + stage.name.toLowerCase() + " details for order " + order.id + ".")}
      onClose={onClose}
    >
      <form className="order-tracking-form" onSubmit={save}>
        <div className="order-tracking-form-grid">
          <label className="field">
            <span>Status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value as OrderTrackingStage["status"])}>
              <option>Pending</option>
              <option>In Progress</option>
              <option>Completed</option>
            </select>
          </label>
          <label className="field">
            <span>Assigned employee</span>
            <select value={ownerId} onChange={(event) => setOwnerId(event.target.value)} disabled={!isAdmin}>
              <option value="">Unassigned</option>
              {users.map((user) => (
                <option value={user.id} key={user.id}>{user.name}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Expected hours</span>
            <input
              type="number"
              min="0.1"
              step="0.5"
              value={expectedHours}
              onChange={(event) => setExpectedHours(event.target.value)}
              disabled={!isAdmin}
              placeholder="No SLA"
            />
          </label>
          <label className="field">
              <span>{stage.id === "courier-booking" ? "Confirmation started at" : "Started at"}</span>
            <input type="datetime-local" value={startedAt} onChange={(event) => setStartedAt(event.target.value)} />
          </label>
          {status === "Completed" && (
            <label className="field">
              <span>{completionLabel[stage.id] ?? "Completed at"}</span>
              <input type="datetime-local" value={completedAt} onChange={(event) => setCompletedAt(event.target.value)} />
            </label>
          )}
          {stage.id === "courier-booking" && (
            <>
              <label className="field">
                <span>Confirmation method</span>
                <input value={stageDetails.confirmationMethod ?? ""} onChange={(event) => setStageDetails((current) => ({ ...current, confirmationMethod: event.target.value }))} maxLength={120} />
              </label>
              <label className="field">
                <span>Confirmed with</span>
                <input value={stageDetails.confirmedWith ?? ""} onChange={(event) => setStageDetails((current) => ({ ...current, confirmedWith: event.target.value }))} maxLength={120} />
              </label>
            </>
          )}
          {stage.id === "device-handover" && (
            <>
              <label className="field">
                <span>Processing method</span>
                <input value={stageDetails.processingMethod ?? ""} onChange={(event) => setStageDetails((current) => ({ ...current, processingMethod: event.target.value }))} maxLength={120} />
              </label>
              <label className="field">
                <span>Processed by</span>
                <input value={stageDetails.processedBy ?? ""} onChange={(event) => setStageDetails((current) => ({ ...current, processedBy: event.target.value }))} maxLength={120} />
              </label>
            </>
          )}
          {stage.id === "customer-onboarding" && (
            <>
              <label className="field">
                <span>Delivery provider</span>
                <input value={courierName} onChange={(event) => setCourierName(event.target.value)} maxLength={120} />
              </label>
              <label className="field">
                <span>Tracking / reference number</span>
                <input value={trackingNumber} onChange={(event) => setTrackingNumber(event.target.value)} maxLength={120} />
              </label>
            </>
          )}
          {stage.id === "product-received" && (
            <>
              <label className="field">
                <span>Received by</span>
                <input value={stageDetails.receivedBy ?? ""} onChange={(event) => setStageDetails((current) => ({ ...current, receivedBy: event.target.value }))} maxLength={120} />
              </label>
              <label className="field">
                <span>Items / identifiers</span>
                <input value={stageDetails.deviceSerialNumbers ?? ""} onChange={(event) => setStageDetails((current) => ({ ...current, deviceSerialNumbers: event.target.value }))} maxLength={500} />
              </label>
              <label className="field order-tracking-form-full">
                <span>Delivery condition</span>
                <textarea value={stageDetails.receiptCondition ?? ""} onChange={(event) => setStageDetails((current) => ({ ...current, receiptCondition: event.target.value }))} rows={2} maxLength={500} />
              </label>
            </>
          )}
          {stage.id === "training" && (
            <>
              <label className="field">
                <span>Acceptance method</span>
                <input value={stageDetails.acceptanceMethod ?? ""} onChange={(event) => setStageDetails((current) => ({ ...current, acceptanceMethod: event.target.value }))} maxLength={120} />
              </label>
              <label className="field">
                <span>Accepted by</span>
                <input value={stageDetails.acceptedBy ?? ""} onChange={(event) => setStageDetails((current) => ({ ...current, acceptedBy: event.target.value }))} maxLength={120} />
              </label>
            </>
          )}
          <label className="field order-tracking-form-full">
            <span>{remarksLabel[stage.id] ?? "Stage remarks"}</span>
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} maxLength={1200} />
          </label>
        </div>
        {error && <p role="alert" className="order-tracking-error">{error}</p>}
        <div className="modal-footer">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" className="primary-button">Save stage</Button>
        </div>
      </form>
    </Modal>
  );
}

export function OrderTrackingPage({
  onCreateTourChange,
  records,
  invoices,
  users,
  currentUser,
  isAdmin,
  currency,
  workflowStages,
  workflowTemplate,
  workflowVersion,
  onSaveWorkflow,
  onCreate,
  onUpdate,
  onOpenInvoice,
}: Props) {
  const [creating, setCreating] = useState(false);
  useEffect(() => { onCreateTourChange(creating); }, [creating, onCreateTourChange]);
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<DemoRecord | null>(null);
  const [createOrderDate, setCreateOrderDate] = useState(localDate);
  const [createAssignee, setCreateAssignee] = useState("");
  const [createCourier, setCreateCourier] = useState("");
  const [createTrackingNumber, setCreateTrackingNumber] = useState("");
  const [createRemarks, setCreateRemarks] = useState("");
  const [createExpectedHours, setCreateExpectedHours] = useState<Record<string, string>>({});
  const [createOptionalIncluded, setCreateOptionalIncluded] = useState<Record<string, boolean>>({});
  const [createError, setCreateError] = useState("");
  const [detailsRecord, setDetailsRecord] = useState<DemoRecord | null>(null);
  const [stageDialog, setStageDialog] = useState<{ record: DemoRecord; stageId: string } | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_OPTIONS)[number]>("All statuses");
  const [workflowVersionFilter, setWorkflowVersionFilter] = useState("");
  const [currentStageFilter, setCurrentStageFilter] = useState("");
  const [assignedFilter, setAssignedFilter] = useState("");
  const [delayFilter, setDelayFilter] = useState("All");
  const [orderDateRange, setOrderDateRange] = useState<DateRange>({ from: "", to: "" });
  const [invoiceDateRange, setInvoiceDateRange] = useState<DateRange>({ from: "", to: "" });
  const [completionDateRange, setCompletionDateRange] = useState<DateRange>({ from: "", to: "" });
  const [customerFilter, setCustomerFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [invoiceFilter, setInvoiceFilter] = useState("");
  const [courierFilter, setCourierFilter] = useState("");
  const [awbFilter, setAwbFilter] = useState("");
  const [minProgress, setMinProgress] = useState("");
  const [maxProgress, setMaxProgress] = useState("");
  const [timingStage, setTimingStage] = useState("");
  const [timingMetric, setTimingMetric] = useState<TimingMetric>("Expected hours");
  const [minHours, setMinHours] = useState("");
  const [maxHours, setMaxHours] = useState("");
  const [stageFilters, setStageFilters] = useState<Record<string, StageFilter>>({});
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAssignee, setBulkAssignee] = useState("");
  const [bulkStageId, setBulkStageId] = useState("");
  const [bulkHours, setBulkHours] = useState("");
  const [bulkCompletedAt, setBulkCompletedAt] = useState(() => dateInputValue(new Date().toISOString()));
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(Date.now());
  const [sortBy, setSortBy] = useState("orderDate");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [visibleColumns, setVisibleColumns] = useState<string[]>([]);
  const [workflowDraft, setWorkflowDraft] = useState(workflowStages);
  const [workflowTemplateDraft, setWorkflowTemplateDraft] = useState(workflowTemplate);
  const [workflowError, setWorkflowError] = useState("");
  const [workflowStageToDelete, setWorkflowStageToDelete] = useState<string | null>(null);
  const stageDefaults = useMemo(
    () => workflowStages
      .filter((stage) => stage.enabled)
      .sort((left, right) => left.sequence - right.sequence)
      .map((stage) => ({ id: stage.id, name: stage.name, expectedHours: stage.defaultExpectedHours, required: stage.required })),
    [workflowStages],
  );
  const visibleWorkflowStages = useMemo(
    () => (isAdmin ? workflowDraft : workflowStages)
      .filter((stage) => stage.enabled)
      .sort((left, right) => left.sequence - right.sequence)
      .map((stage) => ({ id: stage.id, name: stage.name, expectedHours: stage.defaultExpectedHours, required: stage.required })),
    [isAdmin, workflowDraft, workflowStages],
  );

  useEffect(() => {
    setWorkflowDraft(workflowStages);
    setWorkflowTemplateDraft(workflowTemplate);
  }, [workflowStages, workflowTemplate]);

  useEffect(() => {
    setCreateExpectedHours((current) => Object.fromEntries(
      stageDefaults.map((stage) => [stage.id, current[stage.id] ?? String(stage.expectedHours ?? "")]),
    ));
    setCreateOptionalIncluded((current) => Object.fromEntries(stageDefaults.filter((stage) => !stage.required).map((stage) => [stage.id, current[stage.id] ?? true])));
  }, [stageDefaults]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (stageDialog) setStageDialog(null);
      else if (detailsRecord) setDetailsRecord(null);
      else if (creating) setCreating(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [creating, detailsRecord, stageDialog]);

  const orders = useMemo(() => records.flatMap((record) => {
    if (record.kind === "Order tracking" && record.orderTracking) return [record];
    if (record.kind !== "Order") return [];
    const invoice = invoices.find(
      (item) => item.kind === "Tax invoice" && item.status.toLowerCase() === "issued" && record.detail.includes(item.id),
    );
    if (!invoice) return [];
    const details = newOrderDetails(invoice, "", "", stageDefaults, "legacy-default-v1", currency);
    details.remarks = "Prior demo status: " + record.status + ". Stage timestamps were not recorded; confirm each stage manually.";
    details.activityHistory = [activity("Legacy order status retained for review", "System", undefined, undefined, record.status)];
    return [{ ...record, kind: "Order tracking", status: "Pending", owner: "Unassigned", orderTracking: details }];
  }), [records, invoices, currency]);
  const orderStageDefinitions = useMemo(() => {
    return visibleWorkflowStages.map((stage, index) => ({ ...stage, sequence: index + 1 }));
  }, [visibleWorkflowStages]);
  const duplicateInvoiceIds = useMemo(
    () => new Set(orders.map((order) => order.orderTracking!.invoiceId)),
    [orders],
  );
  const workflowVersions = useMemo(() => Array.from(new Set(orders.map((order) => order.orderTracking!.workflowVersion))).sort(), [orders]);
  const eligibleInvoices = useMemo(
    () =>
      invoices.filter(
        (invoice) =>
          invoice.kind === "Tax invoice" &&
          invoice.status.toLowerCase() === "issued" &&
          !duplicateInvoiceIds.has(invoice.id),
      ),
    [duplicateInvoiceIds, invoices],
  );
  const invoiceMatches = useMemo(() => {
    const value = invoiceSearch.trim().toLowerCase();
    return eligibleInvoices
      .filter((invoice) => {
        const text = [
          invoice.id,
          invoice.name,
          invoice.detail,
          invoiceField(invoice, "Product name", "Item name", "Subject"),
          invoiceField(invoice, "Invoice date"),
        ].join(" ").toLowerCase();
        return !value || text.includes(value);
      })
      .slice(0, 6);
  }, [eligibleInvoices, invoiceSearch]);

  const matchFilters = (record: DemoRecord) => {
    const details = record.orderTracking!;
    const currentStatus = orderStatus(details);
    const percent = progress(details);
    const activeStage = details.stages.find((stage) => stage.status !== "Completed" && stage.status !== "Skipped");
    const haystack = [
      record.id,
      details.invoiceId,
      record.name,
      details.contactPerson,
      details.contactMobile,
      details.email,
      details.productDetails,
      details.courierName,
      details.trackingNumber,
    ].join(" ").toLowerCase();
    if (query.trim() && !haystack.includes(query.trim().toLowerCase())) return false;
    if (statusFilter !== "All statuses" && currentStatus !== statusFilter) return false;
    if (workflowVersionFilter && details.workflowVersion !== workflowVersionFilter) return false;
    if (currentStageFilter && activeStage?.id !== currentStageFilter) return false;
    if (assignedFilter && details.assignedUserId !== assignedFilter) return false;
    if (delayFilter === "Delayed" && !activeDelay(details, now)) return false;
    if (delayFilter === "Within SLA" && (!details.stages.some((stage) => stage.status === "In Progress") || activeDelay(details, now))) return false;
    if (delayFilter === "Not started" && currentStatus !== "Pending") return false;
    if (orderDateRange.from && details.orderDate < orderDateRange.from) return false;
    if (orderDateRange.to && details.orderDate > orderDateRange.to) return false;
    if (invoiceDateRange.from && details.invoiceDate < invoiceDateRange.from) return false;
    if (invoiceDateRange.to && details.invoiceDate > invoiceDateRange.to) return false;
    const completedDate = details.completedAt?.slice(0, 10) ?? "";
    if (completionDateRange.from && (!completedDate || completedDate < completionDateRange.from)) return false;
    if (completionDateRange.to && (!completedDate || completedDate > completionDateRange.to)) return false;
    if (customerFilter && !record.name.toLowerCase().includes(customerFilter.trim().toLowerCase())) return false;
    if (productFilter && !details.productDetails.toLowerCase().includes(productFilter.trim().toLowerCase())) return false;
    if (invoiceFilter && !details.invoiceId.toLowerCase().includes(invoiceFilter.trim().toLowerCase())) return false;
    if (courierFilter && !details.courierName.toLowerCase().includes(courierFilter.trim().toLowerCase())) return false;
    if (awbFilter && !details.trackingNumber.toLowerCase().includes(awbFilter.trim().toLowerCase())) return false;
    if (minProgress !== "" && percent < Number(minProgress)) return false;
    if (maxProgress !== "" && percent > Number(maxProgress)) return false;
    for (const [id, filter] of Object.entries(stageFilters)) {
      const stage = details.stages.find((item) => item.id === id);
      const applicable = stage?.included !== false && stage?.status !== "Skipped";
      if (filter === "Not Applicable" && applicable) return false;
      if (filter !== "All" && filter !== "Not Applicable" && (!stage || !applicable)) return false;
    }
    for (const stage of details.stages) {
      const filter = stageFilters[stage.id] ?? "All";
      if (filter === "Delayed") {
        const timing = stageHours(stage, now);
        if (stage.status !== "In Progress" || timing.delay === null || timing.delay <= 0) return false;
      } else if (filter !== "All" && filter !== "Not Applicable" && stage.status !== filter) return false;
    }
    if (timingStage) {
      const stage = details.stages.find((item) => item.id === timingStage);
      const timing = stage ? stageHours(stage, now) : { actual: null, delay: null };
      const value =
        timingMetric === "Expected hours" ? (stage?.expectedHours ?? null) :
          timingMetric === "Actual hours" ? timing.actual : timing.delay;
      if (value === null) return false;
      if (minHours !== "" && value < Number(minHours)) return false;
      if (maxHours !== "" && value > Number(maxHours)) return false;
    }
    return true;
  };

  const filteredOrders = (() => {
    const filtered = orders.filter((record) => matchFilters(record));
    const dateFor = (record: DemoRecord) => record.orderTracking!.orderDate;
    const sorted = [...filtered].sort((left, right) => {
      const leftDetails = left.orderTracking!;
      const rightDetails = right.orderTracking!;
      const comparison =
        sortBy === "progress" ? progress(leftDetails) - progress(rightDetails) :
          sortBy === "status" ? orderStatus(leftDetails).localeCompare(orderStatus(rightDetails)) :
            sortBy === "invoice" ? leftDetails.invoiceId.localeCompare(rightDetails.invoiceId) :
              sortBy === "customer" ? left.name.localeCompare(right.name) :
                sortBy === "id" ? left.id.localeCompare(right.id) :
                  dateFor(left).localeCompare(dateFor(right));
      return comparison * (sortDirection === "asc" ? 1 : -1);
    });
    return sorted;
  })();

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const pageOrders = filteredOrders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
  }, [
    query, statusFilter, workflowVersionFilter, currentStageFilter, assignedFilter, delayFilter,
    orderDateRange, invoiceDateRange, completionDateRange, customerFilter,
    productFilter, invoiceFilter, courierFilter, awbFilter, minProgress,
    maxProgress, timingStage, timingMetric, minHours, maxHours, stageFilters,
  ]);

  const usersById = (id: string) => users.find((user) => user.id === id)?.name ?? "Unassigned";
  const latestStage = (record: DemoRecord) =>
    [...record.orderTracking!.stages].sort((left, right) => left.sequence - right.sequence)
      .find((stage) => stage.status !== "Completed" && stage.status !== "Skipped");
  const create = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError("");
    if (!selectedInvoice || !eligibleInvoices.some((invoice) => invoice.id === selectedInvoice.id)) {
      setCreateError("Select an eligible issued tax invoice.");
      return;
    }
    if (orders.some((order) => order.orderTracking?.invoiceId === selectedInvoice.id)) {
      setCreateError("This invoice already has an order tracking record.");
      return;
    }
    if (!createOrderDate) {
      setCreateError("Choose an order date.");
      return;
    }
    if (createOrderDate > localDate()) {
      setCreateError("Order date cannot be in the future.");
      return;
    }
    if (!isValidOrderTrackingWorkflow(visibleWorkflowStages)) {
      setCreateError("Fix the workflow: it needs one active required stage and unique, non-empty stage names.");
      return;
    }
    const selectedStages = visibleWorkflowStages.filter((stage) => stage.required || createOptionalIncluded[stage.id] !== false);
    const stages = selectedStages.map((stage, index) => {
      const raw = createExpectedHours[stage.id] ?? "";
      const expectedHours = raw.trim() ? Number(raw) : null;
      if (expectedHours !== null && (!Number.isFinite(expectedHours) || expectedHours <= 0)) {
        setCreateError(stage.name + " expected hours must be greater than zero or left blank.");
        return null;
      }
      return {
        id: stage.id,
        name: stage.name,
        sequence: index + 1,
        expectedHours,
        required: stage.required,
        included: true,
        status: "Pending" as const,
        notes: "",
        details: {},
      };
    });
    if (stages.some((stage) => stage === null)) return;
    const id = "OT-" + crypto.randomUUID().slice(0, 8).toUpperCase();
    const details = newOrderDetails(
      selectedInvoice,
      createAssignee,
      createOrderDate,
      selectedStages,
      String(workflowVersion + (isAdmin && (JSON.stringify(workflowDraft) !== JSON.stringify(workflowStages) || workflowTemplateDraft !== workflowTemplate) ? 1 : 0)),
      currency,
    );
    details.stages = stages as OrderTrackingStage[];
    details.courierName = createCourier.trim();
    details.trackingNumber = createTrackingNumber.trim();
    details.remarks = createRemarks.trim();
    details.activityHistory = [activity("Order tracking created from tax invoice", currentUser)];
    const record: DemoRecord = {
      id,
      name: selectedInvoice.name,
      detail: "Order tracking linked to tax invoice " + selectedInvoice.id,
      status: "Pending",
      owner: usersById(createAssignee),
      ...(createAssignee ? { ownerId: createAssignee } : {}),
      amount: details.invoiceValue,
      updated: "Just now",
      kind: "Order tracking",
      createdAt: new Date().toISOString(),
      orderTracking: details,
    };
    if (!onCreate(record)) {
      setCreateError("The order could not be saved. Check whether its ID or invoice is already in use.");
      return;
    }
    setCreating(false);
    setSelectedInvoice(null);
    setInvoiceSearch("");
    setCreateAssignee("");
    setCreateOrderDate(localDate());
    setCreateCourier("");
    setCreateTrackingNumber("");
    setCreateRemarks("");
    setMessage("Order tracking created.");
  };

  const updateOrder = (record: DemoRecord, details: OrderTrackingDetails) => {
    const updated = recordFor(details, record, users);
    onUpdate(updated);
    setDetailsRecord((current) => current?.id === record.id ? updated : current);
  };

  const skipOptionalStage = (record: DemoRecord, stageId: string) => {
    const details = record.orderTracking;
    const stage = details?.stages.find((item) => item.id === stageId);
    if (!details || !stage || stage.required || stage.status !== "Pending" || !window.confirm(`Skip optional stage "${stage.name}"? This will be recorded in order history.`)) return;
    updateOrder(record, {
      ...details,
      stages: details.stages.map((item) => item.id === stageId ? { ...item, status: "Skipped" } : item),
      activityHistory: [activity("Optional stage skipped", currentUser, stageId, "Pending", "Skipped"), ...details.activityHistory],
    });
    setMessage(stage.name + " skipped.");
  };

  const saveStage = (updates: {
    status: OrderTrackingStage["status"];
    startedAt: string;
    completedAt: string;
    expectedHours: number | null;
    ownerId: string;
    notes: string;
    details: Record<string, string>;
  }) => {
    if (!stageDialog) return;
    const { record, stageId } = stageDialog;
    const details = record.orderTracking;
    if (!details) return;
    const stage = details.stages.find((item) => item.id === stageId);
    if (!stage) return;
    const previousStage = details.stages.find((item) => item.sequence === stage.sequence - 1);
    if (updates.status !== "Pending" && previousStage && previousStage.status !== "Completed" && !(previousStage.status === "Skipped" && !previousStage.required)) {
      setMessage("Complete the previous stage before continuing.");
      return;
    }
    const changedStage: OrderTrackingStage = {
      ...stage,
      status: updates.status,
      expectedHours: updates.expectedHours,
      notes: updates.notes,
      details: updates.details,
      ...(updates.ownerId ? { ownerId: updates.ownerId } : {}),
      ...(updates.startedAt ? { startedAt: updates.startedAt } : {}),
      ...(updates.completedAt ? { completedAt: updates.completedAt } : {}),
      ...(updates.startedAt && updates.expectedHours !== null
        ? { dueAt: new Date(new Date(updates.startedAt).getTime() + updates.expectedHours * 3_600_000).toISOString() }
        : {}),
    };
    if (!updates.ownerId) delete changedStage.ownerId;
    if (!updates.startedAt) delete changedStage.startedAt;
    if (!updates.completedAt) delete changedStage.completedAt;
    if (!updates.startedAt || updates.expectedHours === null) delete changedStage.dueAt;
    const previousSnapshot = stageSnapshot(stage);
    const nextSnapshot = stageSnapshot(changedStage);
    const changed = previousSnapshot !== nextSnapshot;
    const sameStatus = stage.status === changedStage.status;
    const detailsNext: OrderTrackingDetails = {
      ...details,
      courierName: stageId === "customer-onboarding" ? updates.details.courierName ?? details.courierName : details.courierName,
      trackingNumber: stageId === "customer-onboarding" ? updates.details.trackingNumber ?? details.trackingNumber : details.trackingNumber,
      ...(details.startedAt || (stageId === stageDefaults[0]?.id && updates.status !== "Pending" && updates.startedAt)
        ? { startedAt: details.startedAt || updates.startedAt }
        : {}),
      stages: details.stages.map((item) => item.id === stageId ? changedStage : item),
      activityHistory: [
        ...(changed
          ? [activity(
              sameStatus ? "Stage details updated" : "Stage status changed",
              currentUser,
              stageId,
              previousSnapshot,
              nextSnapshot,
            )]
          : []),
        ...details.activityHistory,
      ],
    };
    delete detailsNext.completedAt;
    const done = orderStatus(detailsNext) === "Completed";
    if (done) detailsNext.completedAt = changedStage.completedAt || new Date().toISOString();
    updateOrder(record, detailsNext);
    setStageDialog(null);
    setMessage(stage.status === changedStage.status ? stage.name + " updated." : stage.name + " marked " + changedStage.status.toLowerCase() + ".");
  };

  const setOrderAssignment = (record: DemoRecord, assignedUserId: string) => {
    const details = record.orderTracking!;
    updateOrder(record, {
      ...details,
      assignedUserId,
      activityHistory: [
        activity("Order assignment changed", currentUser, undefined, usersById(details.assignedUserId), usersById(assignedUserId)),
        ...details.activityHistory,
      ],
    });
  };

  const currentFilters: FilterToken[] = [];
  if (query) currentFilters.push({ label: "Search: " + query, clear: () => setQuery("") });
  if (statusFilter !== "All statuses") currentFilters.push({ label: "Status: " + statusFilter, clear: () => setStatusFilter("All statuses") });
  if (workflowVersionFilter) currentFilters.push({ label: "Workflow version: " + workflowVersionFilter, clear: () => setWorkflowVersionFilter("") });
  if (currentStageFilter) currentFilters.push({ label: "Current stage: " + (orderStageDefinitions.find((stage) => stage.id === currentStageFilter)?.name ?? currentStageFilter), clear: () => setCurrentStageFilter("") });
  if (assignedFilter) currentFilters.push({ label: "Assigned: " + usersById(assignedFilter), clear: () => setAssignedFilter("") });
  if (delayFilter !== "All") currentFilters.push({ label: "Delay: " + delayFilter, clear: () => setDelayFilter("All") });
  if (customerFilter) currentFilters.push({ label: "Customer: " + customerFilter, clear: () => setCustomerFilter("") });
  if (productFilter) currentFilters.push({ label: "Product: " + productFilter, clear: () => setProductFilter("") });
  if (invoiceFilter) currentFilters.push({ label: "Invoice: " + invoiceFilter, clear: () => setInvoiceFilter("") });
  if (courierFilter) currentFilters.push({ label: "Delivery provider: " + courierFilter, clear: () => setCourierFilter("") });
  if (awbFilter) currentFilters.push({ label: "Tracking reference: " + awbFilter, clear: () => setAwbFilter("") });
  if (minProgress) currentFilters.push({ label: "Progress from " + minProgress + "%", clear: () => setMinProgress("") });
  if (maxProgress) currentFilters.push({ label: "Progress to " + maxProgress + "%", clear: () => setMaxProgress("") });
  if (orderDateRange.from) currentFilters.push({ label: "Order from " + orderDateRange.from, clear: () => setOrderDateRange((range) => ({ ...range, from: "" })) });
  if (orderDateRange.to) currentFilters.push({ label: "Order to " + orderDateRange.to, clear: () => setOrderDateRange((range) => ({ ...range, to: "" })) });
  if (invoiceDateRange.from) currentFilters.push({ label: "Invoice from " + invoiceDateRange.from, clear: () => setInvoiceDateRange((range) => ({ ...range, from: "" })) });
  if (invoiceDateRange.to) currentFilters.push({ label: "Invoice to " + invoiceDateRange.to, clear: () => setInvoiceDateRange((range) => ({ ...range, to: "" })) });
  if (completionDateRange.from) currentFilters.push({ label: "Completed from " + completionDateRange.from, clear: () => setCompletionDateRange((range) => ({ ...range, from: "" })) });
  if (completionDateRange.to) currentFilters.push({ label: "Completed to " + completionDateRange.to, clear: () => setCompletionDateRange((range) => ({ ...range, to: "" })) });
  Object.entries(stageFilters).forEach(([id, value]) => {
    if (value !== "All") currentFilters.push({
      label: (orderStageDefinitions.find((stage) => stage.id === id)?.name ?? id) + ": " + value,
      clear: () => setStageFilters((filters) => ({ ...filters, [id]: "All" })),
    });
  });
  if (timingStage && (minHours || maxHours)) {
    currentFilters.push({
      label: (orderStageDefinitions.find((stage) => stage.id === timingStage)?.name ?? timingStage) + " " + timingMetric.toLowerCase(),
      clear: () => { setMinHours(""); setMaxHours(""); setTimingStage(""); },
    });
  }

  const clearFilters = () => {
    setQuery("");
    setStatusFilter("All statuses");
    setWorkflowVersionFilter("");
    setCurrentStageFilter("");
    setAssignedFilter("");
    setDelayFilter("All");
    setOrderDateRange({ from: "", to: "" });
    setInvoiceDateRange({ from: "", to: "" });
    setCompletionDateRange({ from: "", to: "" });
    setCustomerFilter("");
    setProductFilter("");
    setInvoiceFilter("");
    setCourierFilter("");
    setAwbFilter("");
    setMinProgress("");
    setMaxProgress("");
    setTimingStage("");
    setMinHours("");
    setMaxHours("");
    setStageFilters({});
    setPage(1);
  };

  const changeStageFilter = (stageId: string, value: StageFilter) => {
    setStageFilters((filters) => ({ ...filters, [stageId]: value }));
    setPage(1);
  };

  const exportOrders = (rows: DemoRecord[], fileName: string) => {
    const headers = [
      "Order ID", "Tax invoice", "Invoice date", "Order date", "Customer", "Contact person",
      "Contact mobile", "Email", "Product", "Quantity", "Invoice value", "Currency",
      "Assigned to", "Delivery provider", "Tracking reference", "Progress", "Order status", "Delay status",
      ...orderStageDefinitions.flatMap((stage) => [
        stage.name + " status",
        stage.name + " expected hours",
        stage.name + " started at",
        stage.name + " due at",
        stage.name + " completed at",
        stage.name + " actual hours",
        stage.name + " delay hours",
      ]),
      "Remarks",
    ];
    const lines = rows.map((record) => {
      const details = record.orderTracking!;
      return [
        record.id, details.invoiceId, details.invoiceDate, details.orderDate, record.name,
        details.contactPerson, details.contactMobile, details.email, details.productDetails,
        details.quantity, details.invoiceValue, details.currency, usersById(details.assignedUserId),
        details.courierName, details.trackingNumber, progress(details) + "%",
        orderStatus(details), activeDelay(details, now) ? "Delayed" : "Within SLA",
        ...orderStageDefinitions.flatMap((definition) => {
          const stage = details.stages.find((item) => item.id === definition.id);
          const timing = stage ? stageHours(stage, now) : { actual: null, delay: null };
          return [
            stage?.status ?? "Not configured",
            stage?.expectedHours ?? "",
            stage?.startedAt ?? "",
            stage?.dueAt ?? "",
            stage?.completedAt ?? "",
            timing.actual === null ? "" : timing.actual.toFixed(2),
            timing.delay === null ? "" : timing.delay.toFixed(2),
          ];
        }),
        details.remarks,
      ];
    });
    const csv = [headers, ...lines].map((line) => line.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage(rows.length + " order records exported.");
  };

  const selectedOrders = filteredOrders.filter((order) => selectedIds.includes(order.id));
  const updateSelected = (change: (record: DemoRecord) => void) => {
    selectedOrders.forEach(change);
    setSelectedIds([]);
  };

  const bulkAssign = () => {
    if (!selectedOrders.length) return;
    updateSelected((record) => setOrderAssignment(record, bulkAssignee));
    setMessage(selectedOrders.length + " order(s) assigned.");
  };

  const bulkExpectedHours = () => {
    if (!bulkStageId || !selectedOrders.length) return;
    const hours = bulkHours.trim() ? Number(bulkHours) : null;
    if (hours !== null && (!Number.isFinite(hours) || hours <= 0)) {
      setMessage("Expected hours must be greater than zero or left blank.");
      return;
    }
    updateSelected((record) => {
      const details = record.orderTracking!;
      const stage = details.stages.find((item) => item.id === bulkStageId);
      if (!stage) return;
      const dueAt = stage.startedAt && hours !== null
        ? new Date(new Date(stage.startedAt).getTime() + hours * 3_600_000).toISOString()
        : "";
      const updatedStage: OrderTrackingStage = {
        ...stage,
        expectedHours: hours,
        ...(dueAt ? { dueAt } : {}),
      };
      if (!dueAt) delete updatedStage.dueAt;
      updateOrder(record, {
        ...details,
        stages: details.stages.map((item) => item.id === bulkStageId ? updatedStage : item),
        activityHistory: [activity("Expected hours updated", currentUser, bulkStageId, String(stage.expectedHours ?? "No SLA"), String(hours ?? "No SLA")), ...details.activityHistory],
      });
    });
    setMessage("Expected hours updated for eligible selected orders.");
  };

  const bulkCompleteStage = () => {
    if (!bulkStageId || !selectedOrders.length) return;
    if (!isAdmin) {
      setMessage("Bulk stage completion is available to workspace admins only.");
      return;
    }
    const completedAt = dateTimeValue(bulkCompletedAt);
    if (!completedAt || new Date(completedAt).getTime() > Date.now()) {
      setMessage("Choose a valid completion time that is not in the future.");
      return;
    }
    const eligible = selectedOrders.filter((record) => {
      const details = record.orderTracking!;
      const stage = details.stages.find((item) => item.id === bulkStageId);
      if (!stage || stage.status === "Completed") return false;
      const previous = details.stages.find((item) => item.sequence === stage.sequence - 1);
      const startedAt = stage.startedAt || previous?.completedAt || completedAt;
      return (!previous || previous.status === "Completed") && new Date(completedAt) >= new Date(startedAt);
    });
    const skipped = selectedOrders.length - eligible.length;
    if (!eligible.length) {
      setMessage("No selected orders can complete this stage yet.");
      return;
    }
    const confirmText =
      "Mark " + eligible.length + " eligible order(s) as completed at " + displayDateTime(completedAt) + "?" +
      (skipped ? " " + skipped + " order(s) will be skipped because the stage is complete, a prerequisite is pending, or the selected time predates the stage start." : "");
    if (!window.confirm(confirmText)) return;
    eligible.forEach((record) => {
      const details = record.orderTracking!;
      const stage = details.stages.find((item) => item.id === bulkStageId)!;
      const previous = details.stages.find((item) => item.sequence === stage.sequence - 1);
      const startedAt = stage.startedAt || previous?.completedAt || completedAt;
      const updatedStage = { ...stage, status: "Completed" as const, startedAt, completedAt };
      const next: OrderTrackingDetails = {
        ...details,
        ...(details.startedAt || stage.sequence === 1 ? { startedAt: details.startedAt || startedAt } : {}),
        stages: details.stages.map((item) => item.id === stage.id ? updatedStage : item),
        activityHistory: [activity("Stage bulk marked completed", currentUser, stage.id, stageSnapshot(stage), stageSnapshot(updatedStage)), ...details.activityHistory],
      };
      if (orderStatus(next) === "Completed") next.completedAt = completedAt;
      updateOrder(record, next);
    });
    setSelectedIds([]);
    setMessage(eligible.length + " stage update(s) applied; " + skipped + " skipped.");
  };

  const toggleSort = (column: string) => {
    if (sortBy === column) setSortDirection((direction) => direction === "asc" ? "desc" : "asc");
    else {
      setSortBy(column);
      setSortDirection("asc");
    }
  };

  const stageSummary = orderStageDefinitions.map((definition) => {
    const applicable = filteredOrders.flatMap((record) => {
      const stage = stageForWorkflowDefinition(record.orderTracking!.stages, definition);
      return stage && stage.included !== false && (stage.required !== false || stage.status !== "Skipped") ? [{ record, stage }] : [];
    });
    const completed = applicable.filter(({ stage }) => stage.status === "Completed").length;
    const inProgress = applicable.filter(({ stage }) => stage.status === "In Progress").length;
    const delayed = applicable.filter(({ stage }) => {
      const timing = stageHours(stage, now);
      return stage.status === "In Progress" && timing.delay !== null && timing.delay > 0;
    }).length;
    return {
      ...definition,
      total: applicable.length,
      completed,
      inProgress,
      pending: applicable.filter(({ stage }) => stage.status === "Pending").length,
      delayed,
      percent: applicable.length ? Math.round(completed / applicable.length * 100) : null,
    };
  });
  const updateWorkflowStage = (id: string, updates: Partial<DemoOrderTrackingStageDefinition>) => {
    setWorkflowDraft((current) => current.map((stage) => stage.id === id ? { ...stage, ...updates } : stage));
    setWorkflowTemplateDraft("custom");
  };
  const addWorkflowStage = () => {
    if (workflowDraft.length >= 20) return;
    setWorkflowTemplateDraft("custom");
    setWorkflowDraft((current) => [...current, {
      id: "optional-" + window.crypto.randomUUID(),
      name: "New stage",
      sequence: current.length + 1,
      defaultExpectedHours: null,
      enabled: true,
      required: false,
    }]);
  };
  const deleteWorkflowStage = () => {
    if (!workflowStageToDelete || workflowDraft.length <= 1) return;
    setWorkflowTemplateDraft("custom");
    setWorkflowDraft((current) => current.filter((stage) => stage.id !== workflowStageToDelete).map((stage, index) => ({ ...stage, sequence: index + 1 })));
    setWorkflowStageToDelete(null);
  };
  const moveWorkflowStage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= workflowDraft.length) return;
    const reordered = [...workflowDraft];
    [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
    setWorkflowDraft(reordered.map((stage, sequence) => ({ ...stage, sequence: sequence + 1 })));
    setWorkflowTemplateDraft("custom");
  };
  const chooseWorkflowTemplate = (template: OrderTrackingWorkflowTemplate) => {
    setWorkflowTemplateDraft(template);
    const names = orderTrackingWorkflowTemplates[template].stages;
    if (!names.length) return;
    setWorkflowDraft(names.map((name, index) => ({
      id: workflowDraft[index]?.id ?? `${template}-${index + 1}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
      name,
      sequence: index + 1,
      defaultExpectedHours: null,
      enabled: true,
      required: true,
    })));
  };
  const saveWorkflow = () => {
    const names = workflowDraft.map((stage) => stage.name.trim().toLowerCase());
    if (
      !workflowDraft.some((stage) => stage.enabled && stage.required) ||
      workflowDraft.some((stage) => !stage.name.trim()) ||
      new Set(names).size !== names.length ||
      workflowDraft.some((stage) => stage.defaultExpectedHours !== null && (!Number.isFinite(stage.defaultExpectedHours) || stage.defaultExpectedHours <= 0))
    ) {
      setWorkflowError("Enter unique stage names, keep at least one active required stage, and use positive SLA hours or no SLA.");
      return;
    }
    onSaveWorkflow(workflowDraft.map((stage, sequence) => ({ ...stage, sequence: sequence + 1 })), workflowTemplateDraft);
    setWorkflowError("");
    setMessage("Workflow saved. Stage names are updated in Order Tracking.");
  };
  const counts = {
    total: filteredOrders.length,
    pending: filteredOrders.filter((record) => orderStatus(record.orderTracking!) === "Pending").length,
    inProgress: filteredOrders.filter((record) => orderStatus(record.orderTracking!) === "In Progress").length,
    completed: filteredOrders.filter((record) => orderStatus(record.orderTracking!) === "Completed").length,
    delayed: filteredOrders.filter((record) => activeDelay(record.orderTracking!, now)).length,
  };
  const optionalColumns = [
    { id: "orderDate", label: "Order date" },
    { id: "contactPerson", label: "Contact person" },
    { id: "contactMobile", label: "Contact mobile" },
    { id: "email", label: "Email" },
    { id: "product", label: "Product details" },
    { id: "quantity", label: "Quantity" },
    { id: "invoiceValue", label: "Invoice value" },
    { id: "currency", label: "Currency" },
    { id: "courier", label: "Delivery provider" },
    { id: "awb", label: "Tracking / reference number" },
    { id: "currentStage", label: "Current stage" },
    { id: "expectedCompletion", label: "Expected completion" },
    { id: "actualCompletion", label: "Actual completion" },
    { id: "lastUpdated", label: "Last updated" },
    { id: "remarks", label: "Remarks" },
  ];

  return (
    <div className="order-tracking-page">
      <div className="quote-page-heading order-tracking-heading">
        <div>
          <p className="eyebrow">FULFILLMENT</p>
          <h1>Order tracking</h1>
          <p>Track invoice-linked fulfillment, stage ownership, and SLA progress.</p>
        </div>
        <div className="order-tracking-heading-actions">
          <Button
            className="primary-button order-tracking-create-button"
            onClick={() => {
              setCreateExpectedHours(Object.fromEntries(visibleWorkflowStages.map((stage) => [stage.id, String(stage.expectedHours ?? "")])));
              setCreateOptionalIncluded(Object.fromEntries(visibleWorkflowStages.filter((stage) => !stage.required).map((stage) => [stage.id, true])));
              setCreating(true);
              setCreateError("");
              setSelectedInvoice(null);
              setInvoiceSearch("");
              setCreateAssignee(users.find((user) => user.name === currentUser)?.id ?? "");
            }}
          >
            + Create order
          </Button>
        </div>
      </div>
      <p className="order-tracking-demo-note">Demo workspace only. Order changes are held in the current browser session.</p>

      <div className="order-tracking-kpis" aria-label="Order tracking summaries">
        {[
          { id: "all", label: "Total orders", value: counts.total, filter: () => { setStatusFilter("All statuses"); setDelayFilter("All"); } },
          { id: "pending", label: "Pending", value: counts.pending, filter: () => { setStatusFilter("Pending"); setDelayFilter("All"); } },
          { id: "progress", label: "In progress", value: counts.inProgress, filter: () => { setStatusFilter("In Progress"); setDelayFilter("All"); } },
          { id: "completed", label: "Completed", value: counts.completed, filter: () => { setStatusFilter("Completed"); setDelayFilter("All"); } },
          { id: "delayed", label: "Delayed", value: counts.delayed, filter: () => { setStatusFilter("All statuses"); setDelayFilter("Delayed"); } },
        ].map((item) => (
          <button
            type="button"
            className="order-tracking-kpi"
            key={item.id}
            onClick={() => { item.filter(); setPage(1); }}
            aria-label={item.label + " filter, " + item.value + " orders"}
          >
            <span>{item.label}</span>
            <strong>{item.value}</strong>
          </button>
        ))}
      </div>

      {isAdmin && (
        <section className="panel order-tracking-summary order-tracking-workflow-editor" aria-labelledby="order-workflow-editor-heading">
          <header className="order-tracking-section-heading">
            <div>
              <h2 id="order-workflow-editor-heading">Order tracking configuration</h2>
              <p>Choose a template, then add, rename, reorder, or delete stages for your business.</p>
            </div>
            <div className="order-workflow-footer">
              <Button className="order-workflow-action-button" onClick={() => { setWorkflowDraft(workflowStages); setWorkflowTemplateDraft(workflowTemplate); setWorkflowError(""); }}>Cancel</Button>
              <Button className="order-workflow-action-button is-primary" onClick={saveWorkflow}>Save workflow</Button>
            </div>
          </header>
          <div className="order-tracking-workflow-controls">
            <label className="field order-workflow-template">
              <span>Workflow template</span>
              <select value={workflowTemplateDraft} onChange={(event) => chooseWorkflowTemplate(event.target.value as OrderTrackingWorkflowTemplate)}>
                {Object.entries(orderTrackingWorkflowTemplates).map(([key, template]) => <option value={key} key={key}>{template.name}</option>)}
              </select>
            </label>
            <Button className="order-workflow-action-button is-primary" onClick={addWorkflowStage} disabled={workflowDraft.length >= 20}>+ Add stage</Button>
          </div>
          <div className="order-workflow-stage-list">
            {workflowDraft.map((stage, index) => (
              <div className="order-workflow-stage-row" key={stage.id}>
                <span className="order-workflow-sequence">{String(index + 1).padStart(2, "0")}</span>
                <label className="field">
                  <span>Stage name</span>
                  <input value={stage.name} maxLength={80} onChange={(event) => updateWorkflowStage(stage.id, { name: event.target.value })} />
                </label>
                <label className="field">
                  <span>Expected hours</span>
                  <input type="number" min="0.1" max="8760" step="0.5" placeholder="No SLA" value={stage.defaultExpectedHours ?? ""} onChange={(event) => updateWorkflowStage(stage.id, { defaultExpectedHours: event.target.value.trim() ? Number(event.target.value) : null })} />
                </label>
                <label className="order-workflow-enabled">
                  <input type="checkbox" checked={stage.required} onChange={(event) => updateWorkflowStage(stage.id, { required: event.target.checked, enabled: stage.enabled || event.target.checked })} />
                  <span>Required</span>
                </label>
                <label className="order-workflow-enabled">
                  <input type="checkbox" checked={stage.enabled} disabled={stage.required} onChange={(event) => updateWorkflowStage(stage.id, { enabled: event.target.checked })} />
                  <span>Active</span>
                </label>
                <div className="order-workflow-order-actions">
                  <Button className="order-workflow-action-button is-icon" aria-label={`Move ${stage.name} up`} disabled={index === 0} onClick={() => moveWorkflowStage(index, -1)}>↑</Button>
                  <Button className="order-workflow-action-button is-icon" aria-label={`Move ${stage.name} down`} disabled={index === workflowDraft.length - 1} onClick={() => moveWorkflowStage(index, 1)}>↓</Button>
                  <Button className="order-workflow-action-button is-danger" aria-label={`Delete ${stage.name}`} disabled={workflowDraft.length <= 1} onClick={() => setWorkflowStageToDelete(stage.id)}>Delete</Button>
                </div>
              </div>
            ))}
          </div>
          {workflowError && <p className="form-error" role="alert">{workflowError}</p>}
        </section>
      )}

      <section className="panel order-tracking-summary" aria-labelledby="order-stage-summary-heading">
        <header className="order-tracking-section-heading">
          <div>
            <h2 id="order-stage-summary-heading">Stage summary</h2>
            <p>Counts follow the current order filters.</p>
          </div>
        </header>
        <div className="order-tracking-summary-scroll">
          <table className="invoice-table order-tracking-summary-table">
            <thead>
              <tr>
                <th scope="col">Stage</th>
                <th scope="col">Completed</th>
                <th scope="col">Applicable</th>
                <th scope="col">In progress</th>
                <th scope="col">Pending</th>
                <th scope="col">Delayed</th>
                <th scope="col">Completion</th>
              </tr>
            </thead>
            <tbody>
              {stageSummary.map((stage) => (
                <tr key={stage.id}>
                  <th scope="row">
                    <button
                      type="button"
                      className="order-tracking-stage-filter-button"
                      aria-pressed={currentStageFilter === stage.id}
                      onClick={() => { setCurrentStageFilter(currentStageFilter === stage.id ? "" : stage.id); setPage(1); }}
                    >
                      {stage.name}
                    </button>
                  </th>
                  <td>{stage.completed}</td>
                  <td>{stage.total}</td>
                  <td>{stage.inProgress}</td>
                  <td>{stage.pending}</td>
                  <td>{stage.delayed}</td>
                  <td>{stage.percent === null ? "—" : stage.percent + "%"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel invoice-records-panel order-tracking-list" aria-labelledby="order-tracking-list-heading">
        <div className="invoice-list-header">
          <h2 id="order-tracking-list-heading">All orders <span>({filteredOrders.length})</span></h2>
          <div className="invoice-list-actions">
            <details className="order-tracking-columns">
              <summary>Columns</summary>
              <fieldset>
                <legend>Optional columns</legend>
                {optionalColumns.map((column) => (
                  <label key={column.id}>
                    <input
                      type="checkbox"
                      checked={visibleColumns.includes(column.id)}
                      onChange={(event) => setVisibleColumns((current) =>
                        event.target.checked
                          ? [...current, column.id]
                          : current.filter((item) => item !== column.id),
                      )}
                    />
                    {column.label}
                  </label>
                ))}
              </fieldset>
            </details>
            <Button onClick={() => exportOrders(filteredOrders, "crms-order-tracking-filtered.csv")}>
              Export filtered CSV
            </Button>
            <Button
              disabled={!selectedOrders.length}
              onClick={() => exportOrders(selectedOrders, "crms-order-tracking-selected.csv")}
            >
              Export selected
            </Button>
            <Button onClick={clearFilters}>Clear filters</Button>
          </div>
        </div>

        <div className="invoice-list-filters order-tracking-filters">
          <label className="field">
            <span>Search orders</span>
            <input
              value={query}
              onChange={(event) => { setQuery(event.target.value); setPage(1); }}
              placeholder="Order, invoice, customer, product, contact, provider, tracking reference"
              aria-label="Search order tracking records"
            />
          </label>
          <label className="field">
            <span>Order status</span>
            <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value as (typeof STATUS_OPTIONS)[number]); setPage(1); }}>
              {STATUS_OPTIONS.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Workflow version</span>
            <select value={workflowVersionFilter} onChange={(event) => setWorkflowVersionFilter(event.target.value)}>
              <option value="">All versions</option>
              {workflowVersions.map((version) => <option key={version} value={version}>Version {version}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Current stage</span>
            <select value={currentStageFilter} onChange={(event) => { setCurrentStageFilter(event.target.value); setPage(1); }}>
              <option value="">All stages</option>
              {orderStageDefinitions.map((stage) => <option value={stage.id} key={stage.id}>{stage.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Assigned to</span>
            <select value={assignedFilter} onChange={(event) => { setAssignedFilter(event.target.value); setPage(1); }}>
              <option value="">Everyone</option>
              {users.map((user) => <option value={user.id} key={user.id}>{user.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>SLA status</span>
            <select value={delayFilter} onChange={(event) => { setDelayFilter(event.target.value); setPage(1); }}>
              <option>All</option>
              <option>Delayed</option>
              <option>Within SLA</option>
              <option>Not started</option>
            </select>
          </label>
        </div>

        <details className="order-tracking-advanced">
          <summary>More filters and individual stage status</summary>
          <div className="order-tracking-advanced-grid">
            <label className="field">
              <span>Customer</span>
              <input value={customerFilter} onChange={(event) => setCustomerFilter(event.target.value)} />
            </label>
            <label className="field">
              <span>Tax invoice</span>
              <input value={invoiceFilter} onChange={(event) => setInvoiceFilter(event.target.value)} />
            </label>
            <label className="field">
              <span>Product</span>
              <input value={productFilter} onChange={(event) => setProductFilter(event.target.value)} />
            </label>
            <label className="field">
              <span>Delivery provider</span>
              <input value={courierFilter} onChange={(event) => setCourierFilter(event.target.value)} />
            </label>
            <label className="field">
              <span>Tracking reference</span>
              <input value={awbFilter} onChange={(event) => setAwbFilter(event.target.value)} />
            </label>
            {[
              { label: "Order date", value: orderDateRange, set: setOrderDateRange },
              { label: "Invoice date", value: invoiceDateRange, set: setInvoiceDateRange },
              { label: "Completion date", value: completionDateRange, set: setCompletionDateRange },
            ].map((range) => (
              <fieldset className="order-tracking-date-range" key={range.label}>
                <legend>{range.label}</legend>
                <label className="field">
                  <span>From</span>
                  <input type="date" value={range.value.from} onChange={(event) => range.set((current) => ({ ...current, from: event.target.value }))} />
                </label>
                <label className="field">
                  <span>To</span>
                  <input type="date" value={range.value.to} onChange={(event) => range.set((current) => ({ ...current, to: event.target.value }))} />
                </label>
              </fieldset>
            ))}
            <label className="field">
              <span>Progress from (%)</span>
              <input type="number" min="0" max="100" value={minProgress} onChange={(event) => setMinProgress(event.target.value)} />
            </label>
            <label className="field">
              <span>Progress to (%)</span>
              <input type="number" min="0" max="100" value={maxProgress} onChange={(event) => setMaxProgress(event.target.value)} />
            </label>
            <label className="field">
              <span>Timing stage</span>
              <select value={timingStage} onChange={(event) => setTimingStage(event.target.value)}>
                <option value="">No timing filter</option>
                {orderStageDefinitions.map((stage) => <option value={stage.id} key={stage.id}>{stage.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Timing measure</span>
              <select value={timingMetric} onChange={(event) => setTimingMetric(event.target.value as TimingMetric)}>
                <option>Expected hours</option>
                <option>Actual hours</option>
                <option>Delay hours</option>
              </select>
            </label>
            <label className="field">
              <span>Hours from</span>
              <input type="number" min="0" step="0.5" value={minHours} onChange={(event) => setMinHours(event.target.value)} />
            </label>
            <label className="field">
              <span>Hours to</span>
              <input type="number" min="0" step="0.5" value={maxHours} onChange={(event) => setMaxHours(event.target.value)} />
            </label>
          </div>
          <div className="order-tracking-stage-filters">
            <h3>Stage status</h3>
            {orderStageDefinitions.map((stage) => (
              <label className="field" key={stage.id}>
                <span>{stage.name}</span>
                <select value={stageFilters[stage.id] ?? "All"} onChange={(event) => changeStageFilter(stage.id, event.target.value as StageFilter)}>
                  {STAGE_FILTER_OPTIONS.map((value) => <option key={value}>{value}</option>)}
                </select>
              </label>
            ))}
          </div>
        </details>

        {currentFilters.length > 0 && (
          <div className="order-tracking-filter-chips" aria-label="Active filters">
            {currentFilters.map((filter, index) => (
              <span className="order-tracking-filter-chip" key={filter.label + index}>
                {filter.label}
                <button type="button" onClick={filter.clear} aria-label={"Remove " + filter.label + " filter"}>×</button>
              </span>
            ))}
            <button type="button" className="invoice-row-action" onClick={clearFilters}>Clear all</button>
          </div>
        )}

        {selectedIds.length > 0 && (
          <div className="order-tracking-bulk" aria-label="Bulk order actions">
            <strong>{selectedIds.length} selected</strong>
            <label className="field">
              <span>Assign to</span>
              <select value={bulkAssignee} onChange={(event) => setBulkAssignee(event.target.value)}>
                <option value="">Unassigned</option>
                {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
              </select>
            </label>
            <Button onClick={bulkAssign} disabled={!isAdmin}>Assign</Button>
            <label className="field">
              <span>Stage</span>
              <select value={bulkStageId} onChange={(event) => setBulkStageId(event.target.value)}>
                <option value="">Select stage</option>
                {orderStageDefinitions.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Completion date and time</span>
              <input type="datetime-local" value={bulkCompletedAt} onChange={(event) => setBulkCompletedAt(event.target.value)} disabled={!isAdmin} />
            </label>
            <Button onClick={bulkCompleteStage} disabled={!isAdmin || !bulkStageId}>Complete eligible</Button>
            <label className="field">
              <span>Expected hours</span>
              <input type="number" min="0.1" step="0.5" placeholder="Blank = no SLA" value={bulkHours} onChange={(event) => setBulkHours(event.target.value)} disabled={!isAdmin} />
            </label>
            <Button onClick={bulkExpectedHours} disabled={!isAdmin || !bulkStageId}>Update SLA</Button>
            <Button onClick={() => setSelectedIds([])}>Clear selection</Button>
          </div>
        )}

        {message && <p className="order-tracking-message" role="status">{message}</p>}
        <div className="invoice-table-wrap order-tracking-table-wrap">
          <table className="invoice-table order-tracking-table">
            <thead>
              <tr>
                <th scope="col">
                  <input
                    type="checkbox"
                    aria-label="Select all orders on this page"
                    checked={pageOrders.length > 0 && pageOrders.every((record) => selectedIds.includes(record.id))}
                    onChange={(event) => setSelectedIds((current) =>
                      event.target.checked
                        ? Array.from(new Set([...current, ...pageOrders.map((record) => record.id)]))
                        : current.filter((id) => !pageOrders.some((record) => record.id === id)),
                    )}
                  />
                </th>
                <th scope="col"><button type="button" onClick={() => toggleSort("id")}>Order ID</button></th>
                <th scope="col"><button type="button" onClick={() => toggleSort("invoice")}>Tax invoice</button></th>
                <th scope="col">Invoice date</th>
                <th scope="col"><button type="button" onClick={() => toggleSort("customer")}>Customer</button></th>
                <th scope="col">Assigned to</th>
                {orderStageDefinitions.map((stage) => <th scope="col" key={stage.id}>{stage.name}</th>)}
                <th scope="col"><button type="button" onClick={() => toggleSort("progress")}>Progress</button></th>
                <th scope="col"><button type="button" onClick={() => toggleSort("status")}>Status</button></th>
                <th scope="col">Delay</th>
                {visibleColumns.includes("orderDate") && <th scope="col">Order date</th>}
                {visibleColumns.includes("contactPerson") && <th scope="col">Contact person</th>}
                {visibleColumns.includes("contactMobile") && <th scope="col">Contact mobile</th>}
                {visibleColumns.includes("email") && <th scope="col">Email</th>}
                {visibleColumns.includes("product") && <th scope="col">Product details</th>}
                {visibleColumns.includes("quantity") && <th scope="col">Quantity</th>}
                {visibleColumns.includes("invoiceValue") && <th scope="col">Invoice value</th>}
                {visibleColumns.includes("currency") && <th scope="col">Currency</th>}
                {visibleColumns.includes("courier") && <th scope="col">Delivery provider</th>}
                {visibleColumns.includes("awb") && <th scope="col">Tracking reference</th>}
                {visibleColumns.includes("currentStage") && <th scope="col">Current stage</th>}
                {visibleColumns.includes("expectedCompletion") && <th scope="col">Expected completion</th>}
                {visibleColumns.includes("actualCompletion") && <th scope="col">Actual completion</th>}
                {visibleColumns.includes("lastUpdated") && <th scope="col">Last updated</th>}
                {visibleColumns.includes("remarks") && <th scope="col">Remarks</th>}
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageOrders.map((record) => {
                const details = record.orderTracking!;
                const status = orderStatus(details);
                return (
                  <tr key={record.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(record.id)}
                        onChange={(event) => setSelectedIds((current) =>
                          event.target.checked
                            ? [...current, record.id]
                            : current.filter((id) => id !== record.id),
                        )}
                        aria-label={"Select order " + record.id}
                      />
                    </td>
                    <td><button type="button" className="invoice-row-action" onClick={() => setDetailsRecord(record)}>{record.id}</button></td>
                    <td>
                      {invoices.find((invoice) => invoice.id === details.invoiceId) ? (
                        <button
                          type="button"
                          className="invoice-row-action"
                          onClick={() => onOpenInvoice(invoices.find((invoice) => invoice.id === details.invoiceId)!)}
                        >
                          {details.invoiceId}
                        </button>
                      ) : details.invoiceId}
                    </td>
                    <td>{displayDate(details.invoiceDate)}</td>
                    <td>{record.name}</td>
                    <td>
                      <select
                        aria-label={"Assigned employee for " + record.id}
                        value={details.assignedUserId}
                        disabled={!isAdmin}
                        onChange={(event) => setOrderAssignment(record, event.target.value)}
                      >
                        <option value="">Unassigned</option>
                        {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
                      </select>
                    </td>
                    {orderStageDefinitions.map((definition) => {
                      const stage = stageForWorkflowDefinition(details.stages, definition);
                      if (!stage) return <td key={definition.id}>Not Applicable</td>;
                      const timing = stageHours(stage, now);
                      const delayed = stage.status === "In Progress" && timing.delay !== null && timing.delay > 0;
                      return (
                        <td key={definition.id}>
                          <button
                            type="button"
                            className={"order-tracking-stage-status" + (delayed ? " is-delayed" : "")}
                            onClick={() => setStageDialog({ record, stageId: stage.id })}
                            aria-label={stage.name + ": " + stage.status + (delayed ? ", delayed" : "") + ". Open stage details."}
                            title={stage.startedAt ? "Started " + displayDateTime(stage.startedAt) : "Not started"}
                          >
                            <span aria-hidden="true">{stage.status === "Completed" ? "✓" : stage.status === "In Progress" ? "●" : "○"}</span>
                            {stage.status}
                            {delayed && <small>Delayed</small>}
                          </button>
                        </td>
                      );
                    })}
                    <td>
                      <div className="order-tracking-progress" aria-label={progress(details) + "% complete"}>
                        <span><i style={{ width: progress(details) + "%" }} /></span>
                        <strong>{progress(details)}%</strong>
                      </div>
                    </td>
                    <td><span className={"order-tracking-status status-" + status.toLowerCase().replaceAll(" ", "-")}>{status}</span></td>
                    <td>{activeDelay(details, now) ? <span className="order-tracking-delay">Delayed</span> : "—"}</td>
                    {visibleColumns.includes("orderDate") && <td>{displayDate(details.orderDate)}</td>}
                    {visibleColumns.includes("contactPerson") && <td>{details.contactPerson || "—"}</td>}
                    {visibleColumns.includes("contactMobile") && <td>{details.contactMobile || "—"}</td>}
                    {visibleColumns.includes("email") && <td>{details.email || "—"}</td>}
                    {visibleColumns.includes("product") && <td>{details.productDetails || "—"}</td>}
                    {visibleColumns.includes("quantity") && <td>{details.quantity || "—"}</td>}
                    {visibleColumns.includes("invoiceValue") && <td>{details.invoiceValue ? money(details.invoiceValue, details.currency) : "—"}</td>}
                    {visibleColumns.includes("currency") && <td>{details.currency || "—"}</td>}
                    {visibleColumns.includes("courier") && <td>{details.courierName || "—"}</td>}
                    {visibleColumns.includes("awb") && <td>{details.trackingNumber || "—"}</td>}
                    {visibleColumns.includes("currentStage") && <td>{details.stages.find((stage) => stage.status !== "Completed")?.name ?? "Completed"}</td>}
                    {visibleColumns.includes("expectedCompletion") && <td>{displayDateTime(expectedCompletion(details))}</td>}
                    {visibleColumns.includes("actualCompletion") && <td>{displayDateTime(details.completedAt)}</td>}
                    {visibleColumns.includes("lastUpdated") && <td>{record.updated || "—"}</td>}
                    {visibleColumns.includes("remarks") && <td>{details.remarks || "—"}</td>}
                    <td>
                      <div className="order-tracking-row-actions">
                        <Button onClick={() => setDetailsRecord(record)}>Details</Button>
                        {latestStage(record) && (
                          <Button onClick={() => setStageDialog({ record, stageId: latestStage(record)!.id })}>
                            Update next stage
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredOrders.length === 0 && (
            <div className="order-tracking-empty">
              <h3>{orders.length ? "No orders match these filters" : "No order tracking records yet"}</h3>
              <p>{orders.length ? "Clear a filter or change the search to see more records." : eligibleInvoices.length ? "Create an order from an issued tax invoice to begin tracking its six fulfillment stages." : "There are no unused issued tax invoices available to link to a new order."}</p>
              {orders.length > 0 ? <Button onClick={clearFilters}>Clear filters</Button> : <Button className="primary-button order-tracking-create-button" onClick={() => setCreating(true)}>+ Create order</Button>}
            </div>
          )}
        </div>
        <footer className="order-tracking-pagination">
          <span>Showing {filteredOrders.length ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, filteredOrders.length)} of {filteredOrders.length}</span>
          <div>
            <Button disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</Button>
            <span>Page {page} of {totalPages}</span>
            <Button disabled={page >= totalPages} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>Next</Button>
          </div>
        </footer>
      </section>

      {creating && (
        <Modal
          title="Create order tracking"
          description="Link an issued tax invoice. Available customer and product data will be filled from that invoice."
          onClose={() => setCreating(false)}
          wide
        >
          <form className="order-tracking-form" onSubmit={create}>
            <section className="order-tracking-create-section">
              <h3>Tax invoice</h3>
              <label className="field">
                <span>Search issued tax invoices <b aria-hidden="true">*</b></span>
                <input
                  autoFocus
                  value={invoiceSearch}
                  onChange={(event) => { setInvoiceSearch(event.target.value); setSelectedInvoice(null); }}
                  placeholder="Invoice number, customer, product or invoice date"
                  aria-controls="order-invoice-results"
                  aria-expanded={!!invoiceSearch && !selectedInvoice}
                />
              </label>
              {invoiceSearch && !selectedInvoice && (
                <div className="order-tracking-invoice-results" id="order-invoice-results" role="listbox" aria-label="Matching issued tax invoices">
                  {invoiceMatches.length ? invoiceMatches.map((invoice) => (
                    <button
                      type="button"
                      role="option"
                      aria-selected={false}
                      key={invoice.id}
                      onClick={() => { setSelectedInvoice(invoice); setInvoiceSearch(invoice.id); }}
                    >
                      <strong>{invoice.id}</strong>
                      <span>{invoice.name}</span>
                      <small>{invoiceField(invoice, "Invoice date") || "Invoice date unavailable"} · {invoice.status}</small>
                    </button>
                  )) : <p>No unused issued tax invoices match this search.</p>}
                </div>
              )}
              {selectedInvoice && (
                <div className="order-tracking-invoice-summary">
                  <div>
                    <span>Tax invoice</span>
                    <strong>{selectedInvoice.id}</strong>
                  </div>
                  <div>
                    <span>Customer</span>
                    <strong>{invoiceField(selectedInvoice, "Customer / organization name") || selectedInvoice.name}</strong>
                  </div>
                  <div>
                    <span>Invoice date</span>
                    <strong>{invoiceField(selectedInvoice, "Invoice date") || "Not available"}</strong>
                  </div>
                  <div>
                    <span>Product</span>
                    <strong>{invoiceProduct(selectedInvoice) || "Not available"}</strong>
                  </div>
                  <div>
                    <span>Contact</span>
                    <strong>{[invoiceField(selectedInvoice, "Contact person"), invoiceField(selectedInvoice, "Contact mobile")].filter(Boolean).join(" · ") || "Not available"}</strong>
                  </div>
                  <div>
                    <span>Email</span>
                    <strong>{invoiceField(selectedInvoice, "Customer email", "Email") || "Not available"}</strong>
                  </div>
                  <div>
                    <span>Billing address</span>
                    <strong>{invoiceField(selectedInvoice, "Billing address") || "Not available"}</strong>
                  </div>
                  <div>
                    <span>Shipping address</span>
                    <strong>{invoiceField(selectedInvoice, "Shipping address") || "Not available"}</strong>
                  </div>
                  <div>
                    <span>Quantity / currency</span>
                    <strong>
                      {[
                        selectedInvoice.invoiceDetails
                          ?.flatMap((section) => section.fields)
                          .filter((field) => normalized(field.label) === "quantity")
                          .map((field) => field.value)
                          .filter(Boolean)
                          .join(", ") ?? "",
                        invoiceField(selectedInvoice, "Currency"),
                      ].filter(Boolean).join(" · ") || "Not available"}
                    </strong>
                  </div>
                  <div>
                    <span>Invoice value</span>
                    <strong>{selectedInvoice.amount ? money(selectedInvoice.amount, invoiceField(selectedInvoice, "Currency")) : "Not available"}</strong>
                  </div>
                  <Button type="button" onClick={() => { setSelectedInvoice(null); setInvoiceSearch(""); }}>Change invoice</Button>
                </div>
              )}
              {eligibleInvoices.length === 0 && (
                <p className="order-tracking-help">Only issued tax invoices without an existing order tracking record can be selected.</p>
              )}
            </section>
            <section className="order-tracking-create-section">
              <h3>Order details</h3>
              <div className="order-tracking-form-grid">
                <label className="field">
                  <span>Order date <b aria-hidden="true">*</b></span>
                  <input type="date" required max={localDate()} value={createOrderDate} onChange={(event) => setCreateOrderDate(event.target.value)} />
                </label>
                <label className="field">
                  <span>Assigned to</span>
                  <select value={createAssignee} onChange={(event) => setCreateAssignee(event.target.value)} disabled={!isAdmin}>
                    <option value="">Unassigned</option>
                    {users.map((user) => <option value={user.id} key={user.id}>{user.name}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Delivery provider</span>
                  <input value={createCourier} onChange={(event) => setCreateCourier(event.target.value)} maxLength={120} />
                </label>
                <label className="field">
                  <span>Tracking / reference number</span>
                  <input value={createTrackingNumber} onChange={(event) => setCreateTrackingNumber(event.target.value)} maxLength={120} />
                </label>
                <label className="field order-tracking-form-full">
                  <span>Order remarks</span>
                  <textarea rows={3} value={createRemarks} onChange={(event) => setCreateRemarks(event.target.value)} maxLength={1200} />
                </label>
                <p className="order-tracking-help order-tracking-form-full">An invoice can have one order tracking record in this demo.</p>
              </div>
            </section>
            <section className="order-tracking-create-section">
              <h3>Expected hours by stage</h3>
              <p className="order-tracking-help">Stages and default hours follow the workflow configuration above. Set a positive SLA in hours, or leave a stage blank when no SLA applies.</p>
              <div className="order-tracking-form-grid">
                {visibleWorkflowStages.map((stage) => (
                  <label className="field" key={stage.id}>
                    <span>{stage.name}</span>
                    <small className="order-tracking-help">{STAGE_DESCRIPTIONS[stage.id] ?? "Complete the work required for this stage."}</small>
                    <input
                      type="number"
                      min="0.1"
                      step="0.5"
                      value={createExpectedHours[stage.id] ?? ""}
                      onChange={(event) => setCreateExpectedHours((current) => ({ ...current, [stage.id]: event.target.value }))}
                    />
                    {!stage.required && <span className="order-tracking-optional-toggle"><input type="checkbox" checked={createOptionalIncluded[stage.id] !== false} onChange={(event) => setCreateOptionalIncluded((current) => ({ ...current, [stage.id]: event.target.checked }))} /> Include this optional stage</span>}
                  </label>
                ))}
              </div>
            </section>
            {createError && <p role="alert" className="order-tracking-error">{createError}</p>}
            <div className="modal-footer">
              <Button type="button" onClick={() => setCreating(false)}>Cancel</Button>
              <Button type="submit" className="primary-button" disabled={!selectedInvoice}>Create order</Button>
            </div>
          </form>
        </Modal>
      )}

      {detailsRecord?.orderTracking && (
        <OrderDetailsDialog
          record={detailsRecord}
          records={records}
          invoices={invoices}
          users={users}
          now={now}
          onClose={() => setDetailsRecord(null)}
          onOpenInvoice={onOpenInvoice}
          onUpdateStage={(stageId) => setStageDialog({ record: detailsRecord, stageId })}
          onSkipStage={(stageId) => skipOptionalStage(detailsRecord, stageId)}
        />
      )}

      {stageDialog?.record.orderTracking && (() => {
        const details = stageDialog.record.orderTracking!;
        const stage = details.stages.find((item) => item.id === stageDialog.stageId);
        if (!stage) return null;
        const definition = orderStageDefinitions.find((item) => item.sequence === stage.sequence);
        const previous = details.stages.find((item) => item.sequence === stage.sequence - 1);
        const followingStagesCompleted = details.stages.some(
          (item) => item.sequence > stage.sequence && item.status === "Completed",
        );
        return (
          <StageDialog
            key={stageDialog.record.id + stage.id}
            order={stageDialog.record}
            stage={definition ? { ...stage, name: definition.name } : stage}
            {...(previous ? { previousStage: previous } : {})}
            followingStagesCompleted={followingStagesCompleted}
            isAdmin={isAdmin}
            users={users}
            onClose={() => setStageDialog(null)}
            onSave={saveStage}
          />
        );
      })()}

      {workflowStageToDelete && (
        <Modal
          title="Delete workflow stage?"
          description="Delete this stage from the workflow? Existing order history will be retained."
          onClose={() => setWorkflowStageToDelete(null)}
          compact
        >
          <div className="modal-footer">
            <Button type="button" autoFocus onClick={() => setWorkflowStageToDelete(null)}>Cancel</Button>
            <Button type="button" className="order-workflow-confirm-delete" onClick={deleteWorkflowStage}>Delete stage</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function OrderDetailsDialog({
  record,
  records,
  invoices,
  users,
  now,
  onClose,
  onOpenInvoice,
  onUpdateStage,
  onSkipStage,
}: {
  record: DemoRecord;
  records: DemoRecord[];
  invoices: DemoRecord[];
  users: Props["users"];
  now: number;
  onClose: () => void;
  onOpenInvoice: (record: DemoRecord) => void;
  onUpdateStage: (stageId: string) => void;
  onSkipStage: (stageId: string) => void;
}) {
  const details = record.orderTracking!;
  const invoice = invoices.find((item) => item.id === details.invoiceId);
  const linkedDocuments = records.filter((item) => {
    if (!["Delivery challan", "E-Invoice", "E-Waybill"].includes(item.kind)) return false;
    const linkedInvoice =
      item.challanDetails?.invoiceNumber ||
      invoiceField(item, "Linked tax invoice") ||
      invoiceField(item, "Tax invoice number");
    return linkedInvoice === details.invoiceId || item.detail.includes(details.invoiceId);
  });
  const activities = [...details.activityHistory].sort(
    (left, right) => new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime(),
  );
  return (
    <Modal
      title={"Order " + record.id}
      description={record.name + " · " + details.invoiceId + " · " + progress(details) + "% complete"}
      onClose={onClose}
      wide
    >
      <div className="order-tracking-detail">
        <section className="order-tracking-detail-summary">
          <div><span>Status</span><strong>{orderStatus(details)}{activeDelay(details, now) ? " · Delayed" : ""}</strong></div>
          <div><span>Order date</span><strong>{displayDate(details.orderDate)}</strong></div>
          <div><span>Invoice date</span><strong>{displayDate(details.invoiceDate)}</strong></div>
          <div><span>Assigned to</span><strong>{users.find((user) => user.id === details.assignedUserId)?.name ?? "Unassigned"}</strong></div>
          <div><span>Contact</span><strong>{[details.contactPerson, details.contactMobile].filter(Boolean).join(" · ") || "Not available"}</strong></div>
          <div><span>Email</span><strong>{details.email || "Not available"}</strong></div>
          <div><span>Billing address</span><strong>{details.billingAddress || "Not available"}</strong></div>
          <div><span>Shipping address</span><strong>{details.shippingAddress || "Not available"}</strong></div>
          <div><span>Product / quantity</span><strong>{[details.productDetails, details.quantity].filter(Boolean).join(" · ") || "Not available"}</strong></div>
          <div><span>Invoice value</span><strong>{details.invoiceValue ? money(details.invoiceValue, details.currency) : "Not available"}</strong></div>
          <div><span>Delivery provider / tracking reference</span><strong>{[details.courierName, details.trackingNumber].filter(Boolean).join(" · ") || "Not available"}</strong></div>
        </section>

        <section className="order-tracking-detail-section">
          <h3>Fulfillment stages</h3>
          <div className="invoice-table-wrap">
            <table className="invoice-table order-tracking-detail-table">
              <thead>
                <tr>
                  <th scope="col">Stage</th><th scope="col">Expected</th><th scope="col">Started</th>
                  <th scope="col">Due</th><th scope="col">Completed</th><th scope="col">Actual</th>
                  <th scope="col">Delay</th><th scope="col">Status</th><th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {details.stages.slice().sort((a, b) => a.sequence - b.sequence).map((stage) => {
                  const timing = stageHours(stage, now);
                  const prior = details.stages.find((item) => item.sequence === stage.sequence - 1);
                  const available = !prior || prior.status === "Completed";
                  return (
                    <tr key={stage.id}>
                      <th scope="row">{stage.name}{stage.ownerId ? <small>Assigned: {users.find((user) => user.id === stage.ownerId)?.name ?? "Unknown user"}</small> : null}</th>
                      <td>{stage.expectedHours === null ? "No SLA" : stage.expectedHours + " h"}</td>
                      <td>{displayDateTime(stage.startedAt)}</td>
                      <td>{displayDateTime(stage.dueAt)}</td>
                      <td>{displayDateTime(stage.completedAt)}</td>
                      <td>{timing.actual === null ? "—" : timing.actual.toFixed(1) + " h"}</td>
                      <td>{timing.delay === null ? "—" : timing.delay.toFixed(1) + " h"}</td>
                      <td>{stage.status}{stage.status === "In Progress" && timing.delay !== null && timing.delay > 0 ? " · Delayed" : ""}</td>
                      <td className="order-tracking-stage-actions"><Button onClick={() => onUpdateStage(stage.id)} disabled={!available && stage.status !== "Completed"}>{stage.status === "Pending" ? "Start" : "Edit stage"}</Button>{!stage.required && stage.status === "Pending" && <Button onClick={() => onSkipStage(stage.id)}>Skip</Button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {details.remarks && <p><strong>Order remarks:</strong> {details.remarks}</p>}
          <ul className="order-tracking-stage-notes">
            {details.stages.flatMap((stage) => {
              const entries = Object.entries(stage.details).filter(([, value]) => value.trim());
              return [
                ...(stage.notes ? [<li key={stage.id + "-notes"}><strong>{stage.name}:</strong> {stage.notes}</li>] : []),
                ...entries.map(([key, value]) => (
                  <li key={stage.id + "-" + key}><strong>{stage.name} · {STAGE_DETAIL_LABELS[key] ?? key}:</strong> {value}</li>
                )),
              ];
            })}
          </ul>
        </section>

        <section className="order-tracking-detail-section">
          <h3>Linked documents</h3>
          <ul className="order-tracking-documents">
            <li>
              {invoice ? (
                <button type="button" className="invoice-row-action" onClick={() => onOpenInvoice(invoice)}>
                  Tax invoice {details.invoiceId}
                </button>
              ) : <span>Tax invoice {details.invoiceId}</span>}
            </li>
            {linkedDocuments.map((document) => <li key={document.id}>{document.kind}: {document.id} · {document.name}</li>)}
            {!linkedDocuments.length && <li>No linked delivery challan or compliance copy was found.</li>}
          </ul>
        </section>

        <section className="order-tracking-detail-section">
          <h3>Activity history</h3>
          {activities.length ? (
            <ol className="order-tracking-history">
              {activities.map((item) => (
                <li key={item.id}>
                  <strong>{item.action}</strong>
                  <span>{item.updatedBy} · {displayDateTime(item.timestamp)}</span>
                  {item.previousValue || item.newValue ? <small>{[item.previousValue, item.newValue].filter(Boolean).join(" → ")}</small> : null}
                </li>
              ))}
            </ol>
          ) : <p>No activity has been recorded.</p>}
        </section>
        <div className="modal-footer"><Button type="button" onClick={onClose}>Close</Button></div>
      </div>
    </Modal>
  );
}
