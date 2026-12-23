import { describe, expect, it } from "vitest";
import { liveTenantDefaultAssignment } from "@crms/utils";
import { moduleCatalogRows, moduleCategory } from "./module-catalog";

describe("module catalog", () => {
  it("stays empty until a tenant assignment is provided", () => {
    expect(moduleCatalogRows()).toEqual([]);
    expect(moduleCatalogRows(null)).toEqual([]);
  });

  it("builds directory rows from the selected tenant entitlements only", () => {
    const assignment = liveTenantDefaultAssignment();
    const rows = moduleCatalogRows(assignment);
    expect(rows.length).toBe(assignment.moduleIds.length);
    expect(rows.every((row) => assignment.moduleIds.includes(row.id))).toBe(true);
    expect(rows.some((row) => row.key === "dashboard")).toBe(true);
    expect(rows.some((row) => row.key === "leads")).toBe(true);
    expect(rows.every((row) => row.availability === "Granted")).toBe(true);
    expect(moduleCategory("leads")).toBe("CRM");
    expect(moduleCategory("dashboard")).toBe("Core");
  });

  it("lists every subsection inside each granted module section", () => {
    const rows = moduleCatalogRows({
      moduleIds: ["dashboard", "leads"],
      featurePaths: ["/dashboard", "/leads", "/leads/pipeline"],
    });
    expect(rows).toHaveLength(2);
    const leads = rows.find((row) => row.key === "leads");
    expect(leads).toBeDefined();
    expect(leads?.description?.split("\n")).toEqual([
      "All leads",
      "My leads",
      "Follow-ups",
      "Pipeline",
      "Recycle bin",
      "Leads journey",
    ]);
    expect(leads?.pages).toBe("2/6");
  });
});
