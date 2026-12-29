import type { SearchHit, SearchKind } from "./workspace-search-rank.js";

export type CatalogEntry = {
  kind: Extract<SearchKind, "page" | "setting">;
  title: string;
  subtitle: string;
  href: string;
  moduleId: string;
  keywords: string;
};

/** Workspace pages and settings a tenant administrator can open from search. */
export const workspaceSearchCatalog: CatalogEntry[] = [
  { kind: "page", title: "Overview", subtitle: "Dashboard", href: "/dashboard", moduleId: "dashboard", keywords: "dashboard home overview" },
  { kind: "page", title: "All leads", subtitle: "Leads", href: "/leads", moduleId: "leads", keywords: "leads crm contacts" },
  { kind: "page", title: "My leads", subtitle: "Leads", href: "/leads/mine", moduleId: "leads", keywords: "my leads assigned" },
  { kind: "page", title: "Follow-ups", subtitle: "Leads", href: "/leads/follow-ups", moduleId: "leads", keywords: "follow ups reminders" },
  { kind: "page", title: "Pipeline", subtitle: "Leads", href: "/leads/pipeline", moduleId: "leads", keywords: "pipeline stages" },
  { kind: "page", title: "Recycle bin", subtitle: "Leads", href: "/leads/recycle-bin", moduleId: "leads", keywords: "recycle deleted leads" },
  { kind: "page", title: "Leads journey", subtitle: "Leads", href: "/lead-journey", moduleId: "leads", keywords: "journey timeline" },
  { kind: "page", title: "Accounts", subtitle: "Customers", href: "/customers/accounts", moduleId: "customers", keywords: "customers accounts" },
  { kind: "page", title: "Contacts", subtitle: "Customers", href: "/customers/contacts", moduleId: "customers", keywords: "customers contacts" },
  { kind: "page", title: "Products & services", subtitle: "Customers", href: "/customers/catalog", moduleId: "customers", keywords: "products catalog services" },
  { kind: "page", title: "Sales Outreach", subtitle: "Sales documents", href: "/sales-documents/introductions", moduleId: "sales-documents", keywords: "outreach introduction email" },
  { kind: "page", title: "Quotations", subtitle: "Sales documents", href: "/sales-documents/quotations", moduleId: "sales-documents", keywords: "quotation quote qt" },
  { kind: "page", title: "Proforma", subtitle: "Sales documents", href: "/sales-documents/proforma-invoices", moduleId: "sales-documents", keywords: "proforma invoice pi" },
  { kind: "page", title: "Generate tax invoice", subtitle: "Sales documents", href: "/sales-documents/tax-invoices/generate", moduleId: "sales-documents", keywords: "generate invoice" },
  { kind: "page", title: "All invoices", subtitle: "Sales documents", href: "/sales-documents/tax-invoices", moduleId: "sales-documents", keywords: "tax invoice inv" },
  { kind: "page", title: "Credit note", subtitle: "Sales documents", href: "/sales-documents/credit-notes", moduleId: "sales-documents", keywords: "credit note" },
  { kind: "page", title: "Payment", subtitle: "Finance", href: "/finance/payments", moduleId: "finance", keywords: "payment collections pay" },
  { kind: "page", title: "Outstanding", subtitle: "Finance", href: "/finance/outstanding", moduleId: "finance", keywords: "outstanding dues" },
  { kind: "page", title: "Receipts", subtitle: "Finance", href: "/finance/receipts", moduleId: "finance", keywords: "receipts" },
  { kind: "page", title: "Generate E-Invoice", subtitle: "Operations", href: "/operations/e-invoice/generate", moduleId: "operations", keywords: "e-invoice generate irn" },
  { kind: "page", title: "All E-Invoices", subtitle: "Operations", href: "/operations/e-invoice", moduleId: "operations", keywords: "e-invoice ei" },
  { kind: "page", title: "Generate E-Waybill", subtitle: "Operations", href: "/operations/e-waybill/generate", moduleId: "operations", keywords: "e-waybill generate" },
  { kind: "page", title: "All E-Waybills", subtitle: "Operations", href: "/operations/e-waybill", moduleId: "operations", keywords: "e-waybill ew" },
  { kind: "page", title: "Challan", subtitle: "Operations", href: "/operations/delivery-challans", moduleId: "operations", keywords: "delivery challan dispatch dc" },
  { kind: "page", title: "Order tracking", subtitle: "Operations", href: "/operations/order-tracking", moduleId: "operations", keywords: "order tracking ot" },
  { kind: "page", title: "Serial numbers & warranty", subtitle: "Operations", href: "/operations/warranty", moduleId: "serials-warranty", keywords: "warranty serial" },
  { kind: "page", title: "Lead report", subtitle: "Analysis", href: "/reports/leads", moduleId: "reports", keywords: "lead report analysis" },
  { kind: "page", title: "Sales report", subtitle: "Analysis", href: "/reports/sales", moduleId: "reports", keywords: "sales report" },
  { kind: "page", title: "Payment report", subtitle: "Analysis", href: "/reports/payments", moduleId: "reports", keywords: "payment report" },
  { kind: "page", title: "Customer report", subtitle: "Analysis", href: "/reports/customers", moduleId: "reports", keywords: "customer report" },
  { kind: "page", title: "Geographic report", subtitle: "Analysis", href: "/reports/geography", moduleId: "reports", keywords: "geographic map report" },
  { kind: "setting", title: "Users", subtitle: "Workspace administration", href: "/admin/users", moduleId: "settings", keywords: "users team members" },
  { kind: "setting", title: "Audit logs", subtitle: "Workspace administration", href: "/admin/logs", moduleId: "settings", keywords: "logs audit activity" },
  { kind: "setting", title: "API logs", subtitle: "Workspace administration", href: "/admin/logs/api", moduleId: "settings", keywords: "logs api requests errors status" },
  { kind: "setting", title: "Signatures", subtitle: "Workspace administration", href: "/admin/signatures", moduleId: "settings", keywords: "signatures stamps" },
  { kind: "setting", title: "Organization", subtitle: "Settings", href: "/settings/organization", moduleId: "settings", keywords: "organization company profile" },
  { kind: "setting", title: "Appearance", subtitle: "Settings", href: "/settings/appearance", moduleId: "settings", keywords: "appearance branding theme colors" },
  { kind: "setting", title: "Modules & forms", subtitle: "Settings", href: "/settings/modules", moduleId: "settings", keywords: "modules forms" },
  { kind: "setting", title: "Workflows", subtitle: "Settings", href: "/settings/workflows", moduleId: "settings", keywords: "workflows stages order tracking" },
  { kind: "setting", title: "Templates", subtitle: "Settings", href: "/settings/templates", moduleId: "settings", keywords: "templates documents" },
  { kind: "setting", title: "Integrations", subtitle: "Settings", href: "/settings/integrations", moduleId: "settings", keywords: "integrations" },
  { kind: "setting", title: "Billing & audit", subtitle: "Settings", href: "/settings/billing", moduleId: "settings", keywords: "billing plan audit" },
  { kind: "setting", title: "My profile", subtitle: "Settings", href: "/settings/profile", moduleId: "profile", keywords: "profile account password" },
  { kind: "page", title: "Help center", subtitle: "Complaints and queries to Super Admin", href: "/support", moduleId: "profile", keywords: "support ticket help complaint query platform" },
  { kind: "page", title: "Lead complaints", subtitle: "Complaints raised by leads", href: "/complaints", moduleId: "profile", keywords: "complaint lead support resolve" },
];

export function catalogHits(moduleIds: string[]): Array<Omit<SearchHit, "score">> {
  const enabled = new Set(moduleIds);
  return workspaceSearchCatalog
    .filter((entry) => enabled.has(entry.moduleId))
    .map((entry) => ({
      kind: entry.kind,
      title: entry.title,
      subtitle: entry.subtitle,
      code: entry.keywords,
      href: entry.href,
    }));
}
