import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import {
  readOrderCreate,
  readOrderTrackingFilters,
  readOrderUpdate,
  readStageUpdate,
  readWorkflowSave,
} from "./order-tracking-input.js";
import { parseOrderPage, parseOrderWorkflow, parseTenantOrderDetail } from "./order-tracking-records.js";
import { TenantOrderTrackingService } from "./tenant-order-tracking.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};
const workspace = { defaults: { timezone: "Asia/Kolkata", locale: "en-IN", currency: "INR" } };

function stage(key: string, sequence: number, overrides: Record<string, unknown> = {}) {
  return {
    key,
    name: `Stage ${sequence}`,
    sequence,
    required: true,
    status: "Pending",
    expectedHours: null,
    startedAt: null,
    dueAt: null,
    completedAt: null,
    assignedTo: "",
    notes: "",
    details: {},
    actualHours: null,
    delayHours: null,
    ...overrides,
  };
}

function order(code = "OT-000001", overrides: Record<string, unknown> = {}) {
  return {
    code,
    status: "Pending",
    orderDate: "2026-12-22",
    invoiceDate: "2026-12-21",
    customerName: "Rao Clinic",
    assignedTo: "",
    contactPerson: "Asha",
    contactMobile: "9999999999",
    email: "asha@rao.test",
    billingAddress: "1 MG Road",
    shippingAddress: "2 Park Street",
    productDetails: "Dental chair",
    quantity: "2 Nos",
    invoiceValue: "1180.00",
    currency: "INR",
    courierName: "",
    trackingNumber: "",
    remarks: "",
    workflowTemplate: "general-business",
    workflowVersion: 1,
    startedAt: null,
    completedAt: null,
    ownerRef: session.adminEmail,
    ownerName: session.adminName,
    createdAt: "2026-12-22T09:00:00+00:00",
    updatedAt: "2026-12-22T09:00:00+00:00",
    progress: 0,
    delayed: false,
    currentStage: { key: "confirm", name: "Stage 1", status: "Pending" },
    quotationCode: "QT-000001",
    dispatched: false,
    received: false,
    invoiceSendStatus: "",
    taxInvoice: { code: "INV-000001", date: "2026-12-21", total: "1180.00", currency: "INR", status: "Issued" },
    lead: { code: "LD-000001", name: "Asha Rao", organization: "Rao Clinic", email: "asha@rao.test", phone: "9999999999" },
    stages: [stage("confirm", 1), stage("ship", 2, { required: false })],
    ...overrides,
  };
}

function detail(code = "OT-000001") {
  return {
    ...order(code),
    activities: [
      {
        id: "a1",
        stageKey: null,
        stageName: null,
        action: "Order tracking created from tax invoice",
        previousValue: "",
        newValue: "INV-000001",
        actor: "Owner",
        at: "2026-12-22T09:00:00+00:00",
      },
    ],
    links: {
      payment: { status: "Unpaid", paid: "0.00", outstanding: "1180.00", overdue: false },
      dispatch: [{ line: 1, name: "Dental chair", unit: "Nos", quantityText: "2 Nos", quantity: "2", dispatched: "1", remaining: "1" }],
      challans: [{ code: "DC-000001", status: "Created", date: "2026-12-22", dispatchedThrough: "Fast Freight", trackingNumber: "", goods: "Dental chair x 1" }],
      eWaybills: [{ code: "EW-000001", status: "Active", ewbNumber: "123456789012", validUntil: "2026-12-30", transporterName: "Fast Freight", vehicleNumber: "TN01AB1234" }],
      eInvoices: [{ code: "EI-000001", status: "Registered", ackNumber: "1234" }],
    },
  };
}

const workflowStages = [
  { id: "confirm", name: "Confirm", sequence: 1, defaultExpectedHours: null, enabled: true, required: true },
  { id: "ship", name: "Ship", sequence: 2, defaultExpectedHours: 24, enabled: true, required: false },
];

function serviceWith(moduleIds: string[]) {
  const workspaceAccess = vi.fn(async (_token: string, moduleId?: string) => {
    if (moduleId && !moduleIds.includes(moduleId)) throw new ForbiddenException();
    return { session, moduleIds, workspace };
  });
  return { service: new TenantOrderTrackingService({ workspaceAccess } as unknown as TenantAuthService), workspaceAccess };
}

describe("order tracking input", () => {
  it("accepts a create request and keeps courier and tracking out unless sent", () => {
    expect(
      readOrderCreate({ quotationCode: "QT-000001", orderDate: "2026-12-22", assignedTo: " Mira ", stages: [{ id: "ship", included: false }] }),
    ).toEqual({
      quotationCode: "QT-000001",
      orderDate: "2026-12-22",
      assignedTo: "Mira",
      remarks: "",
      stages: [{ id: "ship", included: false }],
    });
    expect(readOrderCreate({ quotationCode: "QT-000001", orderDate: "2026-12-22", courierName: "DTDC" })).toMatchObject({ courierName: "DTDC" });
  });

  it.each([
    ["a bad quotation code", { quotationCode: "X1", orderDate: "2026-12-22" }],
    ["a bad date", { quotationCode: "QT-000001", orderDate: "2026-02-30" }],
    ["a duplicate stage", { quotationCode: "QT-000001", orderDate: "2026-12-22", stages: [{ id: "a", included: true }, { id: "a", included: true }] }],
    ["bad hours", { quotationCode: "QT-000001", orderDate: "2026-12-22", stages: [{ id: "a", included: true, expectedHours: 0 }] }],
    ["hours over a year", { quotationCode: "QT-000001", orderDate: "2026-12-22", stages: [{ id: "a", included: true, expectedHours: 9000 }] }],
    ["control characters", { quotationCode: "QT-000001", orderDate: "2026-12-22", assignedTo: "a\u0000b" }],
  ])("rejects %s", (_name, body) => {
    expect(typeof readOrderCreate(body)).toBe("string");
  });

  it("validates stage updates", () => {
    expect(readStageUpdate({ status: "Pending" })).toEqual({ status: "Pending" });
    expect(
      readStageUpdate({ status: "Completed", startedAt: "2026-12-22T09:00:00Z", completedAt: "2026-12-22T16:00:00+05:30", details: { courierName: "DTDC" } }),
    ).toMatchObject({ status: "Completed", startedAt: "2026-12-22T09:00:00.000Z", completedAt: "2026-12-22T10:30:00.000Z" });
    expect(typeof readStageUpdate({ status: "In Progress" })).toBe("string");
    expect(typeof readStageUpdate({ status: "Completed", startedAt: "2026-12-22T09:00:00Z" })).toBe("string");
    expect(
      typeof readStageUpdate({ status: "Completed", startedAt: "2026-12-22T09:00:00Z", completedAt: "2026-12-22T08:00:00Z" }),
    ).toBe("string");
    expect(typeof readStageUpdate({ status: "Shipped" })).toBe("string");
    expect(typeof readStageUpdate({ status: "Pending", startedAt: "yesterday" })).toBe("string");
    expect(typeof readStageUpdate({ status: "Pending", details: { "bad key": "x" } })).toBe("string");
    expect(typeof readStageUpdate({ status: "Pending", details: { ok: 1 } })).toBe("string");
  });

  it("requires a change when updating the order and limits fields", () => {
    expect(typeof readOrderUpdate({})).toBe("string");
    expect(readOrderUpdate({ assignedTo: " Mira ", trackingNumber: "T1" })).toEqual({ assignedTo: "Mira", trackingNumber: "T1" });
    expect(typeof readOrderUpdate({ courierName: "x".repeat(161) })).toBe("string");
  });

  it("validates the workflow", () => {
    expect(readWorkflowSave({ template: "custom", stages: workflowStages })).toMatchObject({ template: "custom" });
    expect(typeof readWorkflowSave({ template: "other", stages: workflowStages })).toBe("string");
    expect(typeof readWorkflowSave({ template: "custom", stages: [] })).toBe("string");
    expect(
      typeof readWorkflowSave({ template: "custom", stages: [workflowStages[0], { ...workflowStages[1], name: "confirm", required: false }] }),
    ).toBe("string");
    expect(
      typeof readWorkflowSave({ template: "custom", stages: [{ ...workflowStages[0], required: false }, workflowStages[1]] }),
    ).toBe("string");
    expect(typeof readWorkflowSave({ template: "custom", stages: [{ ...workflowStages[0], id: "Bad Id" }] })).toBe("string");
  });

  it("validates filters and rejects unknown values", () => {
    expect(readOrderTrackingFilters({ status: "Pending", delay: "Delayed", progressMin: "10", progressMax: "90", sortBy: "progress", sortDir: "asc" })).toEqual({
      status: "Pending",
      delay: "Delayed",
      progressMin: 10,
      progressMax: 90,
      sortBy: "progress",
      sortDir: "asc",
    });
    expect(typeof readOrderTrackingFilters({ status: "Shipped" })).toBe("string");
    expect(typeof readOrderTrackingFilters({ progressMin: "90", progressMax: "10" })).toBe("string");
    expect(typeof readOrderTrackingFilters({ orderFrom: "2026-12-22", orderTo: "2026-12-01" })).toBe("string");
    expect(typeof readOrderTrackingFilters({ stageStatus: "Delayed" })).toBe("string");
    expect(typeof readOrderTrackingFilters({ sortBy: "tenantId" })).toBe("string");
    expect(typeof readOrderTrackingFilters({ status: ["Pending", "Completed"] })).toBe("string");
    expect(typeof readOrderTrackingFilters({ leadCode: "1' OR 1=1" })).toBe("string");
  });
});

describe("order tracking records", () => {
  it("parses an order detail with live links", () => {
    const parsed = parseTenantOrderDetail(detail());
    expect(parsed?.links.payment.status).toBe("Unpaid");
    expect(parsed?.links.eWaybills[0]?.ewbNumber).toBe("123456789012");
    expect(parsed?.stages).toHaveLength(2);
  });

  it.each([
    ["an unknown order status", { status: "Shipped" }],
    ["an unknown stage status", { stages: [stage("a", 1, { status: "Done" })] }],
    ["a missing delayed flag", { delayed: undefined }],
    ["a non-string stage detail", { stages: [stage("a", 1, { details: { courierName: 4 } })] }],
    ["an unreadable current stage", { currentStage: { key: "a" } }],
  ])("rejects %s", (_name, overrides) => {
    expect(parseTenantOrderDetail({ ...detail(), ...overrides })).toBeNull();
  });

  it("rejects a detail without its links", () => {
    expect(parseTenantOrderDetail({ ...detail(), links: undefined })).toBeNull();
  });

  it("parses a page and a workflow", () => {
    const page = parseOrderPage({
      total: 1,
      items: [order()],
      summary: { pending: 1, inProgress: 0, completed: 0, delayed: 0 },
      filterOptions: { workflowVersions: [1], assignees: ["Mira"], stages: [{ key: "confirm", name: "Confirm" }] },
    });
    expect(page?.filterOptions.assignees).toEqual(["Mira"]);
    expect(parseOrderPage({ total: 1, items: [order()] })).toBeNull();
    expect(
      parseOrderWorkflow({ template: "general-business", version: 1, stages: workflowStages, saved: false, updatedAt: null, updatedBy: "" }),
    ).toMatchObject({ version: 1, saved: false });
    expect(parseOrderWorkflow({ template: "mystery", version: 1, stages: workflowStages, saved: false, updatedAt: null, updatedBy: "" })).toBeNull();
  });
});

describe("TenantOrderTrackingService", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("lists with the verified tenant, the workspace timezone and the validated filters", async () => {
    rpc.mockResolvedValue({
      data: {
        total: 1,
        items: [order()],
        summary: { pending: 1, inProgress: 0, completed: 0, delayed: 0 },
        filterOptions: { workflowVersions: [1], assignees: [], stages: [] },
      },
      error: null,
    });
    const { service, workspaceAccess } = serviceWith(["operations"]);
    const result = await service.list("token", { status: "Pending", limit: "10", offset: "20", tenantId: "22222222-2222-4222-8222-222222222222" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "operations");
    expect(rpc).toHaveBeenCalledWith("tenant_order_tracking_query", {
      p_tenant_id: session.tenantId,
      p_filters: { status: "Pending" },
      p_limit: 10,
      p_offset: 20,
      p_timezone: "Asia/Kolkata",
    });
    expect(result).toMatchObject({ total: 1, limit: 10, offset: 20 });
  });

  it("refuses companies without the operations module before touching the database", async () => {
    const { service } = serviceWith(["leads"]);
    await expect(service.list("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.create("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.saveWorkflow("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects bad input without calling the database", async () => {
    const { service } = serviceWith(["operations"]);
    await expect(service.list("token", { status: "Shipped" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create("token", { quotationCode: "nope" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateStage("token", "OT-000001", "confirm", { status: "Completed" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateOrder("token", "OT-000001", {})).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.get("token", "../etc")).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateStage("token", "OT-000001", "Bad Key", { status: "Pending" })).rejects.toBeInstanceOf(NotFoundException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("creates an order using the session identity, never a client-supplied tenant or owner", async () => {
    rpc.mockResolvedValue({ data: detail(), error: null });
    const { service, workspaceAccess } = serviceWith(["operations"]);
    await service.create("token", {
      quotationCode: "QT-000001",
      orderDate: "2026-12-22",
      tenantId: "22222222-2222-4222-8222-222222222222",
      ownerName: "Someone Else",
    });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "operations", "write");
    expect(rpc).toHaveBeenCalledWith("tenant_order_tracking_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_payload: { quotationCode: "QT-000001", orderDate: "2026-12-22", assignedTo: "", remarks: "", stages: [] },
      p_timezone: "Asia/Kolkata",
    });
  });

  it("reports an unknown invoice, order or stage as not found", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const { service } = serviceWith(["operations"]);
    await expect(service.create("token", { quotationCode: "QT-000009", orderDate: "2026-12-22" })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.get("token", "OT-000009")).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.prefill("token", "QT-000009")).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateStage("token", "OT-000009", "confirm", { status: "Pending" })).rejects.toBeInstanceOf(NotFoundException);
  });

  it("maps database rule failures to safe messages", async () => {
    const { service } = serviceWith(["operations"]);
    rpc.mockResolvedValue({ data: null, error: { code: "23505", message: "order_exists" } });
    await expect(service.create("token", { quotationCode: "QT-000001", orderDate: "2026-12-22" })).rejects.toBeInstanceOf(ConflictException);
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "previous_stage_incomplete" } });
    await expect(service.updateStage("token", "OT-000001", "ship", { status: "In Progress", startedAt: "2026-12-22T09:00:00Z" })).rejects.toMatchObject({
      response: { message: "Complete or skip the earlier stages first." },
    });
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "reopen_confirmation_required" } });
    await expect(service.updateStage("token", "OT-000001", "confirm", { status: "Pending" })).rejects.toBeInstanceOf(BadRequestException);
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "secret database text" } });
    await expect(service.list("token", {})).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("does not expose a malformed database answer", async () => {
    rpc.mockResolvedValue({ data: { code: "OT-000001" }, error: null });
    const { service } = serviceWith(["operations"]);
    await expect(service.get("token", "OT-000001")).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("saves the workflow for the verified tenant with the admin as actor", async () => {
    rpc.mockResolvedValue({
      data: { template: "custom", version: 2, stages: workflowStages, saved: true, updatedAt: "2026-12-22T09:00:00+00:00", updatedBy: session.adminEmail },
      error: null,
    });
    const { service } = serviceWith(["operations"]);
    const saved = await service.saveWorkflow("token", { template: "custom", stages: workflowStages });
    expect(rpc).toHaveBeenCalledWith("tenant_order_tracking_workflow_save", {
      p_tenant_id: session.tenantId,
      p_template: "custom",
      p_stages: workflowStages.map((entry) => ({ id: entry.id, name: entry.name, defaultExpectedHours: entry.defaultExpectedHours, enabled: entry.enabled, required: entry.required })),
      p_actor: session.adminEmail,
    });
    expect(saved.version).toBe(2);
  });
});
