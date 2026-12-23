import { BadRequestException, ForbiddenException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantAuthService } from "../tenant-auth/tenant-auth.service.js";
import { TenantOutreachService } from "./tenant-outreach.service.js";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const session = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  adminEmail: "owner@clinic.test",
  adminName: "Owner",
};
const workspace = { defaults: { timezone: "Asia/Kolkata", locale: "en-IN", currency: "INR" } };

function outreach(code = "OUT-000001") {
  return {
    code,
    leadCode: "LD-000001",
    leadName: "Asha Rao",
    date: "2026-12-22",
    subject: "Introduction",
    salutation: "Dear",
    recipientName: "Asha Rao",
    organization: "Rao Clinic",
    email: "asha@rao.test",
    mobile: "",
    contactPerson: "",
    message: "Hello",
    signature: "Team",
    sectionHeading: "Commercial details",
    priceLabel: "Product price",
    priceSuffix: "",
    currency: "INR",
    amount: "1500.00",
    includesHeading: "Included items",
    includesItems: "",
    internalNotes: "",
    documents: [],
    status: "Draft",
    ownerRef: session.adminEmail,
    ownerName: session.adminName,
    createdAt: "2026-12-22T09:00:00+00:00",
    updatedAt: "2026-12-22T09:00:00+00:00",
  };
}

function serviceWith(moduleIds: string[]) {
  const workspaceAccess = vi.fn(async (_token: string, moduleId?: string) => {
    if (moduleId && !moduleIds.includes(moduleId)) throw new ForbiddenException();
    return { session, moduleIds, workspace };
  });
  return { service: new TenantOutreachService({ workspaceAccess } as unknown as TenantAuthService), workspaceAccess };
}

const body = { recipientName: "Asha Rao", date: "2026-12-22", leadCode: "LD-000001" };

describe("tenant sales outreach service", () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "service-key";
  });

  it("lists outreach for the verified tenant only", async () => {
    rpc.mockResolvedValue({ data: { total: 1, items: [outreach()] }, error: null });
    const { service, workspaceAccess } = serviceWith(["sales-documents"]);
    const page = await service.list("token", { search: "asha", limit: "10", tenantId: "other" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "sales-documents");
    expect(page).toMatchObject({ total: 1, limit: 10, offset: 0 });
    expect(rpc).toHaveBeenCalledWith("tenant_outreach_query", {
      p_tenant_id: session.tenantId,
      p_filters: { search: "asha" },
      p_limit: 10,
      p_offset: 0,
    });
  });

  it("refuses tenants without the sales documents module", async () => {
    const { service } = serviceWith([]);
    await expect(service.list("token", {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ForbiddenException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("creates with the owner from the session and ignores client tenant or owner", async () => {
    rpc.mockResolvedValue({ data: outreach(), error: null });
    const { service, workspaceAccess } = serviceWith(["sales-documents"]);
    await service.create("token", { ...body, tenantId: "other", ownerRef: "x@y.test" });
    expect(workspaceAccess).toHaveBeenCalledWith("token", "sales-documents", "write");
    const args = rpc.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(args).toMatchObject({
      p_tenant_id: session.tenantId,
      p_owner_ref: session.adminEmail,
      p_owner_name: session.adminName,
    });
    expect(JSON.stringify(args.p_outreach)).not.toContain("other");
  });

  it("rejects invalid input before reaching the database", async () => {
    const { service } = serviceWith(["sales-documents"]);
    await expect(service.create("token", { date: "2026-12-22" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create("token", { recipientName: "Asha Rao", date: "2026-12-22" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps known database failures to client errors", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "outreach_locked" } });
    const { service } = serviceWith(["sales-documents"]);
    await expect(service.update("token", "OUT-000001", body)).rejects.toBeInstanceOf(BadRequestException);
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    await expect(service.create("token", body)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("returns not found for unknown or malformed codes", async () => {
    const { service } = serviceWith(["sales-documents"]);
    await expect(service.update("token", "not-a-code", body)).rejects.toBeInstanceOf(NotFoundException);
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(service.update("token", "OUT-000009", body)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.setStatus("token", "OUT-000009", { status: "Sent" })).rejects.toBeInstanceOf(NotFoundException);
  });

  it("marks an outreach as sent", async () => {
    rpc.mockResolvedValue({ data: { ...outreach(), status: "Sent" }, error: null });
    const { service } = serviceWith(["sales-documents"]);
    await expect(service.setStatus("token", "OUT-000001", { status: "Sent" })).resolves.toMatchObject({ status: "Sent" });
    await expect(service.setStatus("token", "OUT-000001", { status: "Draft" })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("reads and saves settings for the verified tenant", async () => {
    const stored = {
      headerImage: "",
      footerImage: "",
      defaults: { signature: "Team" },
      documents: [],
      updatedAt: null,
    };
    rpc.mockResolvedValue({ data: stored, error: null });
    const { service } = serviceWith(["sales-documents"]);
    await expect(service.settings("token")).resolves.toEqual(stored);
    await service.saveSettings("token", { defaults: { signature: "Team" } });
    expect(rpc).toHaveBeenLastCalledWith("tenant_outreach_settings_save", {
      p_tenant_id: session.tenantId,
      p_actor: session.adminEmail,
      p_settings: { defaults: expect.objectContaining({ signature: "Team" }) },
    });
    await expect(service.saveSettings("token", {})).rejects.toBeInstanceOf(BadRequestException);
  });
});