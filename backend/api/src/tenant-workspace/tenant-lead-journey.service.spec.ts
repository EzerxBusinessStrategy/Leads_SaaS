import { ForbiddenException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { parseLeadJourney } from "./lead-journey-records.js";
import { TenantLeadJourneyService } from "./tenant-lead-journey.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};
const workspace = { defaults: { timezone: "Asia/Kolkata", locale: "en-IN", currency: "INR" } };

const lead = {
  code: "LD-000001",
  firstName: "Asha",
  lastName: "Rao",
  email: "asha@rao.test",
  phone: "",
  organization: "Rao Clinic",
  purpose: "",
  requestFor: "",
  address: "",
  countryIso: "IN",
  origin: "Manual entry",
  leadDirection: "Inbound",
  whatsappStatus: "Not sent",
  status: "Pending",
  ownerRef: session.adminEmail,
  ownerName: session.adminName,
  amount: "0.00",
  followUp: null,
  journeyArchivedAt: null,
  deleted: false,
  createdAt: "2026-12-20T09:00:00+00:00",
  updatedAt: "2026-12-20T09:00:00+00:00",
};

function event(kind: string, code: string, extra: Record<string, unknown> = {}) {
  return {
    kind,
    code,
    title: "Rao Clinic",
    status: "Draft",
    at: "2026-12-21T09:00:00+00:00",
    amount: null,
    currency: null,
    ownerName: "Owner",
    facts: [{ label: "Customer", value: "Rao Clinic" }],
    refs: [],
    payment: null,
    ...extra,
  };
}

function journey(overrides: Record<string, unknown> = {}) {
  return {
    lead,
    today: "2026-12-22",
    generatedAt: "2026-12-22T09:00:00+00:00",
    access: { documents: true, operations: true, payments: true },
    counts: { outreach: 0, quotations: 1, proformas: 0, taxInvoices: 1, issuedTaxInvoices: 1, payments: 0, eInvoices: 0, eWaybills: 0, challans: 0, orders: 0 },
    money: { currency: "INR", invoiced: "1180.00", received: "0.00", outstanding: "1180.00", overdue: "0.00", overdueCount: 0 },
    truncated: false,
    events: [
      event("lead", "LD-000001", { status: "Pending" }),
      event("quotation", "QT-000001"),
      event("tax_invoice", "INV-000001", {
        status: "Issued",
        amount: "1180.00",
        currency: "INR",
        payment: { status: "Unpaid", paid: "0.00", outstanding: "1180.00", overdue: false },
      }),
    ],
    ...overrides,
  };
}

function serviceWith(moduleIds: string[]) {
  const workspaceAccess = vi.fn(async (_token: string, moduleId?: string) => {
    if (moduleId && !moduleIds.includes(moduleId)) throw new ForbiddenException();
    return { session, moduleIds, workspace };
  });
  return { service: new TenantLeadJourneyService({ workspaceAccess } as unknown as TenantAuthService), workspaceAccess };
}

describe("tenant lead journey service", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("loads the journey for the verified tenant and includes only the modules the company has", async () => {
    rpc.mockResolvedValue({ data: journey(), error: null });
    const { service, workspaceAccess } = serviceWith(["leads", "sales-documents"]);
    const result = await service.get("token", "LD-000001");
    expect(workspaceAccess).toHaveBeenCalledWith("token", "leads");
    expect(rpc).toHaveBeenCalledWith("tenant_lead_journey", {
      p_tenant_id: session.tenantId,
      p_lead_code: "LD-000001",
      p_timezone: "Asia/Kolkata",
      p_include_documents: true,
      p_include_operations: false,
      p_include_payments: false,
    });
    expect(result.events).toHaveLength(3);
    expect(result.defaultCurrency).toBe("INR");
  });

  it("refuses tenants without the leads module before touching the database", async () => {
    const { service } = serviceWith(["sales-documents"]);
    await expect(service.get("token", "LD-000001")).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns not found for malformed codes and for leads of other tenants or deleted leads", async () => {
    const { service } = serviceWith(["leads"]);
    await expect(service.get("token", "not-a-code")).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.get("token", "LD-1; drop")).rejects.toBeInstanceOf(NotFoundException);
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(service.get("token", "LD-000009")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("treats database errors and malformed rows as unavailable", async () => {
    const { service } = serviceWith(["leads"]);
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    await expect(service.get("token", "LD-000001")).rejects.toBeInstanceOf(ServiceUnavailableException);
    rpc.mockResolvedValue({ data: journey({ events: [event("mystery", "X-1")] }), error: null });
    await expect(service.get("token", "LD-000001")).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe("lead journey parser", () => {
  it("accepts a full journey and keeps the payment state of invoices", () => {
    const parsed = parseLeadJourney(journey());
    expect(parsed?.events.map((item) => item.kind)).toEqual(["lead", "quotation", "tax_invoice"]);
    expect(parsed?.events[2]?.payment).toMatchObject({ status: "Unpaid", overdue: false });
    expect(parsed?.money?.invoiced).toBe("1180.00");
  });

  it("accepts a journey without money and with references", () => {
    const parsed = parseLeadJourney(
      journey({
        money: null,
        events: [event("e_invoice", "EI-000001", { refs: [{ kind: "tax_invoice", code: "INV-000001" }] })],
      }),
    );
    expect(parsed?.money).toBeNull();
    expect(parsed?.events[0]?.refs).toEqual([{ kind: "tax_invoice", code: "INV-000001" }]);
  });

  it("accepts delivery challan events that reference their tax invoice and counts them", () => {
    const parsed = parseLeadJourney(
      journey({
        counts: { outreach: 0, quotations: 0, proformas: 0, taxInvoices: 1, issuedTaxInvoices: 1, payments: 0, eInvoices: 0, eWaybills: 0, challans: 2, orders: 0 },
        events: [
          event("challan", "DC-000001", {
            status: "Cancelled",
            facts: [{ label: "Goods", value: "Dental Chair x 2" }],
            refs: [{ kind: "tax_invoice", code: "INV-000001" }],
          }),
        ],
      }),
    );
    expect(parsed?.counts.challans).toBe(2);
    expect(parsed?.events[0]).toMatchObject({ kind: "challan", status: "Cancelled", amount: null });
    expect(parsed?.events[0]?.refs).toEqual([{ kind: "tax_invoice", code: "INV-000001" }]);
  });

  it("accepts order events that reference their tax invoice and counts them", () => {
    const parsed = parseLeadJourney(
      journey({
        counts: { outreach: 0, quotations: 0, proformas: 0, taxInvoices: 1, issuedTaxInvoices: 1, payments: 0, eInvoices: 0, eWaybills: 0, challans: 0, orders: 1 },
        events: [
          event("order", "OT-000001", {
            status: "In Progress",
            facts: [{ label: "Progress", value: "40%" }],
            refs: [{ kind: "tax_invoice", code: "INV-000001" }],
          }),
        ],
      }),
    );
    expect(parsed?.counts.orders).toBe(1);
    expect(parsed?.events[0]).toMatchObject({ kind: "order", status: "In Progress", amount: null });
  });

  it("rejects a journey without the orders count", () => {
    expect(
      parseLeadJourney(
        journey({
          counts: { outreach: 0, quotations: 1, proformas: 0, taxInvoices: 1, issuedTaxInvoices: 1, payments: 0, eInvoices: 0, eWaybills: 0, challans: 0 },
        }),
      ),
    ).toBeNull();
  });

  it.each([
    ["a missing challans count", { counts: { outreach: 0, quotations: 1, proformas: 0, taxInvoices: 1, issuedTaxInvoices: 1, payments: 0, eInvoices: 0, eWaybills: 0 } }],
    ["an unknown event kind", { events: [event("mystery", "X-1")] }],
    ["a bad reference kind", { events: [event("proforma", "PI-000001", { refs: [{ kind: "lead", code: "LD-000001" }] })] }],
    ["a missing payment object field", { events: [event("tax_invoice", "INV-000001", { payment: { status: "Paid" } })] }],
    ["bad counts", { counts: { outreach: "1" } }],
    ["a missing truncated flag", { truncated: undefined }],
  ])("rejects %s", (_label, patch) => {
    expect(parseLeadJourney(journey(patch))).toBeNull();
  });
});