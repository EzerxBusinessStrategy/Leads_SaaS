import { describe, expect, it } from "vitest";
import {
  parseTenantOptionalFeatures,
  serialsWarrantyFeatureId,
  updateTenantOptionalFeature,
} from "./tenant-optional-features";
import {
  defaultTenantModuleAssignment,
  liveTenantDefaultAssignment,
  parseTenantModuleAccess,
  tenantWorkspaceModules,
} from "./tenant-module-access";

describe("tenant optional feature assignments", () => {
  it("validates assignments and enables or removes Serial & Warranty per tenant", () => {
    const enabled = updateTenantOptionalFeature({}, "aster-health-systems", true);
    expect(enabled).toEqual({ "aster-health-systems": [serialsWarrantyFeatureId] });
    expect(updateTenantOptionalFeature(enabled, "aster-health-systems", false)).toEqual({});
    expect(
      parseTenantOptionalFeatures(
        JSON.stringify({
          "aster-health-systems": [serialsWarrantyFeatureId, "unknown-feature"],
          "bad key": [serialsWarrantyFeatureId],
        }),
      ),
    ).toEqual({ "aster-health-systems": [serialsWarrantyFeatureId] });
  });

  it("starts from each demo workspace's current modules and validates saved module pages", () => {
    const aster = defaultTenantModuleAssignment("aster-health-systems", [serialsWarrantyFeatureId]);
    const orchard = defaultTenantModuleAssignment("orchard-systems");
    expect(aster.moduleIds).toContain("serials-warranty");
    expect(aster.featurePaths).toContain("/operations/warranty");
    expect(orchard.moduleIds).not.toContain("operations");
    expect(
      parseTenantModuleAccess(
        JSON.stringify({
          moduleIds: ["dashboard", "leads", "unknown"],
          featurePaths: ["/dashboard", "/leads", "/operations/warranty", "/unknown"],
        }),
      ),
    ).toEqual({
      moduleIds: ["dashboard", "leads"],
      featurePaths: ["/dashboard", "/leads"],
    });
    const paths = tenantWorkspaceModules.flatMap((module) =>
      module.features.map((feature) => feature.path),
    );
    expect(new Set(paths).size).toBe(paths.length);
  });
});
