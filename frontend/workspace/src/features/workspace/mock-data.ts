export type LeadDetails = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  purpose: string;
  requestFor: string;
  organization: string;
  address: string;
  createdAt: string;
  whatsappStatus: string;
  countryIso: string;
  origin: string;
  leadDirection: string;
};

export type SalesOutreachDocument = {
  id: string;
  label: string;
  description: string;
  url: string;
};

export type SalesOutreachDetails = {
  date: string;
  subject: string;
  salutation: string;
  recipientName: string;
  organization: string;
  email: string;
  mobile: string;
  contactPerson: string;
  message: string;
  signature: string;
  sectionHeading: string;
  priceLabel: string;
  priceSuffix: string;
  currency: string;
  amount: string;
  includesHeading: string;
  includesItems: string;
  internalNotes: string;
  documents: SalesOutreachDocument[];
};

export type DeliveryChallanItem = {
  orderMemoNumber: string;
  date: string;
  quantity: string;
  name: string;
  deviceNumber: string;
  manufacturingDate: string;
  warrantyPeriod: string;
  hsnCode: string;
};

export type DeliveryChallanDetails = {
  invoiceNumber: string;
  date: string;
  senderName: string;
  senderBusinessType: string;
  senderAddress: string;
  senderMobile: string;
  billingAddress: string;
  shippingAddress: string;
  items: DeliveryChallanItem[];
  signatoryName: string;
  signatoryTitle: string;
  signatureStamp: string;
};

export type OrderTrackingStageStatus = "Pending" | "In Progress" | "Completed" | "Skipped";

export type OrderTrackingStage = {
  id: string;
  name: string;
  sequence: number;
  expectedHours: number | null;
  required?: boolean;
  included?: boolean;
  status: OrderTrackingStageStatus;
  startedAt?: string;
  dueAt?: string;
  completedAt?: string;
  ownerId?: string;
  notes: string;
  details: Record<string, string>;
};

export type OrderTrackingActivity = {
  id: string;
  stageId?: string;
  action: string;
  previousValue?: string;
  newValue?: string;
  updatedBy: string;
  timestamp: string;
};

export type OrderTrackingDetails = {
  invoiceId: string;
  invoiceDate: string;
  orderDate: string;
  assignedUserId: string;
  contactPerson: string;
  contactMobile: string;
  email: string;
  billingAddress: string;
  shippingAddress: string;
  productDetails: string;
  quantity: string;
  invoiceValue: number;
  currency: string;
  courierName: string;
  trackingNumber: string;
  remarks: string;
  startedAt?: string;
  completedAt?: string;
  workflowVersion: string;
  stages: OrderTrackingStage[];
  activityHistory: OrderTrackingActivity[];
};

export type DemoRecord = {
  id: string;
  name: string;
  detail: string;
  status: string;
  owner: string;
  ownerId?: string;
  deleted?: boolean;
  amount: number;
  updated: string;
  kind: string;
  leadDetails?: LeadDetails;
  followUp?: { action: string; date: string } | undefined;
  leadId?: string;
  /** Tax invoice a payment is recorded against (INV-000001). */
  taxInvoiceId?: string;
  quotationId?: string;
  proformaId?: string;
  trackingAttachment?: File;
  createdAt?: string;
  issuedAt?: string;
  introductionAttachment?: string;
  salesOutreach?: SalesOutreachDetails;
  challanDetails?: DeliveryChallanDetails;
  orderTracking?: OrderTrackingDetails;
  quotation?: {
    date: string;
    expiry: string;
    currency: string;
    documentType: string;
    total: string;
    email: string;
  };
  journeyArchivedAt?: string;
  invoiceDetails?: Array<{ section: string; fields: Array<{ label: string; value: string }> }>;
};

export type TenantDemo = {
  name: string;
  slug: string;
  initials: string;
  plan: string;
  accent: string;
  modules: string[];
  members: number;
};

export const tenants: TenantDemo[] = [
  {
    name: "Aster Health Systems",
    slug: "aster-health-systems",
    initials: "AH",
    plan: "Growth",
    accent: "#2358a7",
    modules: [
      "dashboard",
      "leads",
      "customers",
      "sales-documents",
      "finance",
      "operations",
      "reports",
      "settings",
    ],
    members: 18,
  },
  {
    name: "Orchard Systems",
    slug: "orchard-systems",
    initials: "OS",
    plan: "Starter",
    accent: "#1d766f",
    modules: ["dashboard", "leads", "customers", "sales-documents", "settings"],
    members: 7,
  },
  {
    name: "EzeRx Demonstration",
    slug: "ezerx-demo",
    initials: "ED",
    plan: "Business",
    accent: "#2358a7",
    modules: ["dashboard", "profile"],
    members: 1,
  },
  {
    name: "Northstar Medical",
    slug: "northstar-med",
    initials: "NM",
    plan: "Growth",
    accent: "#1d766f",
    modules: ["dashboard", "profile"],
    members: 1,
  },
  {
    name: "Axis Industrial Supply",
    slug: "axis-industrial",
    initials: "AI",
    plan: "Enterprise",
    accent: "#47637c",
    modules: ["dashboard", "profile"],
    members: 1,
  },
  {
    name: "Meridian Advisory",
    slug: "meridian-advisory",
    initials: "MA",
    plan: "Starter",
    accent: "#6a5aa6",
    modules: ["dashboard", "profile"],
    members: 1,
  },
  {
    name: "Orchard Distribution",
    slug: "orchard-dist",
    initials: "OD",
    plan: "Growth",
    accent: "#287750",
    modules: ["dashboard", "profile"],
    members: 1,
  },
  {
    name: "Terra Instruments",
    slug: "terra-instruments",
    initials: "TI",
    plan: "Starter",
    accent: "#435f73",
    modules: ["dashboard", "profile"],
    members: 1,
  },
];

export const initialRecords: DemoRecord[] = [];

export const orchardRecords: DemoRecord[] = [];

export const taxInvoiceRelatedRecordIds: Record<string, string[]> = {};

export const groups: Array<{
  id: string;
  label: string;
  icon: string;
  section: string;
  moduleId?: string;
  flat?: boolean;
  items: Array<{
    label: string;
    path: string;
    moduleId?: string;
    icon?: string;
    children?: Array<{ label: string; path: string }>;
  }>;
}> = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: "⌂",
    section: "OVERVIEW",
    items: [{ label: "Overview", path: "/dashboard" }],
  },
  {
    id: "leads",
    label: "Leads",
    icon: "↗",
    section: "OVERVIEW",
    items: [
      { label: "All leads", path: "/leads" },
      { label: "My leads", path: "/leads/mine" },
      { label: "Follow-ups", path: "/leads/follow-ups" },
      { label: "Pipeline", path: "/leads/pipeline" },
      { label: "Recycle bin", path: "/leads/recycle-bin" },
    ],
  },
  {
    id: "lead-journey",
    label: "Leads journey",
    icon: "↗",
    section: "OVERVIEW",
    moduleId: "leads",
    flat: true,
    items: [{ label: "Leads journey", path: "/lead-journey" }],
  },
  {
    id: "sales-documents",
    label: "Documents",
    icon: "▤",
    section: "DOCUMENTS",
    flat: true,
    items: [
      { label: "Sales Outreach", path: "/sales-documents/introductions", icon: "⚑" },
      { label: "Quotations", path: "/sales-documents/quotations", icon: "▤" },
      { label: "Proforma", path: "/sales-documents/proforma-invoices", icon: "▤" },
    ],
  },
  {
    id: "e-invoice-menu",
    label: "E-Invoice",
    icon: "₹",
    section: "DOCUMENTS",
    moduleId: "operations",
    items: [
      { label: "Generate", path: "/operations/e-invoice/generate" },
      { label: "All E-Invoices", path: "/operations/e-invoice" },
    ],
  },
  {
    id: "e-waybill-menu",
    label: "E-Waybill",
    icon: "▤",
    section: "DOCUMENTS",
    moduleId: "operations",
    items: [
      { label: "Generate", path: "/operations/e-waybill/generate" },
      { label: "All E-Waybills", path: "/operations/e-waybill" },
    ],
  },
  {
    id: "tax-invoice-menu",
    label: "Tax invoice",
    icon: "\u25a4",
    section: "DOCUMENTS",
    moduleId: "sales-documents",
    items: [
      { label: "Generate", path: "/sales-documents/tax-invoices/generate" },
      { label: "All invoices", path: "/sales-documents/tax-invoices" },
      { label: "Credit note", path: "/sales-documents/credit-notes" },
      { label: "Payment", path: "/finance/payments", moduleId: "finance" },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    icon: "◎",
    section: "OPERATIONS",
    flat: true,
    items: [
      { label: "Challan", path: "/operations/delivery-challans", icon: "▣" },
      { label: "Order tracking", path: "/operations/order-tracking", icon: "⌖" },
      { label: "Serials & warranty", path: "/operations/warranty", icon: "◎", moduleId: "serials-warranty" },
    ],
  },
  {
    id: "reports",
    label: "Analysis",
    icon: "▥",
    section: "INSIGHTS",
    items: [
      { label: "Lead report", path: "/reports/leads" },
      { label: "Sales report", path: "/reports/sales" },
      { label: "Payment report", path: "/reports/payments" },
      { label: "Customer report", path: "/reports/customers" },
      { label: "Geographic report", path: "/reports/geography" },
    ],
  },
  {
    id: "admin",
    label: "Admin",
    icon: "♙",
    section: "ADMIN",
    moduleId: "settings",
    items: [
      { label: "Users", path: "/admin/users", icon: "♙" },
      {
        label: "Logs",
        path: "/admin/logs",
        icon: "▤",
        children: [
          { label: "Audit logs", path: "/admin/logs" },
          { label: "API logs", path: "/admin/logs/api" },
        ],
      },
      { label: "Signatures", path: "/admin/signatures", icon: "✎" },
    ],
  },
  {
    id: "customers",
    label: "Customers",
    icon: "▣",
    section: "CUSTOMERS",
    items: [
      { label: "Accounts", path: "/customers/accounts" },
      { label: "Contacts", path: "/customers/contacts" },
      { label: "Products & services", path: "/customers/catalog" },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    icon: "¤",
    section: "FINANCE",
    items: [
      { label: "Payments & collections", path: "/finance/payments" },
      { label: "Outstanding & dues", path: "/finance/outstanding" },
      { label: "Payment receipts", path: "/finance/receipts" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    icon: "⚙",
    section: "SETTINGS",
    items: [
      { label: "Organization", path: "/settings/organization" },
      { label: "Appearance", path: "/settings/appearance" },
      { label: "Modules & forms", path: "/settings/modules" },
      { label: "Workflows", path: "/settings/workflows" },
      { label: "Templates", path: "/settings/templates" },
      { label: "My profile", path: "/settings/profile", moduleId: "profile" },
      { label: "Lead complaints", path: "/complaints", moduleId: "profile" },
    ],
  },
];

export const pageDefinitions: Record<
  string,
  { title: string; description: string; kind: string; section: string }
> = {
  "/leads": {
    title: "All leads",
    description: "Keep every opportunity moving with clear ownership and next steps.",
    kind: "Lead",
    section: "Leads",
  },
  "/leads/mine": {
    title: "My leads",
    description: "Your assigned opportunities, ready for the next conversation.",
    kind: "Lead",
    section: "Leads",
  },
  "/leads/follow-ups": {
    title: "Follow-ups",
    description: "Prioritize the conversations waiting on your team.",
    kind: "Lead",
    section: "Leads",
  },
  "/leads/pipeline": {
    title: "Pipeline",
    description: "A shared view of opportunities by stage.",
    kind: "Lead",
    section: "Leads",
  },
  "/leads/recycle-bin": {
    title: "Recycle bin",
    description: "Review archived leads before restoring them.",
    kind: "Lead",
    section: "Leads",
  },
  "/support": {
    title: "Help center",
    description: "Raise a complaint or query to Super Admin and follow replies on the live queue.",
    kind: "Support",
    section: "Support",
  },
  "/complaints": {
    title: "Lead complaints",
    description: "Review complaints raised by this company's leads and resolve them.",
    kind: "Complaint",
    section: "Support",
  },
  "/customers/accounts": {
    title: "Accounts",
    description: "Leads created in this company, plus any extra customer accounts.",
    kind: "Account",
    section: "Customers",
  },
  "/customers/contacts": {
    title: "Contacts",
    description: "Contacts from your leads, plus any extra saved contacts.",
    kind: "Contact",
    section: "Customers",
  },
  "/customers/catalog": {
    title: "Products & services",
    description: "Products and services from accepted quotations, plus items you add here.",
    kind: "Product",
    section: "Customers",
  },
  "/sales-documents/introductions": {
    title: "Sales Outreach",
    description: "Track outreach shared with prospects.",
    kind: "Introduction",
    section: "Sales documents",
  },
  "/sales-documents/quotations": {
    title: "Quotations",
    description: "Prepare and track commercial offers for customers.",
    kind: "Quotation",
    section: "Sales documents",
  },
  "/sales-documents/proforma-invoices": {
    title: "Proforma invoices",
    description: "Review draft proforma documents linked to proposals.",
    kind: "Proforma invoice",
    section: "Sales documents",
  },
  "/sales-documents/tax-invoices": {
    title: "Tax invoices",
    description: "Browse invoice records and their status.",
    kind: "Tax invoice",
    section: "Sales documents",
  },
  "/sales-documents/credit-notes": {
    title: "Credit notes",
    description: "Review adjustments connected to customer invoices.",
    kind: "Credit note",
    section: "Sales documents",
  },
  "/finance/payments": {
    title: "Payments & collections",
    description: "Track incoming payments and follow-up work.",
    kind: "Payment",
    section: "Finance",
  },
  "/finance/outstanding": {
    title: "Outstanding & dues",
    description: "See balances that need collection attention.",
    kind: "Tax invoice",
    section: "Finance",
  },
  "/finance/receipts": {
    title: "Payment receipts",
    description: "Find receipts linked to recorded customer payments.",
    kind: "Receipt",
    section: "Finance",
  },
  "/operations/e-invoice": {
    title: "All E-Invoices",
    description: "Review the electronic invoice queue.",
    kind: "E-Invoice",
    section: "Operations",
  },
  "/operations/e-waybill": {
    title: "All E-Waybills",
    description: "Review E-Waybill copies linked to tax invoices.",
    kind: "E-Waybill",
    section: "Operations",
  },
  "/operations/delivery-challans": {
    title: "Delivery challans",
    description: "Track dispatch documents and handovers.",
    kind: "Delivery challan",
    section: "Operations",
  },
  "/operations/order-tracking": {
    title: "Order tracking",
    description: "Follow fulfillment through each customer handoff.",
    kind: "Order",
    section: "Operations",
  },
  "/operations/warranty": {
    title: "Serial numbers & warranty",
    description: "Look up device records and coverage.",
    kind: "Warranty",
    section: "Operations",
  },
  "/reports/leads": {
    title: "Lead report",
    description: "Opportunity stages from the leads in this workspace.",
    kind: "Lead",
    section: "Reports & analytics",
  },
  "/reports/sales": {
    title: "Sales report",
    description: "Commercial document totals and activity in this workspace.",
    kind: "Quotation",
    section: "Reports & analytics",
  },
  "/reports/payments": {
    title: "Payment report",
    description: "Collections recorded in this workspace.",
    kind: "Payment",
    section: "Reports & analytics",
  },
  "/reports/customers": {
    title: "Customer report",
    description: "Converted leads and invoiced customers in this workspace.",
    kind: "Account",
    section: "Reports & analytics",
  },
  "/reports/geography": {
    title: "Geographic report",
    description: "Leads grouped by recorded country and address.",
    kind: "Lead",
    section: "Reports & analytics",
  },
};

export const settingsCategories = [
  {
    key: "organization",
    title: "Organization",
    description: "Company profile, contact details and regional preferences.",
  },
  {
    key: "appearance",
    title: "Appearance",
    description: "Customize workspace branding, colors, background, typography, and layout.",
  },
  {
    key: "modules",
    title: "Modules & forms",
    description: "Review the modules Super Admin assigned to this workspace.",
  },
  {
    key: "workflows",
    title: "Workflows",
    description: "Configure lead stages and operational handoff steps.",
  },
  { key: "templates", title: "Templates", description: "Edit document and message templates." },
  {
    key: "billing",
    title: "Billing & audit",
    description: "Live plan, usage, and recent workspace activity.",
  },
];
