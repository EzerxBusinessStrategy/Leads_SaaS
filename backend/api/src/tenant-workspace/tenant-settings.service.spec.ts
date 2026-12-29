import { describe, expect, it, vi, beforeEach } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { defaultWorkspaceAppearance } from "./appearance-input.js";
import { TenantSettingsService } from "./tenant-settings.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  tenantName: "North Clinic",
  adminName: "Ada North",
  adminEmail: "ada@north.example",
};

describe("tenant settings service", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.test";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("loads appearance for the verified tenant", async () => {
    rpc.mockResolvedValue({
      data: {
        appearance: defaultWorkspaceAppearance("North Clinic"),
        assets: { logo: false, favicon: false, background: false },
        version: 1,
        updatedAt: "2026-12-29T00:00:00Z",
      },
      error: null,
    });
    const service = new TenantSettingsService({
      workspaceAccess: async () => ({ session }),
    } as unknown as TenantAuthService);
    await expect(service.getAppearance("token")).resolves.toMatchObject({
      appearance: { workspaceDisplayName: "North Clinic" },
      persisted: true,
    });
    expect(rpc).toHaveBeenCalledWith("tenant_workspace_appearance_get", { p_tenant_id: session.tenantId });
  });

  it("saves lead stages with the session tenant id", async () => {
    rpc.mockResolvedValue({
      data: { stages: ["Pending", "Qualified"], version: 1, updatedAt: "2026-12-29T00:00:00Z" },
      error: null,
    });
    const service = new TenantSettingsService({
      requireCompanyAdmin: async () => ({ session }),
      recordCompanyAudit: async () => undefined,
    } as unknown as TenantAuthService);
    await expect(service.saveLeadPipeline("token", { stages: ["Pending", "Qualified"] })).resolves.toMatchObject({
      stages: ["Pending", "Qualified"],
    });
    expect(rpc).toHaveBeenCalledWith("tenant_lead_pipeline_save", {
      p_tenant_id: session.tenantId,
      p_stages: ["Pending", "Qualified"],
      p_updated_by: session.adminEmail,
    });
  });
});
