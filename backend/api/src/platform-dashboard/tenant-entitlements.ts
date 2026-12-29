export const tenantModuleIds = [
  "dashboard",
  "leads",
  "customers",
  "sales-documents",
  "finance",
  "operations",
  "serials-warranty",
  "reports",
  "settings",
  "profile",
] as const;

export const tenantFeaturePaths = [
  "/dashboard",
  "/leads",
  "/leads/mine",
  "/leads/follow-ups",
  "/leads/pipeline",
  "/leads/recycle-bin",
  "/lead-journey",
  "/customers/accounts",
  "/customers/contacts",
  "/customers/catalog",
  "/sales-documents/introductions",
  "/sales-documents/quotations",
  "/sales-documents/proforma-invoices",
  "/sales-documents/tax-invoices/generate",
  "/sales-documents/tax-invoices",
  "/sales-documents/credit-notes",
  "/finance/payments",
  "/finance/outstanding",
  "/finance/receipts",
  "/operations/e-invoice/generate",
  "/operations/e-invoice",
  "/operations/e-waybill/generate",
  "/operations/e-waybill",
  "/operations/delivery-challans",
  "/operations/order-tracking",
  "/operations/warranty",
  "/reports/leads",
  "/reports/sales",
  "/reports/payments",
  "/reports/customers",
  "/reports/geography",
  "/global-search",
  "/admin/users",
  "/admin/logs",
  "/admin/logs/api",
  "/admin/signatures",
  "/settings/organization",
  "/settings/appearance",
  "/settings/modules",
  "/settings/workflows",
  "/settings/templates",
  "/settings/integrations",
  "/settings/profile",
  "/support",
  "/complaints",
] as const;

const moduleIdSet = new Set<string>(tenantModuleIds);
const featurePathSet = new Set<string>(tenantFeaturePaths);
export const featureModuleByPath = new Map<string, string>([
  ["/dashboard", "dashboard"],
  ["/leads", "leads"],
  ["/leads/mine", "leads"],
  ["/leads/follow-ups", "leads"],
  ["/leads/pipeline", "leads"],
  ["/leads/recycle-bin", "leads"],
  ["/lead-journey", "leads"],
  ["/customers/accounts", "customers"],
  ["/customers/contacts", "customers"],
  ["/customers/catalog", "customers"],
  ["/sales-documents/introductions", "sales-documents"],
  ["/sales-documents/quotations", "sales-documents"],
  ["/sales-documents/proforma-invoices", "sales-documents"],
  ["/sales-documents/tax-invoices/generate", "sales-documents"],
  ["/sales-documents/tax-invoices", "sales-documents"],
  ["/sales-documents/credit-notes", "sales-documents"],
  ["/finance/payments", "finance"],
  ["/finance/outstanding", "finance"],
  ["/finance/receipts", "finance"],
  ["/operations/e-invoice/generate", "operations"],
  ["/operations/e-invoice", "operations"],
  ["/operations/e-waybill/generate", "operations"],
  ["/operations/e-waybill", "operations"],
  ["/operations/delivery-challans", "operations"],
  ["/operations/order-tracking", "operations"],
  ["/operations/warranty", "serials-warranty"],
  ["/reports/leads", "reports"],
  ["/reports/sales", "reports"],
  ["/reports/payments", "reports"],
  ["/reports/customers", "reports"],
  ["/reports/geography", "reports"],
  ["/global-search", "reports"],
  ["/admin/users", "settings"],
  ["/admin/logs", "settings"],
  ["/admin/logs/api", "settings"],
  ["/admin/signatures", "settings"],
  ["/settings/organization", "settings"],
  ["/settings/appearance", "settings"],
  ["/settings/modules", "settings"],
  ["/settings/workflows", "settings"],
  ["/settings/templates", "settings"],
  ["/settings/integrations", "settings"],
  ["/settings/profile", "profile"],
  ["/support", "profile"],
  ["/complaints", "profile"],
]);

export type TenantEntitlementAssignment = {
  tenantId: string;
  slug: string;
  moduleIds: string[];
  featurePaths: string[];
};

export function liveTenantDefaultAssignment(): Omit<TenantEntitlementAssignment, "tenantId" | "slug"> {
  const moduleIds = [
    "dashboard",
    "leads",
    "customers",
    "sales-documents",
    "finance",
    "operations",
    "reports",
    "settings",
    "profile",
  ];
  return {
    moduleIds,
    featurePaths: tenantFeaturePaths.filter((path) => {
      if (path === "/global-search") return false;
      const moduleId = featureModuleByPath.get(path);
      return Boolean(moduleId && moduleIds.includes(moduleId));
    }),
  };
}

export function readEntitlementUpdate(body: Record<string, unknown>): TenantEntitlementAssignment | string {
  const parsed = parseAssignment(body.moduleIds, body.featurePaths);
  if (typeof parsed === "string") return parsed;
  return { tenantId: "", slug: "", ...parsed };
}

export function parseTenantEntitlements(value: unknown): TenantEntitlementAssignment | null {
  const row = typeof value === "string" ? parseJson(value) : value;
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const record = row as Record<string, unknown>;
  if (typeof record.tenantId !== "string" || typeof record.slug !== "string") return null;
  const parsed = parseAssignment(record.moduleIds, record.featurePaths);
  if (typeof parsed === "string") return null;
  return { tenantId: record.tenantId, slug: record.slug, ...parsed };
}

function parseAssignment(moduleIdsValue: unknown, featurePathsValue: unknown) {
  if (!Array.isArray(moduleIdsValue) || !Array.isArray(featurePathsValue)) {
    return "Choose the modules and pages for this company.";
  }
  const moduleIds = [
    ...new Set(
      moduleIdsValue.filter((id): id is string => typeof id === "string" && moduleIdSet.has(id)),
    ),
  ];
  if (moduleIds.length !== new Set(moduleIdsValue.filter((id) => typeof id === "string")).size) {
    return "Choose only known workspace modules.";
  }
  if (!moduleIds.includes("dashboard")) moduleIds.unshift("dashboard");
  if (!moduleIds.includes("profile")) moduleIds.push("profile");
  const enabled = new Set(moduleIds);
  const featurePaths = [
    ...new Set(
      featurePathsValue.filter(
        (path): path is string =>
          typeof path === "string" &&
          featurePathSet.has(path) &&
          enabled.has(featureModuleByPath.get(path) ?? ""),
      ),
    ),
  ];
  if (
    featurePathsValue.some(
      (path) => typeof path !== "string" || !featurePathSet.has(path),
    )
  ) {
    return "Choose only known workspace pages.";
  }
  if (!featurePaths.includes("/dashboard")) featurePaths.unshift("/dashboard");
  if (!featurePaths.includes("/settings/profile")) featurePaths.push("/settings/profile");
  if (!featurePaths.includes("/support")) featurePaths.push("/support");
  if (!featurePaths.includes("/complaints")) featurePaths.push("/complaints");
  if (featurePaths.includes("/admin/logs") && !featurePaths.includes("/admin/logs/api")) {
    featurePaths.push("/admin/logs/api");
  }
  return { moduleIds, featurePaths };
}

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
