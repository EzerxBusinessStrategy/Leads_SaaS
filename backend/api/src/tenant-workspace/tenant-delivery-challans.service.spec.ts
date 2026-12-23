import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { readChallanCreate, readChallanFilters } from "./delivery-challan-input.js";
import { TenantDeliveryChallansService } from "./tenant-delivery-challans.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};
const workspace = { defaults: { timezone: "Asia/Kolkata", locale: "en-IN", currency: "INR" } };

const item = {
  invoiceLine: 1,
  orderMemoNumber: "PO-7",
  date: "2026-12-20",
  quantity: "2",
  unit: "Nos",
  name: "Dental chair",
  deviceNumber: "",
  manufacturingDate: "",
  warrantyPeriod: "1 year",
  hsnCode: "9018",
};

function challan(code = "DC-000001") {
  return {
    code,
    status: "Created",
    challanDate: "2026-12-22",
    customerName: "Rao Clinic",
    billingAddress: "1 MG Road",
    shippingAddress: "2 Park Street",
    contactPerson: "Asha",
    contactMobile: "9999999999",
    dispatchedThrough: "Fast Freight",
    destination: "Chennai",
    trackingNumber: "",
    sender: { name: "Acme", businessType: "Dental equipment", address: "Plot 4", phone: "8888888888" },
    items: [item],
    signatory: { name: "Owner", title: "Director", stamp: "" },
    notes: "",
    cancelledAt: null,
    cancelReason: null,
    ownerRef: session.adminEmail,
    ownerName: session.adminName,
    createdAt: "2026-12-22T09:00:00+00:00",
    updatedAt: "2026-12-22T09:00:00+00:00",
    taxInvoice: { code: "INV-000001", date: "2026-12-22", total: "1180.00", currency: "INR" },
    lead: { code: "LD-000001", name: "Asha Rao", organization: "Rao Clinic", email: "asha@rao.test", phone: "9999999999" },
  };
}

const prefill = {
  invoice: { code: "INV-000001", date: "2026-12-22", dueDate: null, status: "Issued", customerName: "Rao Clinic", total: "1180.00", currency: "INR" },
  lead: { code: "LD-000001", name: "Asha Rao", organization: "Rao Clinic", email: "asha@rao.test", phone: "9999999999", address: "1 MG Road" },
  details: {
    billingAddress: "1 MG Road",
    shippingAddress: "2 Park Street",
    contactPerson: "Asha",
    contactMobile: "9999999999",
    orderNumber: "PO-7",
    orderDate: "2026-12-20",
    dispatchedThrough: "",
    destination: "",
    trackingNumber: "",
    deviceSerial: "",
    warrantyTill: "",
    senderName: "Acme",
    senderAddress: "Plot 4",
    senderPhone: "8888888888",
    signatoryName: "Owner",
    signatoryTitle: "Director",
  },
  lines: [
    { line: 1, name: "Dental chair", description: "", hsnCode: "9018", unit: "Nos", quantity: "4", quantityText: "4 Nos", dispatched: "2", remaining: "2" },
    { line: 2, name: "Service", description: "", hsnCode: "", unit: "", quantity: null, quantityText: "As agreed", dispatched: "0", remaining: null },
  ],
  challans: [{ code: "DC-000001", status: "Created", date: "2026-12-22" }],
};

function serviceWith(moduleIds: string[]) {
  const workspaceAccess = vi.fn(async (_token: string, moduleId?: string) => {
    if (moduleId && !moduleIds.includes(moduleId)) throw new ForbiddenException();
    return { session, moduleIds, workspace };
  });
  return { service: new TenantDeliveryChallansService({ workspaceAccess } as unknown as TenantAuthService), workspaceAccess };
}

const body = { taxInvoiceCode: "INV-000001", challanDate: "2026-12-22", items: [item] };

describe("delivery challan input", () => {
  it("normalizes optional text and items", () => {
    const result = readChallanCreate({ ...body, items: [{ name: " Chair ", quantity: 3, invoiceLine: "2" }], notes: "a\r\nb" });
    expect(result).toMatchObject({
      notes: "a\nb",
      billingAddress: "",
      items: [{ name: "Chair", quantity: "3", invoiceLine: 2, unit: "", date: "" }],
    });
  });

  it.each([
    { taxInvoiceCode: "INV-ABC" },
    { challanDate: "2026-02-31" },
    { items: [] },
    { items: "x" },
    { items: [{ name: "", quantity: "1" }] },
    { items: [{ name: "A", quantity: "0" }] },
    { items: [{ name: "A", quantity: "1.2345" }] },
    { items: [{ name: "A", quantity: "-1" }] },
    { items: [{ name: "A", quantity: "1", invoiceLine: 0 }] },
    { items: [{ name: "A", quantity: "1", date: "tomorrow" }] },
    { items: Array.from({ length: 101 }, () => item) },
    { billingAddress: "x".repeat(501) },
    { contactMobile: 5 },
  ])("rejects invalid input %j", (patch) => {
    expect(typeof readChallanCreate({ ...body, ...patch })).toBe("string");
  });

  it("reads filters strictly", () => {
    expect(readChallanFilters({ status: "Cancelled", invoiceCode: "INV-000001", leadCode: "LD-000001" })).toMatchObject({
      status: "Cancelled",
      invoiceCode: "INV-000001",
    });
    expect(typeof readChallanFilters({ status: "Bogus" })).toBe("string");
    expect(typeof readChallanFilters({ invoiceCode: "nope" })).toBe("string");
    expect(typeof readChallanFilters({ from: "2026-13-01" })).toBe("string");
  });
});

describe("tenant delivery challans service", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("lists for the verified tenant only", async () => {
    const summary = { createdCount: 1, cancelledCount: 0 };
    rpc.mockResolvedValue({ data: { total: 1, items: [challan()], summary, filterOptions: { owners: [] } }, error: null });
    const { service, workspaceAccess } = serviceWith(["operations"]);
    const page = await service.list("token", { status: "Created", limit: "10", tenantId: "other" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "operations");
    expect(page).toMatchObject({ total: 1, limit: 10, offset: 0, summary });
    expect(rpc).toHaveBeenCalledWith("tenant_delivery_challans_query", {
      p_tenant_id: session.tenantId,
      p_filters: { status: "Created" },
      p_limit: 10,
      p_offset: 0,
    });
  });

  it("refuses tenants without the operations module", async () => {
    const { service } = serviceWith([]);
    await expect(service.list("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.listEligibleInvoices("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.prefill("token", "INV-000001")).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.cancel("token", "DC-000001", { reason: "x" })).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("creates with the owner from the session and ignores client tenant or owner", async () => {
    rpc.mockResolvedValue({ data: challan(), error: null });
    const { service, workspaceAccess } = serviceWith(["operations"]);
    await service.create("token", { ...body, tenantId: "other", ownerRef: "x@y.test" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "operations", "write");
    const args = rpc.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(args).toMatchObject({
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
    });
    expect(JSON.stringify(args.p_payload)).not.toContain("other");
  });

  it("rejects invalid input before reaching the database", async () => {
    const { service } = serviceWith(["operations"]);
    await expect(service.create("token", { challanDate: "2026-12-22" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.cancel("token", "DC-000001", {})).rejects.toBeInstanceOf(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps known failures to client errors and others to unavailable", async () => {
    const { service } = serviceWith(["operations"]);
    for (const message of ["invoice_not_issued", "invalid_invoice_line", "exceeds_invoice_quantity", "invalid_challan_items"]) {
      rpc.mockResolvedValue({ data: null, error: { code: message === "invalid_challan_items" ? "22023" : "23514", message } });
      await expect(service.create("token", body)).rejects.toBeInstanceOf(BadRequestException);
    }
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "challan_not_active" } });
    await expect(service.cancel("token", "DC-000001", { reason: "Wrong" })).rejects.toBeInstanceOf(BadRequestException);
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("returns not found for unknown invoices, malformed codes and other tenants' records", async () => {
    const { service } = serviceWith(["operations"]);
    await expect(service.prefill("token", "../x")).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.cancel("token", "../x", { reason: "x" })).rejects.toBeInstanceOf(NotFoundException);
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(service.prefill("token", "INV-000009")).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.create("token", body)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.cancel("token", "DC-000009", { reason: "Wrong" })).rejects.toBeInstanceOf(NotFoundException);
  });

  it("treats malformed database rows as unavailable", async () => {
    rpc.mockResolvedValue({ data: { code: "DC-000001" }, error: null });
    const { service } = serviceWith(["operations"]);
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(service.prefill("token", "INV-000001")).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("reads the prefill for the verified tenant", async () => {
    rpc.mockResolvedValue({ data: prefill, error: null });
    const { service } = serviceWith(["operations"]);
    const result = await service.prefill("token", "INV-000001");
    expect(result.lines[0]).toMatchObject({ remaining: "2" });
    expect(result.lines[1]).toMatchObject({ quantity: null, remaining: null });
    expect(rpc).toHaveBeenCalledWith("tenant_delivery_challan_prefill", {
      p_tenant_id: session.tenantId,
      p_invoice_code: "INV-000001",
    });
  });

  it("lists eligible tax invoices for the tenant", async () => {
    rpc.mockResolvedValue({ data: { total: 0, items: [] }, error: null });
    const { service } = serviceWith(["operations"]);
    await service.listEligibleInvoices("token", { search: "rao", leadCode: "LD-000001", tenantId: "other" });
    expect(rpc).toHaveBeenCalledWith("tenant_delivery_challan_eligible_invoices", {
      p_tenant_id: session.tenantId,
      p_filters: { search: "rao", leadCode: "LD-000001" },
      p_limit: 20,
      p_offset: 0,
    });
  });
});