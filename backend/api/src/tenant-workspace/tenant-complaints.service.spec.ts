import { NotFoundException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { TenantComplaintsService } from "./tenant-complaints.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  slug: "north-clinic",
  adminName: "Ada North",
  adminEmail: "ada@north.example",
};

describe("tenant complaints service", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.test";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("lists complaints for the verified tenant and returns that company's intake path", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          id: "CMP-000001",
          subject: "Delayed delivery",
          description: "The scanner has not arrived.",
          category: "Delivery",
          status: "open",
          complainantName: "Asha Nair",
          complainantEmail: "asha@lead.test",
          complainantPhone: "",
          leadCode: "LD-000002",
          leadName: "Asha Nair",
          assignee: "Unassigned",
          resolutionNote: "",
          createdAt: "2026-12-29T00:00:00Z",
          updatedAt: "2026-12-29T00:00:00Z",
        },
      ],
      error: null,
    });
    const service = new TenantComplaintsService({
      workspaceAccess: async () => ({ session, moduleIds: ["profile"], workspace: {} }),
    } as unknown as TenantAuthService);
    await expect(service.list("token")).resolves.toMatchObject({
      intakePath: "/raise-complaint/north-clinic",
      complaints: [{ id: "CMP-000001" }],
    });
    expect(rpc).toHaveBeenCalledWith("tenant_complaints_list", { p_tenant_id: session.tenantId });
  });

  it("hides a public company when the slug is unknown", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const service = new TenantComplaintsService({} as TenantAuthService);
    await expect(service.publicCompany("missing-clinic")).rejects.toBeInstanceOf(NotFoundException);
  });
});
