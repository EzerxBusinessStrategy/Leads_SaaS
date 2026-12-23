import { BadRequestException, ForbiddenException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { TenantQuotationsService } from "./tenant-quotations.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};
const workspace = { defaults: { timezone: "Asia/Kolkata", locale: "en-IN", currency: "INR" } };

function quotation(code = "QT-000001") {
  return {
    code,
    leadCode: "LD-000001",
    leadName: "Asha Rao",
    customerName: "Rao Clinic",
    customerEmail: "asha@rao.test",
    subject: "MRI service",
    documentType: "Domestic",
    quotationDate: "2026-12-22",
    expiryDate: "2027-01-05",
    currency: "INR",
    subtotal: "1000.00",
    taxAmount: "180.00",
    total: "1180.00",
    status: "Draft",
    expired: false,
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
  return { service: new TenantQuotationsService({ workspaceAccess } as unknown as TenantAuthService), workspaceAccess };
}

const body = {
  leadCode: "LD-000001",
  customerName: "Rao Clinic",
  quotationDate: "2026-12-22",
  expiryDate: "2027-01-05",
};

describe("tenant quotations service", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("lists quotations for the verified tenant only, using the workspace time zone", async () => {
    rpc.mockResolvedValue({ data: { total: 1, items: [quotation()] }, error: null });
    const { service, workspaceAccess } = serviceWith(["sales-documents"]);
    const page = await service.list("token", { search: "rao", status: "Draft", limit: "10", tenantId: "other" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "sales-documents");
    expect(page).toMatchObject({ total: 1, limit: 10, offset: 0 });
    expect(rpc).toHaveBeenCalledWith("tenant_quotations_query", {
      p_tenant_id: session.tenantId,
      p_filters: { search: "rao", status: "Draft" },
      p_limit: 10,
      p_offset: 0,
      p_timezone: "Asia/Kolkata",
    });
  });

  it("refuses tenants without the sales documents module before reading data", async () => {
    const { service } = serviceWith(["leads"]);
    await expect(service.list("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.setStatus("token", "QT-000001", { status: "Sent" })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.recordProformaDecision("token", "QT-000001", { decision: "yes" })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(service.update("token", "QT-000001", body)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.remove("token", "QT-000001")).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("updates and deletes a draft through the verified tenant", async () => {
    const { service, workspaceAccess } = serviceWith(["sales-documents"]);
    rpc.mockResolvedValue({ data: quotation("QT-000001"), error: null });
    await expect(service.update("token", "QT-000001", body)).resolves.toMatchObject({ code: "QT-000001" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "sales-documents", "write");
    expect(rpc).toHaveBeenCalledWith("tenant_quotation_update", {
      p_tenant_id: session.tenantId,
      p_code: "QT-000001",
      p_quotation: expect.objectContaining({ leadCode: "LD-000001", customerName: "Rao Clinic" }),
      p_timezone: "Asia/Kolkata",
    });
    rpc.mockResolvedValue({ data: { code: "QT-000001", deleted: true }, error: null });
    await expect(service.remove("token", "QT-000001")).resolves.toEqual({ code: "QT-000001", deleted: true });
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "Could not find the function" } });
    await expect(service.update("token", "QT-000001", body)).rejects.toThrow(
      "Draft quotations cannot be edited until the quotation draft migration is applied.",
    );
    await expect(service.remove("token", "QT-000001")).rejects.toThrow(
      "Draft quotations cannot be deleted until the quotation draft migration is applied.",
    );
  });

  it("rejects invalid filters and paging without calling the database", async () => {
    const { service } = serviceWith(["sales-documents"]);
    await expect(service.list("token", { status: "Cancelled" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list("token", { limit: "9999" })).rejects.toBeInstanceOf(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("creates a quotation as a write, with the owner and tenant taken from the session", async () => {
    rpc.mockResolvedValue({ data: quotation("QT-000007"), error: null });
    const { service, workspaceAccess } = serviceWith(["sales-documents"]);
    const created = await service.create("token", { ...body, tenantId: "other", ownerRef: "x@y.test", code: "QT-1" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "sales-documents", "write");
    expect(created.code).toBe("QT-000007");
    const call = rpc.mock.calls[0];
    expect(call?.[0]).toBe("tenant_quotation_create");
    expect(call?.[1]).toMatchObject({
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_timezone: "Asia/Kolkata",
    });
    expect(Object.keys(call?.[1].p_quotation ?? {})).not.toContain("tenantId");
    expect(Object.keys(call?.[1].p_quotation ?? {})).not.toContain("code");
  });

  it("maps database refusals to safe messages", async () => {
    const { service } = serviceWith(["sales-documents"]);
    rpc.mockResolvedValue({ data: null, error: { code: "23503", message: "invalid_lead" } });
    await expect(service.create("token", body)).rejects.toThrow(
      "Choose an existing lead for this quotation. Create the lead first.",
    );
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "quotation_expired" } });
    await expect(service.setStatus("token", "QT-000001", { status: "Accepted" })).rejects.toThrow(
      "This quotation has expired, so it can no longer be sent or accepted.",
    );
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "quotation_not_draft" } });
    await expect(service.update("token", "QT-000001", body)).rejects.toThrow(
      "Only a draft quotation can be edited or deleted.",
    );
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "quotation_in_use" } });
    await expect(service.remove("token", "QT-000001")).rejects.toThrow(
      "This draft is linked to another document, so it cannot be deleted.",
    );
    rpc.mockResolvedValue({ data: null, error: { code: "08006", message: "connection to host 10.0.0.1 failed" } });
    await expect(service.create("token", body)).rejects.toThrow("The quotation could not be saved.");
  });

  it("changes status through the database rules and reports unknown quotations", async () => {
    const { service } = serviceWith(["sales-documents"]);
    rpc.mockResolvedValue({ data: { ...quotation(), status: "Sent" }, error: null });
    expect((await service.setStatus("token", "QT-000001", { status: "Sent" })).status).toBe("Sent");
    expect(rpc).toHaveBeenCalledWith("tenant_quotation_set_status", {
      p_tenant_id: session.tenantId,
      p_code: "QT-000001",
      p_status: "Sent",
      p_timezone: "Asia/Kolkata",
    });
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(service.setStatus("token", "QT-000099", { status: "Sent" })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.setStatus("token", "INV-000001", { status: "Sent" })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.setStatus("token", "QT-000001", { status: "Draft" })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("records a Yes or No proforma decision for the verified tenant", async () => {
    rpc.mockResolvedValue({
      data: { quotationCode: "QT-000001", leadCode: "LD-000001", decision: "Yes" },
      error: null,
    });
    const { service, workspaceAccess } = serviceWith(["sales-documents"]);
    await expect(service.recordProformaDecision("token", "QT-000001", { decision: "Yes" })).resolves.toEqual({
      quotationCode: "QT-000001",
      leadCode: "LD-000001",
      decision: "Yes",
    });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "sales-documents", "write");
    expect(rpc).toHaveBeenCalledWith("tenant_quotation_proforma_decision", {
      p_tenant_id: session.tenantId,
      p_code: "QT-000001",
      p_decision: "yes",
      p_actor: session.adminName,
    });
    await expect(service.recordProformaDecision("token", "QT-000001", { decision: "maybe" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(service.recordProformaDecision("token", "QT-000099", { decision: "no" })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("records Yes or No through the company audit log when the dedicated decision function is not applied", async () => {
    rpc.mockImplementation(async (name: string) => {
      if (name === "tenant_quotation_proforma_decision") {
        return { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
      }
      if (name === "tenant_quotations_query") {
        return { data: { total: 1, items: [quotation()] }, error: null };
      }
      if (name === "platform_record_tenant_audit") {
        return { data: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", error: null };
      }
      return { data: null, error: { message: `unexpected ${name}` } };
    });
    const { service } = serviceWith(["sales-documents"]);
    await expect(service.recordProformaDecision("token", "QT-000001", { decision: "no" })).resolves.toEqual({
      quotationCode: "QT-000001",
      leadCode: "LD-000001",
      decision: "No",
    });
    expect(rpc).toHaveBeenCalledWith("tenant_quotations_query", {
      p_tenant_id: session.tenantId,
      p_filters: { search: "QT-000001" },
      p_limit: 500,
      p_offset: 0,
      p_timezone: "Asia/Kolkata",
    });
    expect(rpc).toHaveBeenCalledWith("platform_record_tenant_audit", {
      tenant_id: session.tenantId,
      actor: session.adminName,
      action: "Proforma decision",
      target: "QT-000001",
      detail: "No",
    });
    rpc.mockImplementation(async (name: string) => {
      if (name === "tenant_quotation_proforma_decision") {
        return { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
      }
      if (name === "tenant_quotations_query") {
        return { data: { total: 0, items: [] }, error: null };
      }
      return { data: null, error: { message: `unexpected ${name}` } };
    });
    await expect(service.recordProformaDecision("token", "QT-000099", { decision: "yes" })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("fails closed when the database returns an unexpected shape", async () => {
    const { service } = serviceWith(["sales-documents"]);
    rpc.mockResolvedValue({ data: { code: "QT-000001" }, error: null });
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ServiceUnavailableException);
    rpc.mockResolvedValue({ data: { total: 1, items: [{ code: "QT-000001" }] }, error: null });
    await expect(service.list("token", {})).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
