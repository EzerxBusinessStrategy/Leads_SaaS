import { describe, expect, it } from "vitest";
import { groups, initialRecords, orchardRecords, settingsCategories, tenants } from "./mock-data";

describe("workspace demo configuration", () => {
  it("keeps the eight primary navigation groups and settings categories", () => {
    expect(groups.map((group) => group.label)).toEqual([
      "Dashboard",
      "Leads",
      "Customers",
      "Sales documents",
      "Finance",
      "Operations",
      "Reports & analytics",
      "Settings",
    ]);
    expect(settingsCategories).toHaveLength(8);
  });

  it("uses unique demo record IDs and only configured tenant modules", () => {
    const ids = initialRecords.map((record) => record.id);
    const validModules = new Set(groups.map((group) => group.id));

    expect(new Set(ids).size).toBe(ids.length);
    expect(initialRecords.every((record) => record.name.trim().length > 0)).toBe(true);
    expect(
      tenants.every((tenant) => tenant.modules.every((module) => validModules.has(module))),
    ).toBe(true);
    expect(new Set(tenants.map((tenant) => tenant.accent)).size).toBeGreaterThan(1);
  });

  it("keeps fictional records in separate tenant datasets", () => {
    const firstTenantIds = new Set(initialRecords.map((record) => record.id));
    const secondTenantNames = new Set(orchardRecords.map((record) => record.name));

    expect(orchardRecords.every((record) => !firstTenantIds.has(record.id))).toBe(true);
    expect(secondTenantNames.has("Northstar Medical")).toBe(false);
    expect(new Set(initialRecords.map((record) => record.name)).has("Cobalt Clinics")).toBe(false);
  });
});
