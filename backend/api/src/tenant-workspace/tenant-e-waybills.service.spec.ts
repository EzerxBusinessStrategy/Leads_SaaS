import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { readEWaybillCreate, readEWaybillFilters, readEWaybillTransport } from "./e-waybill-input.js";
import { TenantEWaybillsService } from "./tenant-e-waybills.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};
const workspace = { defaults: { timezone: "Asia/Kolkata", locale: "en-IN", currency: "INR" } };

function eWaybill(code = "EW-000001") {
  return {
    code,
    status: "Active",
    expired: false,
    ewbNumber: "123456789012",
    ewbDate: "2026-12-22",
    validUntil: "2026-12-25",
    transportMode: "Road",
    vehicleNumber: "KA01AB1234",
    transporterName: "Fast Freight",
    transporterId: null,
    distanceKm: 350,
    fromPlace: "Bengaluru",
    fromPincode: "560001",
    toPlace: "Chennai",
    toPincode: null,
    notes: "",
    cancelledAt: null,
    cancelReason: null,
    customerName: "Rao Clinic",
    ownerRef: session.adminEmail,
    ownerName: session.adminName,
    createdAt: "2026-12-22T09:00:00+00:00",
    updatedAt: "2026-12-22T09:00:00+00:00",
    taxInvoice: { code: "INV-000001", date: "2026-12-22", total: "1180.00", currency: "INR" },
    lead: { code: "LD-000001", name: "Asha Rao", organization: "Rao Clinic", email: "asha@rao.test" },
  };
}

const summary = { activeCount: 1, expiredCount: 0, missingVehicleCount: 0, cancelledCount: 0 };

function serviceWith(moduleIds: string[]) {
  const workspaceAccess = vi.fn(async (_token: string, moduleId?: string) => {
    if (moduleId && !moduleIds.includes(moduleId)) throw new ForbiddenException();
    return { session, moduleIds, workspace };
  });
  return { service: new TenantEWaybillsService({ workspaceAccess } as unknown as TenantAuthService), workspaceAccess };
}

const body = { taxInvoiceCode: "INV-000001", ewbNumber: "1234 5678 9012", ewbDate: "2026-12-22" };

describe("e-way bill input", () => {
  it("normalizes the number, vehicle and optional fields", () => {
    const result = readEWaybillCreate({ ...body, vehicleNumber: "ka-01 ab 1234", validUntil: "2026-12-25", distanceKm: "350" });
    expect(result).toMatchObject({
      ewbNumber: "123456789012",
      vehicleNumber: "KA01AB1234",
      transportMode: "Road",
      distanceKm: 350,
      validUntil: "2026-12-25",
      transporterId: null,
    });
  });

  it.each([
    { ewbNumber: "12345" },
    { taxInvoiceCode: "INV-ABC" },
    { ewbDate: "2026-02-31" },
    { validUntil: "2026-12-01" },
    { vehicleNumber: "!!" },
    { transporterId: "SHORT" },
    { distanceKm: "0" },
    { distanceKm: "5000" },
    { fromPincode: "012345" },
    { transportMode: "Teleport" },
  ])("rejects invalid input %j", (patch) => {
    expect(typeof readEWaybillCreate({ ...body, ...patch })).toBe("string");
  });

  it("reads transport updates and filters strictly", () => {
    expect(readEWaybillTransport({ transportMode: "Rail", vehicleNumber: "" })).toMatchObject({ transportMode: "Rail", vehicleNumber: null });
    expect(readEWaybillFilters({ status: "Expired", mode: "Road", search: "abc" })).toMatchObject({ status: "Expired", mode: "Road" });
    expect(typeof readEWaybillFilters({ status: "Bogus" })).toBe("string");
    expect(typeof readEWaybillFilters({ from: "2026-13-01" })).toBe("string");
  });
});

describe("tenant e-way bills service", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("lists for the verified tenant only", async () => {
    rpc.mockResolvedValue({ data: { total: 1, items: [eWaybill()], summary, filterOptions: { owners: [] } }, error: null });
    const { service, workspaceAccess } = serviceWith(["operations"]);
    const page = await service.list("token", { status: "Active", limit: "10", tenantId: "other" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "operations");
    expect(page).toMatchObject({ total: 1, limit: 10, offset: 0, summary });
    expect(rpc).toHaveBeenCalledWith("tenant_e_waybills_query", {
      p_tenant_id: session.tenantId,
      p_filters: { status: "Active" },
      p_limit: 10,
      p_offset: 0,
    });
  });

  it("refuses tenants without the operations module", async () => {
    const { service } = serviceWith([]);
    await expect(service.list("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.cancel("token", "EW-000001", { reason: "x" })).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("creates with the owner from the session and ignores client tenant or owner", async () => {
    rpc.mockResolvedValue({ data: eWaybill(), error: null });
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
    await expect(service.create("token", { ewbDate: "2026-12-22" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.cancel("token", "EW-000001", {})).rejects.toBeInstanceOf(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps duplicates to conflicts and other known failures to client errors", async () => {
    const { service } = serviceWith(["operations"]);
    rpc.mockResolvedValue({ data: null, error: { code: "23505", message: "ewb_number_exists" } });
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ConflictException);
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "invoice_not_issued" } });
    await expect(service.create("token", body)).rejects.toBeInstanceOf(BadRequestException);
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "e_waybill_not_active" } });
    await expect(service.cancel("token", "EW-000001", { reason: "Wrong vehicle" })).rejects.toBeInstanceOf(BadRequestException);
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("returns not found for unknown tax invoices, malformed codes and other tenants' bills", async () => {
    const { service } = serviceWith(["operations"]);
    await expect(service.updateTransport("token", "not-a-code", {})).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.cancel("token", "../x", { reason: "x" })).rejects.toBeInstanceOf(NotFoundException);
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(service.create("token", body)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateTransport("token", "EW-000009", {})).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.cancel("token", "EW-000009", { reason: "Wrong" })).rejects.toBeInstanceOf(NotFoundException);
  });

  it("treats malformed database rows as unavailable", async () => {
    rpc.mockResolvedValue({ data: { code: "EW-000001" }, error: null });
    const { service } = serviceWith(["operations"]);
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("lists eligible tax invoices for the tenant", async () => {
    rpc.mockResolvedValue({ data: { total: 0, items: [] }, error: null });
    const { service } = serviceWith(["operations"]);
    await service.listEligibleInvoices("token", { search: "rao", tenantId: "other" });
    expect(rpc).toHaveBeenCalledWith("tenant_e_waybill_eligible_invoices", {
      p_tenant_id: session.tenantId,
      p_filters: { search: "rao" },
      p_limit: 20,
      p_offset: 0,
    });
  });
});