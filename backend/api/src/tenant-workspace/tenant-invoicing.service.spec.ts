import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { TenantInvoicingService } from "./tenant-invoicing.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};

const payment = { status: "Paid", paid: "1180.00", outstanding: "0.00", overdue: false };

function taxInvoice(code = "INV-000001") {
  return {
    code,
    leadCode: "LD-000001",
    leadName: "Asha Rao",
    leadOrganization: "Rao Clinic",
    leadEmail: "asha@rao.test",
    customerName: "Rao Clinic",
    invoiceDate: "2026-12-21",
    dueDate: null,
    currency: "INR",
    subtotal: "1000.00",
    taxAmount: "180.00",
    total: "1180.00",
    status: "Issued",
    notes: "",
    details: [],
    ownerRef: session.adminEmail,
    ownerName: session.adminName,
    createdAt: "2026-12-21T09:00:00+00:00",
    updatedAt: "2026-12-21T09:00:00+00:00",
    payment,
    eInvoice: null,
  };
}

function eInvoice(code = "EI-000001") {
  return {
    code,
    status: "Registered",
    irn: null,
    ackNumber: null,
    ackDate: null,
    notes: "",
    cancelledAt: null,
    cancelReason: null,
    customerName: "Rao Clinic",
    ownerRef: session.adminEmail,
    ownerName: session.adminName,
    createdAt: "2026-12-21T09:00:00+00:00",
    updatedAt: "2026-12-21T09:00:00+00:00",
    taxInvoice: { code: "INV-000001", date: "2026-12-21", dueDate: null, total: "1180.00", currency: "INR" },
    lead: { code: "LD-000001", name: "Asha Rao", organization: "Rao Clinic", email: "asha@rao.test" },
    payment,
  };
}

function serviceWith(moduleIds: string[]) {
  const workspaceAccess = vi.fn(async (_token: string, moduleId?: string) => {
    if (moduleId && !moduleIds.includes(moduleId)) throw new ForbiddenException();
    return { session, moduleIds };
  });
  return new TenantInvoicingService({ workspaceAccess } as unknown as TenantAuthService);
}

beforeEach(() => {
  rpc.mockReset();
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "service-key";
});

describe("tenant invoicing service", () => {
  it("issues tax invoices for the verified tenant and never forwards client tenant or number fields", async () => {
    rpc.mockResolvedValue({ data: taxInvoice(), error: null });
    const invoice = await serviceWith(["sales-documents"]).createTaxInvoice("token", {
      leadCode: "LD-000001",
      invoiceDate: "2026-12-21",
      subtotal: "1000.00",
      taxAmount: "180.00",
      tenantId: "22222222-2222-4222-8222-222222222222",
      invoiceNumber: 99,
      total: "1",
    });
    expect(invoice.code).toBe("INV-000001");
    expect(rpc).toHaveBeenCalledWith("tenant_tax_invoice_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_invoice: expect.not.objectContaining({ tenantId: expect.anything(), invoiceNumber: expect.anything() }),
    });
  });

  it("requires module access before touching the database", async () => {
    const service = serviceWith(["dashboard", "leads"]);
    await expect(service.listTaxInvoices("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.createTaxInvoice("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.listEInvoices("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.createEInvoice("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.listEligibleTaxInvoices("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.cancelEInvoice("token", "EI-000001", {})).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects invalid input without a database call", async () => {
    const service = serviceWith(["sales-documents", "operations"]);
    await expect(service.createTaxInvoice("token", { invoiceDate: "2026-12-21", subtotal: "5" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.createEInvoice("token", { taxInvoiceCode: "'; drop" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.listEInvoices("token", { status: "Void" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.listEInvoices("token", { limit: "5000" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.cancelEInvoice("token", "../x", { reason: "x" })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.cancelEInvoice("token", "EI-000001", {})).rejects.toBeInstanceOf(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("registers an e-invoice by tax invoice code only", async () => {
    rpc.mockResolvedValue({ data: eInvoice(), error: null });
    const result = await serviceWith(["operations"]).createEInvoice("token", {
      taxInvoiceCode: "INV-000001",
      leadCode: "LD-000999",
      total: "1",
    });
    expect(result.payment.status).toBe("Paid");
    expect(rpc).toHaveBeenCalledWith("tenant_e_invoice_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_payload: { taxInvoiceCode: "INV-000001", irn: null, ackNumber: null, ackDate: null, notes: "" },
    });
  });

  it("reports a duplicate registration as a conflict", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505", message: "e_invoice_exists" } });
    await expect(
      serviceWith(["operations"]).createEInvoice("token", { taxInvoiceCode: "INV-000001" }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("returns not found for another tenant's or unknown tax invoice and e-invoice", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const service = serviceWith(["operations"]);
    await expect(service.createEInvoice("token", { taxInvoiceCode: "INV-000042" })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.cancelEInvoice("token", "EI-000042", { reason: "Duplicate" })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("explains a non-issued invoice rejection", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "invoice_not_issued" } });
    await expect(
      serviceWith(["operations"]).createEInvoice("token", { taxInvoiceCode: "INV-000001" }),
    ).rejects.toThrow("Only issued tax invoices can be registered as e-invoices.");
  });

  it("passes search, filters, and paging to the e-invoice query and parses the page", async () => {
    rpc.mockResolvedValue({
      data: {
        total: 1,
        items: [eInvoice()],
        summary: {
          registeredCount: 1,
          cancelledCount: 0,
          paidCount: 1,
          awaitingCount: 0,
          overdueCount: 0,
          registeredValue: "1180.00",
          paidValue: "1180.00",
          outstandingValue: "0.00",
          currency: "INR",
        },
        filterOptions: { owners: [{ ref: session.adminEmail, name: "Owner" }] },
      },
      error: null,
    });
    const page = await serviceWith(["operations"]).listEInvoices("token", {
      search: "INV-000001",
      paymentStatus: "Paid",
      limit: "10",
      offset: "20",
    });
    expect(page.total).toBe(1);
    expect(page.summary.paidValue).toBe("1180.00");
    expect(rpc).toHaveBeenCalledWith("tenant_e_invoices_query", {
      p_tenant_id: session.tenantId,
      p_filters: { search: "INV-000001", paymentStatus: "Paid" },
      p_limit: 10,
      p_offset: 20,
    });
  });

  it("only offers issued invoices without an e-invoice for registration", async () => {
    rpc.mockResolvedValue({ data: { total: 1, items: [taxInvoice()] }, error: null });
    await serviceWith(["operations"]).listEligibleTaxInvoices("token", { search: "asha", status: "Cancelled" });
    expect(rpc).toHaveBeenCalledWith("tenant_tax_invoices_query", {
      p_tenant_id: session.tenantId,
      p_filters: { search: "asha", eligible: true },
      p_limit: 20,
      p_offset: 0,
    });
  });

  it("fails closed when the database returns a malformed record", async () => {
    rpc.mockResolvedValue({ data: { total: 1, items: [{ code: "INV-1" }] }, error: null });
    await expect(serviceWith(["sales-documents"]).listTaxInvoices("token", {})).rejects.toThrow(
      "Tax invoices are unavailable.",
    );
  });
});
