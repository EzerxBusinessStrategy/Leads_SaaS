import { ForbiddenException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { TenantAdminService } from "./tenant-admin.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
  role: "company_admin" as const,
};

function serviceWith(role: "company_admin" | "employee") {
  const requireCompanyAdmin = vi.fn(async () => {
    if (role !== "company_admin") throw new ForbiddenException("Only the company administrator can manage this.");
    return { session: { ...session, role }, moduleIds: ["settings"], workspace: {} };
  });
  const workspaceAccess = vi.fn(async () => ({
    session: { ...session, role },
    moduleIds: ["dashboard"],
    workspace: {},
  }));
  const entitlements = vi.fn(async () => ({
    tenantId: session.tenantId,
    slug: "clinic",
    moduleIds: ["dashboard", "leads", "profile"],
    featurePaths: ["/dashboard", "/leads", "/settings/profile", "/support", "/complaints"],
  }));
  const recordCompanyAudit = vi.fn(async () => undefined);
  return {
    service: new TenantAdminService({
      requireCompanyAdmin,
      workspaceAccess,
      entitlements,
      recordCompanyAudit,
    } as unknown as TenantAuthService),
    requireCompanyAdmin,
  };
}

describe("tenant admin users, logs, and signatures", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.test";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("refuses employee access to the company user list", async () => {
    const { service } = serviceWith("employee");
    await expect(service.listUsers("token")).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("creates an employee without returning the password", async () => {
    const { service } = serviceWith("company_admin");
    rpc.mockResolvedValue({
      data: {
        id: "22222222-2222-4222-8222-222222222222",
        name: "Mira Patel",
        email: "mira@clinic.test",
        role: "employee",
        featurePaths: ["/dashboard", "/leads"],
      },
      error: null,
    });
    const result = await service.createUser("token", {
      name: "Mira Patel",
      email: "mira@clinic.test",
      password: "correct-horse-battery",
      featurePaths: ["/leads"],
    });
    expect(result.user.email).toBe("mira@clinic.test");
    expect(JSON.stringify(result)).not.toContain("correct-horse-battery");
    expect(rpc).toHaveBeenCalledWith(
      "tenant_user_create",
      expect.objectContaining({
        p_tenant_id: session.tenantId,
        p_email: "mira@clinic.test",
      }),
    );
    const payload = rpc.mock.calls[0]?.[1] as { p_password_hash?: string };
    expect(payload.p_password_hash?.startsWith("scrypt$")).toBe(true);
  });

  it("refuses employee access to company activity logs", async () => {
    const { service } = serviceWith("employee");
    await expect(service.listLogs("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses employee access to company API logs", async () => {
    const { service } = serviceWith("employee");
    await expect(service.listApiLogs("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("lists company API logs with the verified tenant and requested filters", async () => {
    const { service } = serviceWith("company_admin");
    rpc.mockResolvedValue({
      data: {
        events: [
          {
            id: "55555555-5555-4555-8555-555555555555",
            occurredAt: "2026-12-29T04:00:00.000Z",
            actor: "Owner",
            method: "GET",
            path: "/api/v1/tenant/leads",
            statusCode: 403,
            durationMs: 18,
          },
        ],
        total: 1,
        limit: 25,
        offset: 0,
        actors: ["Owner"],
        methods: ["GET"],
      },
      error: null,
    });
    await expect(service.listApiLogs("token", { status: "error", limit: "25", offset: "0" })).resolves.toMatchObject({
      total: 1,
      events: [{ path: "/api/v1/tenant/leads", statusCode: 403 }],
    });
    expect(rpc).toHaveBeenCalledWith(
      "tenant_api_request_log_list",
      expect.objectContaining({
        p_tenant_id: session.tenantId,
        p_status: "error",
        p_limit: 25,
        p_offset: 0,
      }),
    );
  });

  it("lists company logs with the verified tenant and requested filters", async () => {
    const { service } = serviceWith("company_admin");
    rpc.mockResolvedValue({
      data: {
        events: [
          {
            id: "44444444-4444-4444-8444-444444444444",
            occurredAt: "2026-12-29T04:00:00.000Z",
            actor: "Owner",
            action: "Workspace user created",
            target: "mira@clinic.test",
            detail: "Owner created Mira Patel.",
          },
        ],
        total: 1,
        limit: 25,
        offset: 0,
        actors: ["Owner"],
        actions: ["Workspace user created"],
      },
      error: null,
    });
    await expect(
      service.listLogs("token", { module: "Admin", q: "Mira", limit: "25", offset: "0" }),
    ).resolves.toMatchObject({
      total: 1,
      events: [{ actor: "Owner", module: "Admin" }],
    });
    expect(rpc).toHaveBeenCalledWith(
      "tenant_activity_list",
      expect.objectContaining({
        p_tenant_id: session.tenantId,
        p_module: "Admin",
        p_search: "Mira",
        p_limit: 25,
        p_offset: 0,
      }),
    );
  });

  it("lets a signed-in employee read company signature stamps", async () => {
    const { service } = serviceWith("employee");
    rpc.mockResolvedValue({
      data: {
        stamps: [
          {
            id: "33333333-3333-4333-8333-333333333333",
            label: "Director",
            fileName: "stamp.png",
            isDefault: true,
            preview: "data:image/png;base64,aaa",
          },
        ],
      },
      error: null,
    });
    await expect(service.listSignatures("token")).resolves.toMatchObject({
      stamps: [{ label: "Director", isDefault: true }],
    });
  });
});
