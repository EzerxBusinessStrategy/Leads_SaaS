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
  quotationId?: string;
  proformaId?: string;
  moreDevices?: boolean;
  trackingAttachment?: File;
  eInvoiceFiles?: File[];
  eWaybillFiles?: File[];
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

export const initialRecords: DemoRecord[] = [
  {
    id: "LD-2481",
    name: "Northstar Medical",
    detail: "Clinic network · Pune",
    status: "Negotiation",
    owner: "Aarav Shah",
    amount: 248000,
    updated: "Today, 10:42",
    kind: "Lead",
    leadDetails: {
      firstName: "Kavita",
      lastName: "Rao",
      email: "kavita.rao@northstarmed.demo",
      phone: "+91 98210 44021",
      purpose: "Clinic workflow",
      requestFor: "CareTrack Pro",
      organization: "Northstar Medical",
      address: "Aundh, Pune, Maharashtra",
      createdAt: "2026-12-01T10:42:00+05:30",
      whatsappStatus: "Sent",
      countryIso: "IN",
      origin: "Website",
    },
  },
  {
    id: "LD-2476",
    name: "Meridian Diagnostics",
    detail: "Diagnostics · Mumbai",
    status: "Quotation",
    owner: "Mira Patel",
    amount: 185000,
    updated: "Today, 09:18",
    kind: "Lead",
    leadDetails: {
      firstName: "Sameer",
      lastName: "Kulkarni",
      email: "sameer.kulkarni@meridian.demo",
      phone: "+91 98220 31504",
      purpose: "Diagnostic center setup",
      requestFor: "Annual subscription",
      organization: "Meridian Diagnostics",
      address: "Andheri East, Mumbai, Maharashtra",
      createdAt: "2026-12-01T09:18:00+05:30",
      whatsappStatus: "Sent",
      countryIso: "IN",
      origin: "Referral",
    },
  },
  {
    id: "LD-2469",
    name: "Orchard Health Group",
    detail: "Hospital group · Nashik",
    status: "Demonstration",
    owner: "Aarav Shah",
    amount: 312500,
    updated: "Yesterday",
    kind: "Lead",
    leadDetails: {
      firstName: "Rhea",
      lastName: "Menon",
      email: "rhea.menon@orchardhealth.demo",
      phone: "+91 98700 63815",
      purpose: "Hospital group rollout",
      requestFor: "Multi-site plan",
      organization: "Orchard Health Group",
      address: "College Road, Nashik, Maharashtra",
      createdAt: "2026-11-30T15:26:00+05:30",
      whatsappStatus: "Not sent",
      countryIso: "IN",
      origin: "Event",
    },
  },
  {
    id: "LD-2458",
    name: "Axis Industrial Care",
    detail: "Industrial clinic · Pune",
    status: "Qualified",
    owner: "Rohan Mehta",
    amount: 126000,
    updated: "Yesterday",
    kind: "Lead",
    leadDetails: {
      firstName: "Aditya",
      lastName: "Deshmukh",
      email: "aditya.d@axisindustrial.demo",
      phone: "+91 97660 42918",
      purpose: "Employee health program",
      requestFor: "On-site onboarding",
      organization: "Axis Industrial Care",
      address: "Hinjawadi, Pune, Maharashtra",
      createdAt: "2026-11-30T11:05:00+05:30",
      whatsappStatus: "Sent",
      countryIso: "IN",
      origin: "Website",
    },
  },
  {
    id: "LD-2442",
    name: "Cedar Valley Hospital",
    detail: "Hospital · Kolhapur",
    status: "Contacted",
    owner: "Mira Patel",
    amount: 92000,
    updated: "24 Nov 2026",
    kind: "Lead",
    leadDetails: {
      firstName: "Nisha",
      lastName: "Shah",
      email: "nisha.shah@cedarvalley.demo",
      phone: "+91 98900 12763",
      purpose: "Hospital procurement",
      requestFor: "CareTrack Pro",
      organization: "Cedar Valley Hospital",
      address: "Rajarampuri, Kolhapur, Maharashtra",
      createdAt: "2026-11-24T13:40:00+05:30",
      whatsappStatus: "Not sent",
      countryIso: "IN",
      origin: "Partner",
    },
  },
  {
    id: "LD-2435",
    name: "Bluepeak Diagnostics",
    detail: "Diagnostics · Surat",
    status: "Pending",
    owner: "Rohan Mehta",
    amount: 156000,
    updated: "23 Nov 2026",
    kind: "Lead",
    leadDetails: {
      firstName: "Imran",
      lastName: "Patel",
      email: "imran.patel@bluepeak.demo",
      phone: "+91 98250 78219",
      purpose: "Diagnostic reporting",
      requestFor: "Annual subscription",
      organization: "Bluepeak Diagnostics",
      address: "Athwa, Surat, Gujarat",
      createdAt: "2026-11-23T16:12:00+05:30",
      whatsappStatus: "Sent",
      countryIso: "IN",
      origin: "Manual entry",
    },
  },
  {
    id: "AC-0312",
    name: "Northstar Medical",
    detail: "Account · Pune · Active customer",
    status: "Active",
    owner: "Aarav Shah",
    amount: 248000,
    updated: "Today",
    kind: "Account",
  },
  {
    id: "AC-0298",
    name: "Meridian Diagnostics",
    detail: "Account · Mumbai · Active customer",
    status: "Active",
    owner: "Mira Patel",
    amount: 185000,
    updated: "Yesterday",
    kind: "Account",
  },
  {
    id: "CT-0841",
    name: "Dr. Kavita Rao",
    detail: "Northstar Medical · Administrator",
    status: "Active",
    owner: "Aarav Shah",
    amount: 0,
    updated: "Today",
    kind: "Contact",
  },
  {
    id: "CT-0815",
    name: "Sameer Kulkarni",
    detail: "Meridian Diagnostics · Purchase lead",
    status: "Active",
    owner: "Mira Patel",
    amount: 0,
    updated: "Yesterday",
    kind: "Contact",
  },
  {
    id: "PR-0008",
    name: "CareTrack Pro",
    detail: "Clinic management suite · Annual license",
    status: "Available",
    owner: "Product team",
    amount: 84000,
    updated: "18 Nov 2026",
    kind: "Product",
  },
  {
    id: "PR-0011",
    name: "On-site onboarding",
    detail: "Professional service · Per location",
    status: "Available",
    owner: "Delivery team",
    amount: 18000,
    updated: "18 Nov 2026",
    kind: "Service",
  },
  {
    id: "QT-1182",
    name: "Northstar Medical · CareTrack Pro",
    detail: "Quotation · LD-2481",
    status: "Sent",
    owner: "Aarav Shah",
    amount: 248000,
    updated: "Today",
    kind: "Quotation",
  },
  {
    id: "PI-0741",
    name: "Meridian Diagnostics · Annual plan",
    detail: "Proforma invoice · LD-2476",
    status: "Draft",
    owner: "Mira Patel",
    amount: 185000,
    updated: "Yesterday",
    kind: "Proforma invoice",
  },
  {
    id: "PI-0742",
    name: "Northstar Medical · CareTrack Pro",
    detail: "Proforma invoice · QT-1182",
    status: "Converted",
    owner: "Finance team",
    amount: 248000,
    updated: "20 Nov 2026",
    kind: "Proforma invoice",
  },
  {
    id: "TI-0314",
    name: "Northstar Medical · CareTrack Pro",
    detail: "Tax invoice · PI-0742 · QT-1182",
    status: "Issued",
    owner: "Finance team",
    amount: 248000,
    updated: "20 Nov 2026",
    kind: "Tax invoice",
  },
  {
    id: "CN-0022",
    name: "Meridian Diagnostics · Service adjustment",
    detail: "Credit note · TI-0302",
    status: "Draft",
    owner: "Finance team",
    amount: 12500,
    updated: "19 Nov 2026",
    kind: "Credit note",
  },
  {
    id: "PM-4508",
    name: "Northstar Medical · Advance",
    detail: "Payment · Bank transfer",
    status: "Received",
    owner: "Finance team",
    amount: 124000,
    updated: "Today",
    kind: "Payment",
  },
  {
    id: "PM-4493",
    name: "Meridian Diagnostics · Invoice settlement",
    detail: "Payment · UPI",
    status: "Pending review",
    owner: "Finance team",
    amount: 92500,
    updated: "Yesterday",
    kind: "Payment",
  },
  {
    id: "RC-0188",
    name: "Northstar Medical · Advance receipt",
    detail: "Receipt · PM-4508",
    status: "Generated",
    owner: "Finance team",
    amount: 124000,
    updated: "Today",
    kind: "Receipt",
  },
  {
    id: "DC-0132",
    name: "Northstar Medical · Device shipment",
    detail: "Delivery challan · TI-0314 · 4 devices",
    status: "In transit",
    owner: "Rohan Mehta",
    amount: 0,
    updated: "Today",
    kind: "Delivery challan",
  },
  {
    id: "OR-0314",
    name: "Northstar Medical · Order handover",
    detail: "Fulfillment · TI-0314",
    status: "Device Handover",
    owner: "Delivery team",
    amount: 0,
    updated: "Today",
    kind: "Order",
  },
  {
    id: "WR-0084",
    name: "NSM-CARE-0084",
    detail: "Northstar Medical · CareTrack Pro",
    status: "In warranty",
    owner: "Support team",
    amount: 0,
    updated: "20 Nov 2026",
    kind: "Warranty",
  },
  {
    id: "EI-0314",
    name: "Northstar Medical · TI-0314",
    detail: "E-Invoice submission",
    status: "Ready for review",
    owner: "Finance team",
    amount: 248000,
    updated: "20 Nov 2026",
    kind: "E-Invoice",
  },
  {
    id: "IN-0061",
    leadId: "LD-2481",
    createdAt: "2026-12-01T11:00:00+05:30",
    introductionAttachment: "Product brochure (sample)",
    name: "CareTrack Pro overview",
    detail: "Sales outreach · Northstar Medical",
    status: "Viewed",
    owner: "Aarav Shah",
    amount: 0,
    updated: "Today",
    kind: "Introduction",
  },
];

export const orchardRecords: DemoRecord[] = [
  {
    id: "LD-3101",
    name: "Cobalt Clinics",
    detail: "Clinic group · Jaipur",
    status: "Contacted",
    owner: "Mira Patel",
    amount: 142000,
    updated: "Today",
    kind: "Lead",
    leadDetails: {
      firstName: "Ananya",
      lastName: "Joshi",
      email: "ananya.joshi@cobaltclinics.demo",
      phone: "+91 98290 45118",
      purpose: "Clinic management",
      requestFor: "CareTrack Pro",
      organization: "Cobalt Clinics",
      address: "Mansarovar, Jaipur, Rajasthan",
      createdAt: "2026-12-01T08:50:00+05:30",
      whatsappStatus: "Sent",
      countryIso: "IN",
      origin: "Referral",
    },
  },
  {
    id: "LD-3094",
    name: "Willow Diagnostics",
    detail: "Diagnostics · Indore",
    status: "Qualified",
    owner: "Rohan Mehta",
    amount: 196000,
    updated: "Yesterday",
    kind: "Lead",
    leadDetails: {
      firstName: "Vikram",
      lastName: "Iyer",
      email: "vikram.iyer@willowdiagnostics.demo",
      phone: "+91 98260 27104",
      purpose: "Lab expansion",
      requestFor: "Annual subscription",
      organization: "Willow Diagnostics",
      address: "Vijay Nagar, Indore, Madhya Pradesh",
      createdAt: "2026-11-30T12:14:00+05:30",
      whatsappStatus: "Not sent",
      countryIso: "IN",
      origin: "Website",
    },
  },
  {
    id: "LD-3088",
    name: "Summit Care Group",
    detail: "Care network · Bhopal",
    status: "Quotation",
    owner: "Mira Patel",
    amount: 224000,
    updated: "25 Nov 2026",
    kind: "Lead",
    leadDetails: {
      firstName: "Priya",
      lastName: "Saxena",
      email: "priya.saxena@summitcare.demo",
      phone: "+91 98270 55231",
      purpose: "Care network operations",
      requestFor: "Multi-site plan",
      organization: "Summit Care Group",
      address: "Arera Colony, Bhopal, Madhya Pradesh",
      createdAt: "2026-11-25T09:32:00+05:30",
      whatsappStatus: "Sent",
      countryIso: "IN",
      origin: "Event",
    },
  },
  {
    id: "AC-0501",
    name: "Cobalt Clinics",
    detail: "Account · Jaipur · Active customer",
    status: "Active",
    owner: "Mira Patel",
    amount: 142000,
    updated: "Today",
    kind: "Account",
  },
  {
    id: "AC-0492",
    name: "Willow Diagnostics",
    detail: "Account · Indore · Active customer",
    status: "Active",
    owner: "Rohan Mehta",
    amount: 196000,
    updated: "Yesterday",
    kind: "Account",
  },
  {
    id: "CT-1001",
    name: "Nisha Verma",
    detail: "Cobalt Clinics · Operations lead",
    status: "Active",
    owner: "Mira Patel",
    amount: 0,
    updated: "Today",
    kind: "Contact",
  },
  {
    id: "CT-0996",
    name: "Pranav Joshi",
    detail: "Willow Diagnostics · Director",
    status: "Active",
    owner: "Rohan Mehta",
    amount: 0,
    updated: "Yesterday",
    kind: "Contact",
  },
  {
    id: "PR-1204",
    name: "Orchard Clinic Suite",
    detail: "Clinic management suite · Annual license",
    status: "Available",
    owner: "Product team",
    amount: 69000,
    updated: "18 Nov 2026",
    kind: "Product",
  },
  {
    id: "SV-0210",
    name: "Remote setup session",
    detail: "Professional service · Per location",
    status: "Available",
    owner: "Delivery team",
    amount: 12000,
    updated: "18 Nov 2026",
    kind: "Service",
  },
  {
    id: "QT-2315",
    name: "Cobalt Clinics · Orchard Clinic Suite",
    detail: "Quotation · LD-3101",
    status: "Sent",
    owner: "Mira Patel",
    amount: 142000,
    updated: "Today",
    kind: "Quotation",
  },
  {
    id: "IN-0203",
    leadId: "LD-3101",
    createdAt: "2026-12-01T09:00:00+05:30",
    introductionAttachment: "Product overview (sample)",
    name: "Orchard Clinic Suite overview",
    detail: "Sales outreach · Cobalt Clinics",
    status: "Viewed",
    owner: "Mira Patel",
    amount: 0,
    updated: "Today",
    kind: "Introduction",
  },
];

export const taxInvoiceRelatedRecordIds: Record<string, string[]> = {
  "TI-0314": ["QT-1182", "PI-0742", "LD-2481", "DC-0132", "OR-0314", "EI-0314"],
};

export const groups: Array<{
  id: string;
  label: string;
  icon: string;
  section: string;
  moduleId?: string;
  flat?: boolean;
  items: Array<{ label: string; path: string; moduleId?: string; icon?: string }>;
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
    id: "global-search",
    label: "Global search",
    icon: "⌕",
    section: "INSIGHTS",
    flat: true,
    items: [{ label: "Global search", path: "/global-search" }],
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
      { label: "Logs", path: "/admin/logs", icon: "▤" },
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
    description: "Review archived demo leads before restoring them.",
    kind: "Lead",
    section: "Leads",
  },
  "/customers/accounts": {
    title: "Accounts",
    description: "Organizations and customer relationships in one place.",
    kind: "Account",
    section: "Customers",
  },
  "/customers/contacts": {
    title: "Contacts",
    description: "People connected to your active accounts and opportunities.",
    kind: "Contact",
    section: "Customers",
  },
  "/customers/catalog": {
    title: "Products & services",
    description: "The catalog used when preparing customer proposals.",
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
    description: "Browse illustrative invoice records and their status.",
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
    description: "See the demo balances that need collection attention.",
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
    description: "Review the illustrative electronic invoice queue.",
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
    description: "Track demo dispatch documents and handovers.",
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
    description: "Look up illustrative device records and coverage.",
    kind: "Warranty",
    section: "Operations",
  },
  "/reports/leads": {
    title: "Lead report",
    description: "A snapshot of opportunity stages in the shared demo dataset.",
    kind: "Lead",
    section: "Reports & analytics",
  },
  "/reports/sales": {
    title: "Sales report",
    description: "Illustrative commercial document totals and activity.",
    kind: "Quotation",
    section: "Reports & analytics",
  },
  "/reports/payments": {
    title: "Payment report",
    description: "A quick view of demo collection records.",
    kind: "Payment",
    section: "Reports & analytics",
  },
  "/reports/customers": {
    title: "Customer report",
    description: "Active account and contact activity in the demo workspace.",
    kind: "Account",
    section: "Reports & analytics",
  },
  "/reports/geography": {
    title: "Geographic report",
    description: "Accounts grouped by the locations shown in their records.",
    kind: "Account",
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
    description: "Choose the modules and fields shown in this demo workspace.",
  },
  {
    key: "workflows",
    title: "Workflows",
    description: "Review lead stages and operational handoff steps.",
  },
  { key: "templates", title: "Templates", description: "Preview document and message templates." },
  {
    key: "billing",
    title: "Billing & audit",
    description: "Plan summary and sample activity history for this workspace.",
  },
];
