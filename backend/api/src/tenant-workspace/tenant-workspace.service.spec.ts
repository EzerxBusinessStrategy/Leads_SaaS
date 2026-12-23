import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { TenantWorkspaceService } from "./tenant-workspace.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};

function lead(code = "LD-000001") {
  return {
    code,
    firstName: "Asha",
    lastName: "Rao",
    email: "",
    phone: "",
    organization: "",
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
    createdAt: "2026-12-21T09:00:00+00:00",
    updatedAt: "2026-12-21T09:00:00+00:00",
  };
}

function serviceWith(moduleIds: string[]) {
  const workspaceAccess = vi.fn(async (_token: string, moduleId?: string) => {
    if (moduleId && !moduleIds.includes(moduleId)) throw new ForbiddenException();
    return { session, moduleIds };
  });
  const service = new TenantWorkspaceService({ workspaceAccess } as unknown as TenantAuthService);
  return { service, workspaceAccess };
}

beforeEach(() => {
  rpc.mockReset();
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "service-key";
});

describe("tenant workspace service", () => {
  it("always scopes lead writes to the verified session tenant and administrator", async () => {
    rpc.mockResolvedValue({ data: lead(), error: null });
    const { service } = serviceWith(["dashboard", "leads"]);
    await service.createLead("token", {
      firstName: "Asha",
      lastName: "Rao",
      tenantId: "22222222-2222-4222-8222-222222222222",
      ownerRef: "attacker@other.test",
    });
    expect(rpc).toHaveBeenCalledWith("tenant_lead_create", {
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
      p_lead: expect.not.objectContaining({ tenantId: expect.anything() }),
    });
  });

  it("denies lead access before touching the database when the module is not granted", async () => {
    const { service } = serviceWith(["dashboard"]);
    await expect(service.listLeads("token")).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.createLead("token", { firstName: "A" })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.listPayments("token")).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects invalid input without a database call", async () => {
    const { service } = serviceWith(["leads", "finance"]);
    await expect(service.createLead("token", { email: "x@y.co" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateLead("token", "LD-000001", {})).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateLead("token", "../etc", { status: "Qualified" })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.updatePayment("token", "PAY-000001", { amount: "5" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns not found when the lead belongs to a different tenant", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const { service } = serviceWith(["leads"]);
    await expect(service.updateLead("token", "LD-000099", { status: "Qualified" })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(rpc).toHaveBeenCalledWith("tenant_lead_update", {
      p_tenant_id: session.tenantId,
      p_code: "LD-000099",
      p_patch: { status: "Qualified" },
    });
  });

  it("limits dashboard sections to the modules granted to the tenant", async () => {
    rpc.mockResolvedValue({
      data: {
        timezone: "Asia/Kolkata",
        today: "2026-12-21",
        generatedAt: "2026-12-21T09:00:00+00:00",
        totalLeads: 2,
        matchingLeads: 1,
        openOpportunities: 1,
        convertedLeads: 0,
        conversionRate: 0,
        pipelineValue: "1500.00",
        filterOptions: { owners: [{ ref: session.adminEmail, name: "Owner" }], statuses: ["Pending"], sources: [] },
        stages: [{ status: "Pending", count: 1, value: "1500.00" }],
        followUps: { total: 0, overdue: 0, today: 0, upcoming: 0, mine: [], team: [] },
        recent: [lead()],
        paymentsReceived: null,
      },
      error: null,
    });
    const { service } = serviceWith(["dashboard", "leads"]);
    const summary = await service.dashboard("token", { status: "Pending", timezone: "Asia/Kolkata" });
    expect(summary.paymentsReceived).toBeNull();
    expect(summary.pipelineValue).toBe("1500.00");
    expect(rpc).toHaveBeenCalledWith("tenant_dashboard_summary", {
      p_tenant_id: session.tenantId,
      p_filters: { status: "Pending", timezone: "Asia/Kolkata" },
      p_viewer_ref: session.adminEmail,
      p_include_leads: true,
      p_include_payments: false,
      p_include_team: true,
    });
  });

  it("maps database constraint failures to a client error", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "check" } });
    const { service } = serviceWith(["leads"]);
    await expect(service.updateLead("token", "LD-000001", { firstName: "" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
