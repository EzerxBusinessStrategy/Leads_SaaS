import { ForbiddenException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TenantAuthService } from "./tenant-auth.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const tenantId = "6f1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f50";

const session = {
  tenantId,
  tenantName: "North Clinic",
  slug: "north-clinic",
  planName: "Growth",
  status: "active",
  adminId: "7a1c0c3e-6a1a-4f3e-9c1a-0b1c2d3e4f51",
  adminName: "Ada North",
  adminEmail: "ada@north.example",
  mustChangePassword: false,
};

const fullState = {
  status: "active",
  access: "full",
  expired: false,
  writeAllowed: true,
  usageRestricted: false,
  usageDetail: null,
  planName: "Growth",
  renewalAt: "2027-01-14T00:00:00+00:00",
  graceEndsAt: "2027-01-21T00:00:00+00:00",
  daysToRenewal: 23,
  reminder: false,
  support: { productName: "CRMS", email: "", phone: "", website: "" },
  defaults: { locale: "en-IN", timezone: "Asia/Kolkata", currency: "INR" },
};

const entitlements = {
  tenantId,
  slug: "north-clinic",
  moduleIds: ["leads", "finance"],
  featurePaths: ["/leads"],
};

function respond(state: unknown) {
  rpc.mockImplementation((name: string) => {
    switch (name) {
      case "tenant_admin_session_from_access":
        return Promise.resolve({ data: session, error: null });
      case "platform_record_tenant_api_request":
        return Promise.resolve({ data: null, error: null });
      case "tenant_workspace_state":
        return Promise.resolve({ data: state, error: null });
      case "platform_get_tenant_entitlements":
        return Promise.resolve({ data: entitlements, error: null });
      default:
        return Promise.resolve({ data: null, error: { message: `unexpected ${name}` } });
    }
  });
}

describe("workspace access follows the platform billing and usage policy", () => {
  let service: TenantAuthService;

  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.test";
    process.env.SUPABASE_SECRET_KEY = "service-key";
    service = new TenantAuthService();
  });

  it("allows reads and writes for an active workspace", async () => {
    respond(fullState);
    const access = await service.workspaceAccess("token", "leads");
    expect(access.moduleIds).toEqual(expect.arrayContaining(["leads", "finance"]));
    await expect(service.workspaceAccess("token", "leads", "write")).resolves.toBeDefined();
  });

  it("keeps a read-only workspace readable and refuses writes", async () => {
    respond({ ...fullState, status: "suspended", access: "read_only", expired: true, writeAllowed: false });
    await expect(service.workspaceAccess("token", "leads", "read")).resolves.toBeDefined();
    await expect(service.workspaceAccess("token", "leads", "write")).rejects.toThrow(/read-only/);
  });

  it("refuses every request for a blocked workspace", async () => {
    respond({ ...fullState, status: "suspended", access: "blocked", expired: true, writeAllowed: false });
    await expect(service.workspaceAccess("token", "leads", "read")).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.workspaceAccess("token", "leads", "write")).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("pauses writes when a usage limit restricts the workspace", async () => {
    respond({ ...fullState, writeAllowed: false, usageRestricted: true, usageDetail: "Exceeded email" });
    await expect(service.workspaceAccess("token", "finance", "read")).resolves.toBeDefined();
    await expect(service.workspaceAccess("token", "finance", "write")).rejects.toThrow(/usage limit/);
  });

  it("fails closed when the workspace state cannot be read", async () => {
    respond({ status: "active" });
    await expect(service.workspaceAccess("token", "leads")).rejects.toThrow(/unavailable/);
  });

  it("still enforces module entitlements after the policy check passes", async () => {
    respond(fullState);
    await expect(service.workspaceAccess("token", "reports")).rejects.toThrow(/not available/);
  });

  it("refuses a module the employee was not granted", async () => {
    rpc.mockImplementation((name: string) => {
      switch (name) {
        case "tenant_admin_session_from_access":
          return Promise.resolve({
            data: { ...session, role: "employee", featurePaths: ["/dashboard", "/leads"] },
            error: null,
          });
        case "platform_record_tenant_api_request":
          return Promise.resolve({ data: null, error: null });
        case "tenant_workspace_state":
          return Promise.resolve({ data: fullState, error: null });
        case "platform_get_tenant_entitlements":
          return Promise.resolve({ data: entitlements, error: null });
        default:
          return Promise.resolve({ data: null, error: { message: `unexpected ${name}` } });
      }
    });
    await expect(service.workspaceAccess("token", "leads")).resolves.toBeDefined();
    await expect(service.workspaceAccess("token", "finance")).rejects.toThrow(/not available/);
  });

  it("returns the workspace policy state with the signed-in account", async () => {
    respond({ ...fullState, reminder: true, daysToRenewal: 5 });
    const me = await service.me("token");
    expect(me.workspace).toMatchObject({ reminder: true, daysToRenewal: 5, access: "full" });
    expect(me.workspace.defaults.currency).toBe("INR");
  });
});
