import { describe, expect, it } from "vitest";
import { tenantWorkspaceModules } from "@crms/utils";
import { groups, initialRecords, orchardRecords, settingsCategories, tenants } from "./mock-data";
import {
  defaultWorkspaceConfiguration,
  parseWorkspaceConfiguration,
  tenantConfigId,
} from "./demo-tenant-config";

describe("workspace demo configuration", () => {
  it("keeps the workspace navigation groups and settings categories", () => {
    expect(groups.map((group) => group.label)).toEqual([
      "Dashboard",
      "Leads",
      "Leads journey",
      "Documents",
      "E-Invoice",
      "E-Waybill",
      "Tax invoice",
      "Operations",
      "Analysis",
      "Admin",
      "Customers",
      "Finance",
      "Settings",
    ]);
    expect(settingsCategories).toHaveLength(6);
  });

  it("migrates the previous accent and font appearance settings", () => {
    const tenant = tenants.find((item) => item.name === "Aster Health Systems")!;
    const appearance = parseWorkspaceConfiguration(
      JSON.stringify({
        [tenantConfigId(tenant)]: {
          appearance: { accent: "#6543A5", font: "georgia" },
        },
      }),
    )[tenantConfigId(tenant)]!.appearance;

    expect(appearance.primaryColor).toBe("#6543A5");
    expect(appearance.accentColor).toBe("#6543A5");
    expect(appearance.fontFamily).toBe("Georgia");
  });

  it("uses unique demo record IDs and only configured tenant modules", () => {
    const ids = initialRecords.map((record) => record.id);
    const validModules = new Set(tenantWorkspaceModules.map((module) => module.id));

    expect(new Set(ids).size).toBe(ids.length);
    expect(initialRecords.every((record) => record.name.trim().length > 0)).toBe(true);
    expect(
      tenants.every((tenant) => tenant.modules.every((module) => validModules.has(module))),
    ).toBe(true);
    expect(new Set(tenants.map((tenant) => tenant.accent)).size).toBeGreaterThan(1);
    expect(new Set(tenants.map((tenant) => tenant.slug)).size).toBe(tenants.length);
    expect(tenants.slice(0, 2).map(({ name, slug }) => [name, slug])).toEqual([
      ["Aster Health Systems", "aster-health-systems"],
      ["Orchard Systems", "orchard-systems"],
    ]);
  });

  it("preserves user page grants for modules enabled by Super Admin", () => {
    const tenant = tenants.find((item) => item.name === "Terra Instruments")!;
    const tenantId = tenantConfigId(tenant);
    const defaults = defaultWorkspaceConfiguration();
    const stored = {
      ...defaults,
      [tenantId]: {
        ...defaults[tenantId]!,
        users: [
          {
            id: "demo-user",
            name: "Demo User",
            email: "user@example.test",
            modules: ["dashboard", "operations"],
            featurePaths: ["/operations/order-tracking"],
          },
        ],
      },
    };

    expect(
      parseWorkspaceConfiguration(JSON.stringify(stored))[tenantId]!.users[0]!.modules,
    ).toContain("operations");
    expect(
      parseWorkspaceConfiguration(JSON.stringify(stored))[tenantId]!.users[0]!.featurePaths,
    ).toContain("/operations/order-tracking");
  });

  it("starts each tenant workspace without seeded records", () => {
    expect(initialRecords).toEqual([]);
    expect(orchardRecords).toEqual([]);
  });

  it("keeps Super Admin feature paths aligned with workspace navigation", () => {
    const navigationPaths = new Set(
      groups.flatMap((group) =>
        group.items.flatMap((item) => (item.children ? item.children.map((child) => child.path) : [item.path])),
      ),
    );
    const assignedPaths = new Set(
      tenantWorkspaceModules.flatMap((module) => module.features.map((feature) => feature.path)),
    );
    assignedPaths.delete("/support");
    expect([...assignedPaths].sort()).toEqual([...navigationPaths].sort());
  });
});
