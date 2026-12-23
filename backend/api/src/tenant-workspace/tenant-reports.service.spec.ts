import { BadRequestException, ForbiddenException, ServiceUnavailableException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { TenantReportsService } from "./tenant-reports.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};
const workspace = { defaults: { timezone: "Asia/Kolkata", locale: "en-IN", currency: "INR" } };

function lead(code = "LD-000001", deleted = false) {
  return {
    code,
    firstName: "Asha",
    lastName: "Rao",
    email: "",
    phone: "",
    organization: "Rao Clinic",
    purpose: "",
    requestFor: "MRI",
    address: "Bengaluru",
    countryIso: "IN",
    origin: "Manual entry",
    leadDirection: "Inbound",
    whatsappStatus: "Not sent",
    status: "Pending",
    ownerRef: session.adminEmail,
    ownerName: session.adminName,
    amount: "1000.00",
    followUp: null,
    journeyArchivedAt: null,
    deleted,
    createdAt: "2026-12-21T09:00:00+00:00",
    updatedAt: "2026-12-21T09:00:00+00:00",
  };
}

function payment(code = "PAY-000001") {
  return {
    code,
    name: "Rao Clinic",
    detail: "Advance",
    status: "Received",
    ownerRef: session.adminEmail,
    ownerName: session.adminName,
    amount: "500.00",
    leadCode: "LD-000001",
    taxInvoiceCode: "INV-000001",
    createdAt: "2026-12-21T09:00:00+00:00",
    updatedAt: "2026-12-21T09:00:00+00:00",
  };
}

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

function proforma(code = "PI-000001") {
  return {
    code,
    leadCode: "LD-000001",
    leadName: "Asha Rao",
    quotationCode: "QT-000001",
    customerName: "Rao Clinic",
    customerEmail: "asha@rao.test",
    subject: "MRI service",
    documentType: "Domestic",
    proformaDate: "2026-12-22",
    currency: "INR",
    subtotal: "1000.00",
    taxAmount: "180.00",
    total: "1180.00",
    status: "Issued",
    details: [],
    ownerRef: session.adminEmail,
    ownerName: session.adminName,
    createdAt: "2026-12-22T09:00:00+00:00",
    updatedAt: "2026-12-22T09:00:00+00:00",
  };
}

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
    payment: { status: "Paid", paid: "1180.00", outstanding: "0.00", overdue: false },
    eInvoice: null,
  };
}

function serviceWith(moduleIds: string[]) {
  const workspaceAccess = vi.fn(async (_token: string, moduleId?: string) => {
    if (moduleId && !moduleIds.includes(moduleId)) throw new ForbiddenException();
    return { session, moduleIds, workspace };
  });
  return {
    service: new TenantReportsService({ workspaceAccess } as unknown as TenantAuthService),
    workspaceAccess,
  };
}

describe("tenant reports service", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("loads live leads for the verified tenant and drops recycled rows", async () => {
    rpc.mockResolvedValue({ data: [lead(), lead("LD-000002", true)], error: null });
    const { service, workspaceAccess } = serviceWith(["reports", "leads"]);
    const result = await service.report("token", "leads");
    expect(workspaceAccess).toHaveBeenCalledWith("token", "reports");
    expect(rpc).toHaveBeenCalledWith("tenant_leads_list", { p_tenant_id: session.tenantId });
    expect(rpc.mock.calls.map((call) => call[0])).toEqual(["tenant_leads_list"]);
    expect(result.leads.map((item) => item.code)).toEqual(["LD-000001"]);
    expect(result.quotations).toEqual([]);
    expect(result.currency).toBe("INR");
  });

  it("loads commercial documents for the sales report and ignores a client tenant id", async () => {
    rpc.mockImplementation(async (name: string) => {
      if (name === "tenant_quotations_query") return { data: { total: 1, items: [quotation()] }, error: null };
      if (name === "tenant_proformas_query") return { data: { total: 1, items: [proforma()] }, error: null };
      if (name === "tenant_tax_invoices_query") return { data: { total: 1, items: [taxInvoice()] }, error: null };
      return { data: null, error: { message: "unexpected" } };
    });
    const { service } = serviceWith(["reports", "sales-documents"]);
    const result = await service.report("token", "sales");
    expect(result.quotations[0]?.code).toBe("QT-000001");
    expect(result.proformas[0]?.code).toBe("PI-000001");
    expect(result.taxInvoices[0]?.code).toBe("INV-000001");
    expect(rpc).toHaveBeenCalledWith(
      "tenant_quotations_query",
      expect.objectContaining({ p_tenant_id: session.tenantId, p_filters: { includeDetails: true } }),
    );
    expect(rpc.mock.calls.map((call) => call[0])).not.toContain("tenant_leads_list");
  });

  it("loads payments and invoices for the payment report", async () => {
    rpc.mockImplementation(async (name: string) => {
      if (name === "tenant_payments_list") return { data: [payment()], error: null };
      if (name === "tenant_tax_invoices_query") return { data: { total: 1, items: [taxInvoice()] }, error: null };
      return { data: null, error: { message: "unexpected" } };
    });
    const { service } = serviceWith(["reports", "finance", "sales-documents"]);
    const result = await service.report("token", "payments");
    expect(result.payments[0]?.amount).toBe("500.00");
    expect(result.taxInvoices[0]?.payment.outstanding).toBe("0.00");
  });

  it("skips source modules the company is not granted", async () => {
    const { service } = serviceWith(["reports"]);
    const result = await service.report("token", "payments");
    expect(result.availability).toEqual({ leads: false, payments: false, salesDocuments: false });
    expect(result.payments).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses companies without the reports module before reading data", async () => {
    const { service } = serviceWith(["leads", "finance"]);
    await expect(service.report("token", "leads")).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects an unknown report section", async () => {
    const { service } = serviceWith(["reports"]);
    await expect(service.report("token", "dashboard")).rejects.toBeInstanceOf(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("fails closed when a required live source cannot be read", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    const { service } = serviceWith(["reports", "leads"]);
    await expect(service.report("token", "geography")).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
