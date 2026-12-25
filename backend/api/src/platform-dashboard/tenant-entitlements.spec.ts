import { describe, expect, it } from "vitest";
import {
  liveTenantDefaultAssignment,
  parseTenantEntitlements,
  readEntitlementUpdate,
} from "./tenant-entitlements.js";

describe("tenant entitlements", () => {
  it("keeps the current tenant admin pages as the default grant", () => {
    const defaults = liveTenantDefaultAssignment();
    expect(defaults.moduleIds).toEqual([
      "dashboard",
      "leads",
      "customers",
      "sales-documents",
      "finance",
      "operations",
      "reports",
      "settings",
      "profile",
    ]);
    expect(defaults.featurePaths).toContain("/leads");
    expect(defaults.featurePaths).toContain("/support");
    expect(defaults.featurePaths).not.toContain("/operations/warranty");
  });

  it("rejects unknown modules and keeps required dashboard and profile pages", () => {
    expect(readEntitlementUpdate({ moduleIds: ["leads", "unknown"], featurePaths: ["/leads"] })).toBe(
      "Choose only known workspace modules.",
    );
    expect(
      readEntitlementUpdate({
        moduleIds: ["leads"],
        featurePaths: ["/leads", "/customers/accounts"],
      }),
    ).toMatchObject({
      moduleIds: ["dashboard", "leads", "profile"],
      featurePaths: ["/dashboard", "/leads", "/settings/profile", "/support"],
    });
  });

  it("parses a stored company grant and ignores incomplete payloads", () => {
    expect(
      parseTenantEntitlements({
        tenantId: "ef6bb205-5864-4cce-b33b-edbfcd88ddb3",
        slug: "qa-clinic-1524",
        moduleIds: ["dashboard", "leads", "profile"],
        featurePaths: ["/dashboard", "/leads", "/settings/profile"],
      }),
    ).toMatchObject({ slug: "qa-clinic-1524", moduleIds: ["dashboard", "leads", "profile"] });
    expect(parseTenantEntitlements({ slug: "qa-clinic-1524" })).toBeNull();
  });
});
