import {
  tenantWorkspaceModules,
  type TenantModuleAccessAssignment,
} from "@crms/utils";
import type { PlatformRow } from "./data";

export type ModuleCatalogCategory =
  | "Core"
  | "CRM"
  | "Sales"
  | "Finance"
  | "Operations"
  | "Analysis"
  | "Administration";

export function moduleCatalogRows(
  assignment?: TenantModuleAccessAssignment | null,
): PlatformRow[] {
  if (assignment === null || assignment === undefined) {
    return [];
  }

  const grantedModuleIds = new Set(assignment.moduleIds);
  const grantedPaths = new Set(assignment.featurePaths);

  return tenantWorkspaceModules
    .filter((module) => grantedModuleIds.has(module.id))
    .map((module) => {
      // Show every page that belongs to the granted module section, so the
      // informational table lists the full subsection inventory for that tenant.
      const sectionPages = module.features;
      const grantedCount = sectionPages.filter((feature) =>
        grantedPaths.has(feature.path),
      ).length;
      const required = module.id === "dashboard" || module.id === "profile";
      return {
        id: module.id,
        module: module.label,
        key: module.id,
        category: moduleCategory(module.id),
        description: sectionPages.map((feature) => feature.label).join("\n"),
        pages: `${grantedCount}/${sectionPages.length}`,
        availability: "Granted",
        dependencies: required ? "Required for every workspace" : "Optional company grant",
        plans: "All active plans",
      };
    });
}

export function moduleCategory(moduleId: string): ModuleCatalogCategory {
  switch (moduleId) {
    case "dashboard":
    case "profile":
      return "Core";
    case "leads":
    case "customers":
      return "CRM";
    case "sales-documents":
      return "Sales";
    case "finance":
      return "Finance";
    case "operations":
    case "serials-warranty":
      return "Operations";
    case "reports":
      return "Analysis";
    case "settings":
      return "Administration";
    default:
      return "Administration";
  }
}
