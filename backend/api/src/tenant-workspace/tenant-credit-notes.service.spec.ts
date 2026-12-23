import { BadRequestException, ForbiddenException, ServiceUnavailableException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { TenantCreditNotesService } from "./tenant-credit-notes.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};

function creditNote(code = "CN-000001") {
  return {
    code,
    taxInvoiceCode: "INV-000001",
    leadCode: "LD-000001",
    leadName: "Asha Rao",
    customerName: "Nair Dental Care",
    creditNoteDate: "2026-12-23",
    currency: "INR",
    invoiceTotal: "295000.00",
    amount: "150.50",
    reason: "Returned goods",
    status: "Issued",
    ownerRef: session.adminEmail,
    ownerName: session.adminName,
    createdAt: "2026-12-23T09:00:00+00:00",
    updatedAt: "2026-12-23T09:00:00+00:00",
  };
}

function eligibleInvoice() {
  return {
    code: "INV-000001",
    customerName: "Nair Dental Care",
    invoiceDate: "2026-12-21",
    currency: "INR",
    total: "295000.00",
    credited: "0.00",
    remaining: "295000.00",
    leadCode: "LD-000001",
    status: "Issued",
  };
}

function serviceWith(moduleIds: string[]) {
  const workspaceAccess = vi.fn(async (_token: string, moduleId?: string) => {
    if (moduleId && !moduleIds.includes(moduleId)) throw new ForbiddenException();
    return { session, moduleIds };
  });
  return { service: new TenantCreditNotesService({ workspaceAccess } as unknown as TenantAuthService), workspaceAccess };
}

const body = {
  taxInvoiceCode: "INV-000001",
  creditNoteDate: "2026-12-23",
  amount: "150.50",
  reason: "Returned goods",
};

describe("tenant credit notes service", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("lists credit notes for the verified tenant only", async () => {
    rpc.mockResolvedValue({ data: { total: 1, items: [creditNote()] }, error: null });
    const { service, workspaceAccess } = serviceWith(["sales-documents"]);
    const page = await service.list("token", { search: "nair", limit: "10", tenantId: "other" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "sales-documents");
    expect(page).toMatchObject({ total: 1, limit: 10, offset: 0 });
    expect(rpc).toHaveBeenCalledWith("tenant_credit_notes_query", {
      p_tenant_id: session.tenantId,
      p_filters: { search: "nair" },
      p_limit: 10,
      p_offset: 0,
    });
  });

  it("lists eligible issued invoices for the verified tenant", async () => {
    rpc.mockResolvedValue({ data: { total: 1, items: [eligibleInvoice()] }, error: null });
    const { service } = serviceWith(["sales-documents"]);
    const page = await service.listEligibleInvoices("token", { tenantId: "other" });
    expect(page.items[0]?.code).toBe("INV-000001");
    expect(rpc).toHaveBeenCalledWith("tenant_credit_notes_eligible_invoices", {
      p_tenant_id: session.tenantId,
      p_limit: 50,
      p_offset: 0,
    });
  });

  it("refuses tenants without the sales documents module before reading data", async () => {
    const { service } = serviceWith(["leads"]);
    await expect(service.list("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.listEligibleInvoices("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects invalid filters and paging without calling the database", async () => {
    const { service } = serviceWith(["sales-documents"]);
    await expect(service.list("token", { status: "Draft" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list("token", { limit: "9999" })).rejects.toBeInstanceOf(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("creates a credit note as a write, with the owner and tenant taken from the session", async () => {
    rpc.mockResolvedValue({ data: creditNote("CN-000007"), error: null });
    const { service, workspaceAccess } = serviceWith(["sales-documents"]);
    const created = await service.create("token", {
      ...body,
      tenantId: "other",
      ownerRef: "x@y.test",
      code: "CN-1",
      customerName: "Other",
    });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "sales-documents", "write");
    expect(created.code).toBe("CN-000007");
    const call = rpc.mock.calls[0];
    expect(call?.[0]).toBe("tenant_credit_note_create");
    expect(call?.[1]).toMatchObject({
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
    });
    expect(call?.[1].p_credit_note).toEqual(body);
  });

  it("maps database refusals to safe messages", async () => {
    const { service } = serviceWith(["sales-documents"]);
    rpc.mockResolvedValue({ data: null, error: { code: "23503", message: "invalid_invoice" } });
    await expect(service.create("token", body)).rejects.toThrow(
      "Choose an existing issued tax invoice for this credit note.",
    );
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "credit_exceeds_remaining" } });
    await expect(service.create("token", body)).rejects.toThrow(
      "The credit amount cannot be more than the remaining invoice total.",
    );
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "invoice_cancelled" } });
    await expect(service.create("token", body)).rejects.toThrow("A cancelled tax invoice cannot receive a credit note.");
    rpc.mockResolvedValue({ data: null, error: { code: "08006", message: "connection to host 10.0.0.1 failed" } });
    await expect(service.create("token", body)).rejects.toThrow("The credit note could not be saved.");
  });

  it("fails closed when the database returns an unexpected shape", async () => {
    const { service } = serviceWith(["sales-documents"]);
    rpc.mockResolvedValue({ data: { code: "CN-000001" }, error: null });
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ServiceUnavailableException);
    rpc.mockResolvedValue({ data: { total: 1, items: [{ code: "CN-000001" }] }, error: null });
    await expect(service.list("token", {})).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
