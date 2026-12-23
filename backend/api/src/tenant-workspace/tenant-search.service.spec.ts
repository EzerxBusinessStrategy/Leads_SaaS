import { BadRequestException, ForbiddenException, ServiceUnavailableException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { TenantSearchService } from "./tenant-search.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};
const workspace = { defaults: { timezone: "Asia/Kolkata", locale: "en-IN", currency: "INR" } };

function serviceWith(moduleIds: string[]) {
  const workspaceAccess = vi.fn(async () => ({ session, moduleIds, workspace }));
  return {
    service: new TenantSearchService({ workspaceAccess } as unknown as TenantAuthService),
    workspaceAccess,
  };
}

describe("tenant search service", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("searches only entitled modules for the verified tenant", async () => {
    rpc.mockImplementation(async (name: string) => {
      if (name === "tenant_leads_list") {
        return {
          data: [
            {
              code: "LD-000001",
              firstName: "Asha",
              lastName: "Rao",
              email: "asha@rao.test",
              phone: "9845011221",
              organization: "Rao Clinic",
              status: "Pending",
              deleted: false,
            },
          ],
          error: null,
        };
      }
      return { data: { items: [] }, error: null };
    });
    const { service, workspaceAccess } = serviceWith(["dashboard", "leads", "settings"]);
    const result = await service.search("token", { q: "rao", tenantId: "other" });
    expect(workspaceAccess).toHaveBeenCalledWith("token");
    expect(rpc).toHaveBeenCalledWith("tenant_leads_list", { p_tenant_id: session.tenantId });
    expect(rpc.mock.calls.map((call) => call[0])).not.toContain("tenant_quotations_query");
    expect(result.results.some((hit) => hit.code === "LD-000001")).toBe(true);
    expect(result.results.some((hit) => hit.href === "/settings/organization")).toBe(false);
  });

  it("includes settings pages when the company has the settings module", async () => {
    const { service } = serviceWith(["dashboard", "settings"]);
    const result = await service.search("token", { q: "organization" });
    expect(result.results[0]).toMatchObject({
      kind: "setting",
      title: "Organization",
      href: "/settings/organization",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects a missing query before reading data", async () => {
    const { service } = serviceWith(["leads"]);
    await expect(service.search("token", {})).rejects.toBeInstanceOf(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("still returns matching pages when record sources fail", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    const { service } = serviceWith(["leads"]);
    const result = await service.search("token", { q: "leads" });
    expect(result.results.some((hit) => hit.href === "/leads")).toBe(true);
  });

  it("fails closed when every entitled record source is unavailable and no pages match", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    const { service } = serviceWith(["leads"]);
    await expect(service.search("token", { q: "zzzx" })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("refuses a blocked workspace before searching", async () => {
    const workspaceAccess = vi.fn(async () => {
      throw new ForbiddenException();
    });
    const service = new TenantSearchService({ workspaceAccess } as unknown as TenantAuthService);
    await expect(service.search("token", { q: "asha" })).rejects.toBeInstanceOf(ForbiddenException);
  });
});
