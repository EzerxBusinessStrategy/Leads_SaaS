import { describe, expect, it } from "vitest";
import type { ApiOrder, OrderPrefill, OrderStage } from "./order-tracking-api";
import {
  activeFilters,
  draftFromPrefill,
  emptyFilters,
  expectedCompletion,
  filterProblem,
  fromLocalInput,
  isStageAvailable,
  isStageDelayed,
  listQuery,
  nextStage,
  ordersToCsv,
  readyForTaxInvoice,
  stageMoveUpdates,
  parseHours,
  stageDetailFields,
  stageDraftFrom,
  toCreateValues,
  toLocalInput,
  toStageUpdate,
  validateCreateDraft,
  validateStageDraft,
} from "./order-tracking-model";

const stage = (sequence: number, overrides: Partial<OrderStage> = {}): OrderStage => ({
  key: `stage-${sequence}`,
  name: `Stage ${sequence}`,
  sequence,
  required: true,
  status: "Pending",
  expectedHours: 10,
  startedAt: null,
  dueAt: null,
  completedAt: null,
  assignedTo: "",
  notes: "",
  details: {},
  actualHours: null,
  delayHours: null,
  ...overrides,
});

const order = (stages: OrderStage[], overrides: Partial<ApiOrder> = {}): ApiOrder => ({
  code: "OT-000001",
  status: "In Progress",
  orderDate: "2026-12-01",
  invoiceDate: "2026-11-30",
  customerName: "Acme",
  assignedTo: "Asha",
  contactPerson: "",
  contactMobile: "",
  email: "",
  billingAddress: "",
  shippingAddress: "",
  productDetails: "Widget",
  quantity: "2",
  invoiceValue: "1180.00",
  currency: "INR",
  courierName: "",
  trackingNumber: "",
  remarks: "",
  workflowTemplate: "general-business",
  workflowVersion: 1,
  startedAt: null,
  completedAt: null,
  ownerRef: "",
  ownerName: "",
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  progress: 0,
  delayed: false,
  currentStage: null,
  quotationCode: "QT-000001",
  dispatched: false,
  received: false,
  invoiceSendStatus: "",
  taxInvoice: { code: "INV-000001", date: "2026-11-30", total: "1180.00", currency: "INR", status: "Issued" },
  lead: { code: "LD-000001", name: "Acme", organization: "Acme", email: "", phone: "" },
  stages,
  ...overrides,
});

describe("order list filters", () => {
  it("builds a query from set filters only and always includes sort and paging", () => {
    const query = new URLSearchParams(listQuery({ ...emptyFilters, search: " widget ", status: "Pending" }, 25, 25));
    expect(query.get("search")).toBe("widget");
    expect(query.get("status")).toBe("Pending");
    expect(query.get("offset")).toBe("25");
    expect(query.get("limit")).toBe("25");
    expect(query.get("sortBy")).toBe("orderDate");
    expect(query.has("delay")).toBe(false);
  });

  it("drops a stage status that has no stage", () => {
    const query = new URLSearchParams(listQuery({ ...emptyFilters, stageStatus: "Completed" }, 0, 25));
    expect(query.has("stageStatus")).toBe(false);
    const withStage = new URLSearchParams(listQuery({ ...emptyFilters, stageKey: "packing", stageStatus: "Completed" }, 0, 25));
    expect(withStage.get("stageStatus")).toBe("Completed");
  });

  it("lists active filters as chips", () => {
    expect(activeFilters({ ...emptyFilters, status: "Completed", courier: "DTDC" }).map((chip) => chip.label)).toEqual([
      "Status",
      "Delivery provider",
    ]);
  });

  it("flags impossible ranges before a request is sent", () => {
    expect(filterProblem({ ...emptyFilters, orderFrom: "2026-12-10", orderTo: "2026-12-01" })).toMatch(/order date/i);
    expect(filterProblem({ ...emptyFilters, progressMin: "70", progressMax: "20" })).toMatch(/minimum/i);
    expect(filterProblem({ ...emptyFilters, progressMax: "120" })).toMatch(/0 to 100/);
    expect(filterProblem({ ...emptyFilters, progressMin: "10", progressMax: "90" })).toBe("");
  });
});

describe("stage flow", () => {
  const stages = [stage(1, { status: "Completed" }), stage(2, { status: "In Progress" }), stage(3), stage(4, { required: false })];

  it("finds the next stage and which stages may start", () => {
    const current = order(stages);
    expect(nextStage(current)?.key).toBe("stage-2");
    expect(isStageAvailable(current, stages[1]!)).toBe(true);
    expect(isStageAvailable(current, stages[2]!)).toBe(false);
  });

  it("plans the writes that move an order straight to the chosen stage", () => {
    const now = new Date("2026-12-02T10:00:00Z");
    const plan = stageMoveUpdates(order(stages), "stage-3", "In Progress", now);
    expect(plan).toEqual([
      {
        key: "stage-2",
        values: { status: "Completed", startedAt: now.toISOString(), completedAt: now.toISOString() },
      },
      { key: "stage-3", values: { status: "In Progress", startedAt: now.toISOString() } },
    ]);
  });

  it("returns later stages to pending when the order moves back", () => {
    const now = new Date("2026-12-02T10:00:00Z");
    const progressed = [
      stage(1, { status: "Completed", startedAt: "2026-12-01T08:00:00Z", completedAt: "2026-12-01T09:00:00Z" }),
      stage(2, { status: "Completed", startedAt: "2026-12-01T09:00:00Z", completedAt: "2026-12-01T10:00:00Z" }),
      stage(3, { status: "Completed", startedAt: "2026-12-01T10:00:00Z", completedAt: "2026-12-01T11:00:00Z" }),
      stage(4, { status: "In Progress", startedAt: "2026-12-01T11:00:00Z", required: false }),
    ];
    expect(stageMoveUpdates(order(progressed), "stage-2", "In Progress", now)).toEqual([
      { key: "stage-4", values: { status: "Pending" } },
      { key: "stage-3", values: { status: "Pending" } },
      { key: "stage-2", values: { status: "In Progress", startedAt: "2026-12-01T09:00:00Z" } },
    ]);
  });

  it("shows the invoice-ready state when the order reaches receipt and has no invoice", () => {
    const receiptStages = [
      stage(1, { name: "Delivery / Handover", status: "Completed" }),
      stage(2, { name: "Customer Acceptance", status: "Pending" }),
    ];
    expect(
      readyForTaxInvoice(
        order(receiptStages, {
          taxInvoice: null,
          dispatched: true,
          received: false,
          currentStage: { key: "stage-2", name: "Customer Acceptance", status: "Pending" },
        }),
      ),
    ).toBe(true);
    expect(readyForTaxInvoice(order(receiptStages, { taxInvoice: null, dispatched: false, received: false }))).toBe(false);
    expect(
      readyForTaxInvoice(
        order(receiptStages, {
          taxInvoice: null,
          dispatched: false,
          received: false,
          currentStage: { key: "stage-2", name: "Customer Acceptance", status: "Pending" },
        }),
      ),
    ).toBe(true);
    expect(
      readyForTaxInvoice(
        order(receiptStages, {
          taxInvoice: { code: "INV-000002", date: "2026-12-02", total: "1180.00", currency: "INR", status: "Issued" },
          dispatched: true,
          received: true,
        }),
      ),
    ).toBe(false);
  });

  it("treats a skipped stage as done for later stages", () => {
    const skipped = [stage(1, { status: "Skipped", required: false }), stage(2)];
    expect(isStageAvailable(order(skipped), skipped[1]!)).toBe(true);
  });

  it("detects a running stage past its expected hours", () => {
    expect(isStageDelayed(stage(1, { status: "In Progress", delayHours: 2 }))).toBe(true);
    expect(isStageDelayed(stage(1, { status: "Completed", delayHours: 2 }))).toBe(false);
    expect(isStageDelayed(stage(1, { status: "In Progress", delayHours: null }))).toBe(false);
  });

  it("projects completion from the running stage's start and every remaining stage's hours", () => {
    const running = [
      stage(1, { status: "Completed", completedAt: "2026-12-01T00:00:00Z" }),
      stage(2, { status: "In Progress", startedAt: "2026-12-01T10:00:00Z", expectedHours: 5 }),
      stage(3, { expectedHours: 3 }),
    ];
    expect(expectedCompletion(order(running))).toBe("2026-12-01T18:00:00.000Z");
    const noSla = [stage(1, { status: "In Progress", startedAt: "2026-12-01T10:00:00Z" }), stage(2, { expectedHours: null })];
    expect(expectedCompletion(order(noSla))).toBe("");
    expect(expectedCompletion(order([stage(1, { status: "Completed" })]))).toBe("");
  });
});

describe("stage form", () => {
  const stages = [stage(1, { status: "Completed", completedAt: "2026-12-01T05:00:00Z" }), stage(2), stage(3)];
  const now = new Date("2026-12-02T10:00:00Z");

  it("rejects a stage whose earlier stages are not finished", () => {
    const draft = { ...stageDraftFrom(stages[2]!, stages[1], now), status: "In Progress" as const };
    expect(validateStageDraft(draft, stages[2]!, order(stages), now)).toMatch(/earlier stages/i);
  });

  it("rejects future and backwards times", () => {
    const base = { ...stageDraftFrom(stages[1]!, stages[0], now), status: "Completed" as const };
    expect(validateStageDraft({ ...base, startedAt: "2026-12-03T10:00", completedAt: "2026-12-03T11:00" }, stages[1]!, order(stages), now)).toMatch(/future/i);
    const backwards = { ...base, startedAt: toLocalInput("2026-12-02T08:00:00Z"), completedAt: toLocalInput("2026-12-02T07:00:00Z") };
    expect(validateStageDraft(backwards, stages[1]!, order(stages), now)).toMatch(/before the start/i);
  });

  it("asks for confirmation before moving a stage back under later progress", () => {
    const progressed = [stage(1, { status: "Completed" }), stage(2, { status: "Completed" }), stage(3, { status: "In Progress" })];
    const back = { ...stageDraftFrom(progressed[1]!, progressed[0], now), status: "Pending" as const };
    expect(validateStageDraft(back, progressed[1]!, order(progressed), now)).toMatch(/confirmation/i);
    expect(validateStageDraft({ ...back, confirmReopen: true }, progressed[1]!, order(progressed), now)).toBe("");
    expect(toStageUpdate({ ...back, confirmReopen: true }).confirmReopen).toBe(true);
  });

  it("sends times only for the matching status and trims details", () => {
    const base = stageDraftFrom(stages[1]!, stages[0], now);
    const pending = toStageUpdate({ ...base, status: "Pending" });
    expect(pending.startedAt).toBeUndefined();
    expect(pending.completedAt).toBeUndefined();
    const started = toStageUpdate({ ...base, status: "In Progress", details: { reference: " AWB1 ", empty: "  " } });
    expect(started.startedAt).toMatch(/Z$/);
    expect(started.completedAt).toBeUndefined();
    expect(started.details).toEqual({ reference: "AWB1" });
  });

  it("validates expected hours", () => {
    expect(parseHours("")).toBeNull();
    expect(parseHours("2.5")).toBe(2.5);
    expect(parseHours("0")).toBeUndefined();
    expect(parseHours("1.234")).toBeUndefined();
    expect(parseHours("9000")).toBeUndefined();
  });

  it("records the delivery provider on dispatch-like stages only", () => {
    expect(stageDetailFields({ name: "Delivery / Handover" }).map((field) => field.key)).toContain("courierName");
    expect(stageDetailFields({ name: "Quality Check" }).map((field) => field.key)).not.toContain("courierName");
  });

  it("round-trips local datetime values", () => {
    const local = toLocalInput("2026-12-01T10:30:00Z");
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(fromLocalInput(local)).toBe("2026-12-01T10:30:00.000Z");
    expect(fromLocalInput("not a date")).toBe("");
  });
});

describe("create form", () => {
  const prefill: OrderPrefill = {
    quotation: { code: "QT-000001", date: "2026-11-30", status: "Accepted", customerName: "Acme", total: "1180.00", currency: "INR", subject: "Widget" },
    lead: { code: "LD-000001", name: "Acme", organization: "Acme", email: "", phone: "", address: "" },
    details: {
      orderDate: "2026-12-01",
      contactPerson: "",
      contactMobile: "",
      email: "",
      billingAddress: "",
      shippingAddress: "",
      productDetails: "Widget",
      quantity: "2",
      courierName: "DTDC",
      trackingNumber: "TRK1",
      courierSource: "delivery challan DC-000001",
      trackingSource: "delivery challan DC-000001",
    },
    today: "2026-12-22",
    workflow: {
      template: "general-business",
      version: 2,
      saved: true,
      updatedAt: null,
      updatedBy: "",
      stages: [
        { id: "a", name: "Confirm", sequence: 1, defaultExpectedHours: 4, enabled: true, required: true },
        { id: "b", name: "Optional extra", sequence: 2, defaultExpectedHours: null, enabled: true, required: false },
        { id: "c", name: "Retired", sequence: 3, defaultExpectedHours: null, enabled: false, required: false },
      ],
    },
    existingOrder: null,
  };

  it("starts from the quotation details and only the enabled workflow stages", () => {
    const draft = draftFromPrefill(prefill, "Asha");
    expect(draft.orderDate).toBe("2026-12-01");
    expect(draft.courierName).toBe("DTDC");
    expect(draft.stages.map((item) => item.id)).toEqual(["a", "b"]);
    expect(draft.stages[0]?.expectedHours).toBe("4");
  });

  it("never starts with a future order date", () => {
    const draft = draftFromPrefill({ ...prefill, details: { ...prefill.details, orderDate: "2027-01-05" } }, "");
    expect(draft.orderDate).toBe("2026-12-22");
  });

  it("refuses a second order for the same quotation and bad inputs", () => {
    const draft = draftFromPrefill(prefill, "Asha");
    expect(validateCreateDraft(draft, { ...prefill, existingOrder: "OT-000002" })).toMatch(/OT-000002/);
    expect(validateCreateDraft({ ...draft, orderDate: "2027-01-01" }, prefill)).toMatch(/future/i);
    expect(validateCreateDraft({ ...draft, stages: [{ ...draft.stages[0]!, expectedHours: "abc" }] }, prefill)).toMatch(/Expected hours/);
    expect(validateCreateDraft(draft, prefill)).toBe("");
  });

  it("keeps required stages included and sends numeric hours", () => {
    const draft = draftFromPrefill(prefill, "Asha");
    const values = toCreateValues("QT-000001", {
      ...draft,
      stages: [{ ...draft.stages[0]!, included: false }, { ...draft.stages[1]!, included: false }],
    });
    expect(values.stages).toEqual([
      { id: "a", included: true, expectedHours: 4 },
      { id: "b", included: false, expectedHours: null },
    ]);
    expect(values.quotationCode).toBe("QT-000001");
  });
});

describe("csv export", () => {
  it("quotes cells and neutralises spreadsheet formulas", () => {
    const csv = ordersToCsv([order([stage(1)], { customerName: '=HYPERLINK("x")', remarks: 'He said "hi"' })]);
    const [header, row] = csv.split("\r\n");
    expect(header).toContain('"Order ID"');
    expect(row).toContain(`"'=HYPERLINK(""x"")"`);
    expect(row).toContain('"He said ""hi"""');
  });
});
