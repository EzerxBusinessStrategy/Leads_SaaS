import { describe, expect, it } from "vitest";
import {
  createTenantPreviewRow,
  createTenantTemporaryPassword,
  parseTenantPreviewRows,
  tenantTemporaryPasswordError,
  tenantWorkspaceSlug,
} from "./tenant-preview";

describe("tenant preview rows", () => {
  it("creates a browser preview row from the company and owner details", () => {
    const row = createTenantPreviewRow(
      {
        company: "  Northstar Medical  ",
        owner: "  Nina Kapoor  ",
        email: "  NINA@EXAMPLE.TEST  ",
        mobile: "9876543210",
        plan: "Growth",
        industry: "Healthcare services",
        temporaryPassword: "TempPassw0rd!",
      },
      "tenant_preview_1",
      "northstar-medical",
      "30 Nov 2026",
    );
    expect(row).toMatchObject({
      id: "tenant_preview_1",
      company: "Northstar Medical",
      tenant: "tenant_preview_1",
      slug: "northstar-medical",
      owner: "Nina Kapoor",
      email: "nina@example.test",
      plan: "Growth",
      status: "Preview only",
    });
  });

  it("restores valid preview rows and ignores invalid records", () => {
    const valid = createTenantPreviewRow(
      {
        company: "Northstar Medical",
        owner: "Nina Kapoor",
        email: "nina@example.test",
        mobile: "9876543210",
        plan: "Growth",
        industry: "Healthcare services",
        temporaryPassword: "TempPassw0rd!",
      },
      "tenant_preview_1",
      "northstar-medical",
      "30 Nov 2026",
    );
    expect(parseTenantPreviewRows(JSON.stringify([valid, { ...valid, id: "tnt_live_1" }]))).toEqual(
      [valid],
    );
    expect(parseTenantPreviewRows("not-json")).toEqual([]);
  });

  it("makes a workspace slug from a company name", () => {
    expect(tenantWorkspaceSlug("  Café Northstar & Co.  ")).toBe("cafe-northstar-co");
  });

  it("generates a temporary password and rejects a short one", () => {
    expect(createTenantTemporaryPassword()).toHaveLength(16);
    expect(tenantTemporaryPasswordError("short")).toBe("Enter a temporary password of at least 12 characters.");
    expect(tenantTemporaryPasswordError("TempPassw0rd!")).toBe("");
  });
});
