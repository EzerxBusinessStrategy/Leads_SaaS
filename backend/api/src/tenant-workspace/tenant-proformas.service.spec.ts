import { BadRequestException, ForbiddenException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { TenantProformasService } from "./tenant-proformas.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};
const workspace = { defaults: { timezone: "Asia/Kolkata", locale: "en-IN", currency: "INR" } };

function proforma(code = "PI-000001") {
  return {
    code,
    leadCode: "LD-000001",
    leadName: "Asha Rao",
    quotationCode: "QT-000003",
    customerName: "Rao Clinic",
    customerEmail: "asha@rao.test",
    subject: "MRI service",
    documentType: "Domestic",
    proformaDate: "2026-12-22",
    currency: "INR",
    subtotal: "1000.00",
    taxAmount: "180.00",
    total: "1180.00",
    status: "Draft",
    details: [],
    ownerRef: session.adminEmail,
    ownerName: session.adminName,
    createdAt: "2026-12-22T09:00:00+00:00",
    updatedAt: "2026-12-22T09:00:00+00:00",
  };
}

function serviceWith(moduleIds: string[]) {
  const workspaceAccess = vi.fn(async (_token: string, moduleId?: string) => {
    if (moduleId && !moduleIds.includes(moduleId)) throw new ForbiddenException();
    return { session, moduleIds, workspace };
  });
  return { service: new TenantProformasService({ workspaceAccess } as unknown as TenantAuthService), workspaceAccess };
}

const body = {
  leadCode: "LD-000001",
  quotationCode: "QT-000003",
  customerName: "Rao Clinic",
  proformaDate: "2026-12-22",
};

describe("tenant proforma invoices service", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("lists proforma invoices for the verified tenant only", async () => {
    rpc.mockResolvedValue({ data: { total: 1, items: [proforma()] }, error: null });
    const { service, workspaceAccess } = serviceWith(["sales-documents"]);
    const page = await service.list("token", { search: "rao", status: "Draft", limit: "10", tenantId: "other" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "sales-documents");
    expect(page).toMatchObject({ total: 1, limit: 10, offset: 0 });
    expect(rpc).toHaveBeenCalledWith("tenant_proformas_query", {
      p_tenant_id: session.tenantId,
      p_filters: { search: "rao", status: "Draft" },
      p_limit: 10,
      p_offset: 0,
    });
  });

  it("refuses tenants without the sales documents module before reading data", async () => {
    const { service } = serviceWith(["leads"]);
    await expect(service.list("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.setStatus("token", "PI-000001", { status: "Issued" })).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects invalid filters and paging without calling the database", async () => {
    const { service } = serviceWith(["sales-documents"]);
    await expect(service.list("token", { status: "Expired" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list("token", { limit: "9999" })).rejects.toBeInstanceOf(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("creates a proforma invoice as a write, with the owner and tenant taken from the session", async () => {
    rpc.mockResolvedValue({ data: proforma("PI-000007"), error: null });
    const { service, workspaceAccess } = serviceWith(["sales-documents"]);
    const created = await service.create("token", { ...body, tenantId: "other", ownerRef: "x@y.test", code: "PI-1" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "sales-documents", "write");
    expect(created.code).toBe("PI-000007");
    const call = rpc.mock.calls[0];
    expect(call?.[0]).toBe("tenant_proforma_create");
    expect(call?.[1]).toMatchObject({
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
    });
    expect(Object.keys(call?.[1].p_proforma ?? {})).not.toContain("tenantId");
    expect(Object.keys(call?.[1].p_proforma ?? {})).not.toContain("code");
  });

  it("maps database refusals to safe messages", async () => {
    const { service } = serviceWith(["sales-documents"]);
    rpc.mockResolvedValue({ data: null, error: { code: "23503", message: "invalid_quotation" } });
    await expect(service.create("token", body)).rejects.toThrow("Choose an existing quotation for this proforma invoice.");
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "quotation_rejected" } });
    await expect(service.create("token", body)).rejects.toThrow("A rejected quotation cannot be used for a proforma invoice.");
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "lead_mismatch" } });
    await expect(service.create("token", body)).rejects.toThrow("The selected lead does not match the lead on the quotation.");
    rpc.mockResolvedValue({ data: null, error: { code: "08006", message: "connection to host 10.0.0.1 failed" } });
    await expect(service.create("token", body)).rejects.toThrow("The proforma invoice could not be saved.");
  });

  it("changes status through the database rules and reports unknown proforma invoices", async () => {
    const { service } = serviceWith(["sales-documents"]);
    rpc.mockResolvedValue({ data: { ...proforma(), status: "Issued" }, error: null });
    expect((await service.setStatus("token", "PI-000001", { status: "Issued" })).status).toBe("Issued");
    expect(rpc).toHaveBeenCalledWith("tenant_proforma_set_status", {
      p_tenant_id: session.tenantId,
      p_code: "PI-000001",
      p_status: "Issued",
    });
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "invalid_status_change" } });
    await expect(service.setStatus("token", "PI-000001", { status: "Issued" })).rejects.toThrow(
      "That status change is not allowed for this proforma invoice.",
    );
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(service.setStatus("token", "PI-000099", { status: "Issued" })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.setStatus("token", "QT-000001", { status: "Issued" })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.setStatus("token", "PI-000001", { status: "Draft" })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("fails closed when the database returns an unexpected shape", async () => {
    const { service } = serviceWith(["sales-documents"]);
    rpc.mockResolvedValue({ data: { code: "PI-000001" }, error: null });
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ServiceUnavailableException);
    rpc.mockResolvedValue({ data: { total: 1, items: [{ code: "PI-000001" }] }, error: null });
    await expect(service.list("token", {})).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});