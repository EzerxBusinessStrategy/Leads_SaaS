export type TenantModuleAccessAssignment = {
  moduleIds: string[];
  featurePaths: string[];
};

export type TenantWorkspaceModule = {
  id: string;
  label: string;
  features: Array<{ path: string; label: string }>;
};

const cookiePrefix = "crms-demo-module-access-";

export const tenantWorkspaceModules: TenantWorkspaceModule[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    features: [{ path: "/dashboard", label: "Overview" }],
  },
  {
    id: "leads",
    label: "Leads",
    features: [
      { path: "/leads", label: "All leads" },
      { path: "/leads/mine", label: "My leads" },
      { path: "/leads/follow-ups", label: "Follow-ups" },
      { path: "/leads/pipeline", label: "Pipeline" },
      { path: "/leads/recycle-bin", label: "Recycle bin" },
      { path: "/lead-journey", label: "Leads journey" },
    ],
  },
  {
    id: "customers",
    label: "Customers",
    features: [
      { path: "/customers/accounts", label: "Accounts" },
      { path: "/customers/contacts", label: "Contacts" },
      { path: "/customers/catalog", label: "Products & services" },
    ],
  },
  {
    id: "sales-documents",
    label: "Sales documents",
    features: [
      { path: "/sales-documents/introductions", label: "Sales Outreach" },
      { path: "/sales-documents/quotations", label: "Quotations" },
      { path: "/sales-documents/proforma-invoices", label: "Proforma" },
      { path: "/sales-documents/tax-invoices/generate", label: "Generate tax invoice" },
      { path: "/sales-documents/tax-invoices", label: "All invoices" },
      { path: "/sales-documents/credit-notes", label: "Credit note" },
    ],
  },
  {
    id: "finance",
    label: "Payments & collections",
    features: [
      { path: "/finance/payments", label: "Payment" },
      { path: "/finance/outstanding", label: "Outstanding" },
      { path: "/finance/receipts", label: "Receipts" },
    ],
  },
  {
    id: "operations",
    label: "Operations & compliance",
    features: [
      { path: "/operations/e-invoice/generate", label: "Generate E-Invoice" },
      { path: "/operations/e-invoice", label: "All E-Invoices" },
      { path: "/operations/e-waybill/generate", label: "Generate E-Waybill" },
      { path: "/operations/e-waybill", label: "All E-Waybills" },
      { path: "/operations/delivery-challans", label: "Challan" },
      { path: "/operations/order-tracking", label: "Order tracking" },
    ],
  },
  {
    id: "serials-warranty",
    label: "Serials & warranty",
    features: [{ path: "/operations/warranty", label: "Serial numbers & warranty" }],
  },
  {
    id: "reports",
    label: "Analysis",
    features: [
      { path: "/reports/leads", label: "Lead report" },
      { path: "/reports/sales", label: "Sales report" },
      { path: "/reports/payments", label: "Payment report" },
      { path: "/reports/customers", label: "Customer report" },
      { path: "/reports/geography", label: "Geographic report" },
    ],
  },
  {
    id: "settings",
    label: "Workspace administration",
    features: [
      { path: "/admin/users", label: "Users" },
      { path: "/admin/logs", label: "Audit logs" },
      { path: "/admin/logs/api", label: "API logs" },
      { path: "/admin/signatures", label: "Signatures" },
      { path: "/settings/organization", label: "Organization" },
      { path: "/settings/appearance", label: "Appearance" },
      { path: "/settings/modules", label: "Modules & forms" },
      { path: "/settings/workflows", label: "Workflows" },
      { path: "/settings/templates", label: "Templates" },
      { path: "/settings/integrations", label: "Integrations" },
    ],
  },
  {
    id: "profile",
    label: "My profile",
    features: [
      { path: "/settings/profile", label: "My profile" },
      { path: "/support", label: "Help center" },
      { path: "/complaints", label: "Lead complaints" },
    ],
  },
];

const moduleById = new Map(tenantWorkspaceModules.map((module) => [module.id, module]));
const featureModuleByPath = new Map(
  tenantWorkspaceModules.flatMap((module) =>
    module.features.map((feature) => [feature.path, module.id] as const),
  ),
);

export function liveTenantDefaultAssignment(): TenantModuleAccessAssignment {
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
  const modules = moduleIds.flatMap((id) => moduleById.get(id) ?? []);
  return {
    moduleIds,
    featurePaths: modules.flatMap((module) => module.features.map((feature) => feature.path)),
  };
}

export function defaultTenantModuleAssignment(
  tenantKey: string,
  optionalFeatures: string[] = [],
): TenantModuleAccessAssignment {
  const moduleIds = new Set(
    tenantKey === "aster-health-systems"
      ? [
          "dashboard",
          "leads",
          "customers",
          "sales-documents",
          "finance",
          "operations",
          "reports",
          "settings",
        ]
      : tenantKey === "orchard-systems"
        ? ["dashboard", "leads", "customers", "sales-documents", "settings"]
        : ["dashboard", "profile"],
  );
  moduleIds.add("profile");
  if (optionalFeatures.includes("serials-warranty")) moduleIds.add("serials-warranty");
  const modules = [...moduleIds].flatMap((id) => moduleById.get(id) ?? []);
  return {
    moduleIds: [...moduleIds],
    featurePaths: modules.flatMap((module) => module.features.map((feature) => feature.path)),
  };
}

export function parseTenantModuleAccess(value: string | null): TenantModuleAccessAssignment | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    const moduleIds = Array.isArray(record.moduleIds)
      ? [
          ...new Set(
            record.moduleIds.filter(
              (id): id is string => typeof id === "string" && moduleById.has(id),
            ),
          ),
        ]
      : [];
    const enabledModules = new Set(moduleIds);
    enabledModules.add("dashboard");
    const featurePaths = Array.isArray(record.featurePaths)
      ? [
          ...new Set(
            record.featurePaths.filter(
              (path): path is string =>
                typeof path === "string" && enabledModules.has(featureModuleByPath.get(path) ?? ""),
            ),
          ),
        ]
      : [];
    if (!featurePaths.includes("/dashboard")) featurePaths.unshift("/dashboard");
    if (enabledModules.has("profile") && !featurePaths.includes("/support")) featurePaths.push("/support");
    if (enabledModules.has("profile") && !featurePaths.includes("/complaints")) featurePaths.push("/complaints");
    if (featurePaths.includes("/admin/logs") && !featurePaths.includes("/admin/logs/api")) {
      featurePaths.push("/admin/logs/api");
    }
    return { moduleIds: [...enabledModules], featurePaths };
  } catch {
    return null;
  }
}

function tenantCookieName(tenantKey: string) {
  return cookiePrefix + tenantKey;
}

export function readTenantModuleAssignment(tenantKey: string): TenantModuleAccessAssignment | null {
  if (
    typeof document === "undefined" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tenantKey) ||
    tenantKey.length > 80
  )
    return null;
  const cookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(tenantCookieName(tenantKey) + "="));
  if (!cookie) return null;
  try {
    return parseTenantModuleAccess(
      decodeURIComponent(cookie.slice(tenantCookieName(tenantKey).length + 1)),
    );
  } catch {
    return null;
  }
}

export function saveTenantModuleAssignment(
  tenantKey: string,
  assignment: TenantModuleAccessAssignment,
): boolean {
  if (
    typeof document === "undefined" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tenantKey) ||
    tenantKey.length > 80
  )
    return false;
  const parsed = parseTenantModuleAccess(JSON.stringify(assignment));
  if (!parsed) return false;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${tenantCookieName(tenantKey)}=${encodeURIComponent(JSON.stringify(parsed))}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  return true;
}
