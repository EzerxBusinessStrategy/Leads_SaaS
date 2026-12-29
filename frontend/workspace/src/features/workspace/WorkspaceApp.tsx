"use client";

import {
  useEffect,
  useContext,
  useMemo,
  useRef,
  useState,
  createContext,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { ProformaList } from "./ProformaPage";
import { QuotationForm, QuotationsList } from "./QuotationPage";
import { ProformaDecisionDialog } from "../quotations/ProformaDecisionDialog";
import { InvoiceRecords } from "./InvoiceRecords";
import {
  displayInvoiceDateTime,
  displayInvoiceDetailValue,
} from "../tax-invoices/invoice-display";
import { formatInvoiceMoney } from "../e-invoices/e-invoice-filters";
import {
  buildProformaRequest,
  fetchProformaRecords,
  moveProforma,
  proformaNextStatuses,
  saveProforma,
} from "../proforma-invoices/proforma-records";
import {
  fetchOutreachSettings,
  saveOutreachSettings,
  type ApiOutreachSettings,
  type OutreachSettingsPatch,
} from "../sales-outreach/outreach-api";
import { fetchOutreachRecords, markOutreachSent, mergeOutreachSettings } from "../sales-outreach/outreach-records";
import {
  buildQuotationRequest,
  fetchQuotationRecords,
  moveQuotation,
  quotationNextStatuses,
  removeQuotationDraft,
  saveProformaDecision,
  saveQuotationDraft,
} from "../quotations/quotation-records";
import { deliverQuotationPdf } from "../quotations/quotation-send";
import { BlockedWorkspace, SubscriptionNotices } from "./SubscriptionNotice";
import { parseWorkspaceState, type WorkspaceState } from "./workspace-state";
import { CreditNoteForm } from "./CreditNoteForm";
import { EWaybillGenerate } from "../e-waybills/EWaybillGenerate";
import { EWaybillsPage } from "../e-waybills/EWaybillsPage";
import { EInvoiceGenerate } from "../e-invoices/EInvoiceGenerate";
import { EInvoicesPage } from "../e-invoices/EInvoicesPage";
import { fetchTaxInvoiceRecords } from "../tax-invoices/tax-invoice-records";
import { fetchCreditNoteRecords } from "../credit-notes/credit-note-records";
import {
  createCustomerRecord,
  fetchCustomerRecords,
  isLeadBackedCustomer,
  updateCustomerStatus,
} from "../customers/customer-records";
import { SupportPage } from "../support/SupportPage";
import { ComplaintsPage } from "../complaints/ComplaintsPage";
import { RaiseComplaintPage } from "../complaints/RaiseComplaintPage";
import { ActivityLogs } from "../admin/ActivityLogs";
import { ApiLogs } from "../admin/ApiLogs";
import { SignatureManagement } from "../admin/SignatureManagement";
import { compactPngPreview, stampFromDetails } from "../admin/signature-stamp";
import {
  createWorkspaceUser as createLiveWorkspaceUser,
  loadSignatureStamps,
  loadWorkspaceUsers,
  updateWorkspaceUserAccess,
} from "../admin/admin-records";
import { DocumentPrintout } from "./DocumentPrintout";
import { tenantApi } from "./tenant-api";
import { DeliveryChallanPage } from "../delivery-challans/DeliveryChallanPage";
import { SalesOutreachPage } from "./SalesOutreachPage";
import { OrderTrackingPage } from "../order-tracking/OrderTrackingPage";
import { OrderInvoiceGenerate } from "../order-tracking/OrderInvoiceGenerate";
import { OrderWorkflowSettings } from "../order-tracking/OrderWorkflowSettings";
import { TenantReportPage } from "../reports/TenantReportPage";
import { WorkspaceTour } from "./WorkspaceTour";
import { WorkspaceSearch } from "../global-search/WorkspaceSearch";
import { DashboardFilters } from "../dashboard/DashboardFilters";
import {
  buildDashboardQuery,
  dashboardFilterError,
  emptyDashboardFilters,
  type DashboardFilterState,
} from "../dashboard/dashboard-filters";
import { useDashboardSummary } from "../dashboard/useDashboardSummary";
import { createLeadRecord, fetchLeadRecords, leadToRecord, updateLeadRecord } from "../leads/lead-records";
import { LeadsToolbar } from "../leads/LeadsToolbar";
import { LeadJourneyPage } from "../lead-journey/LeadJourneyPage";
import {
  createdWithinPreset,
  groupFollowUps,
  leadDirectionOptions,
  leadDirectionValue,
  leadOriginChoices,
  leadOriginOptions,
  leadStatusOptions,
  localCalendarDate,
  pipelineColumns,
  uniqueValues,
  type FollowUpGroups,
  type LeadDatePreset,
} from "../leads/lead-views";
import { TenantApiError } from "./tenant-api";
import {
  createPaymentRecord,
  fetchPaymentRecords,
  updatePaymentStatus,
} from "../payments-collections/payment-records";
import {
  canAccessSettingsRoute,
  hasModuleAccessForRoute,
  isSettingsRoute,
} from "./workspace-route-access";
import AppearanceStudio from "./AppearanceStudio";
import { BillingSettings } from "./BillingSettings";
import { LeadStagesSettings } from "./LeadStagesSettings";
import { TemplatesSettings } from "./TemplatesSettings";
import {
  fetchAppearanceAsset,
  fetchLeadPipeline,
  fetchWorkspaceAppearance,
  fileToDataBase64,
  saveAppearanceAsset,
  saveWorkspaceAppearance,
} from "./workspace-customization-api";
import { usePathname } from "next/navigation";
import { Button } from "@crms/ui";
import {
  parseTenantModuleAccess,
  readTenantModuleAssignment,
  readTenantOptionalFeatures,
  serialsWarrantyFeatureId,
  type TenantModuleAccessAssignment,
} from "@crms/utils";
import { useRouter } from "next/navigation";
import {
  defaultTenantAppearance,
  fontStackFor,
  tenantFontScale,
  tenantFontSizePixels,
  type AppearanceAssetChanges,
  type AppearanceAssetUrls,
  type TenantAppearance,
} from "./appearance-theme";
import {
  groups,
  initialRecords,
  orchardRecords,
  pageDefinitions,
  settingsCategories,
  tenants,
  type DemoRecord,
} from "./mock-data";
import {
  demoCurrencyOptions,
  demoTenantConfigStorageKey,
  defaultWorkspaceConfiguration,
  parseWorkspaceConfiguration,
  tenantConfigId,
  type DemoLogin,
  type DemoCurrencyCode,
  type DemoWorkspaceUser,
  type DemoWorkspaceConfiguration,
} from "./demo-tenant-config";

const currencyLocales: Partial<Record<DemoCurrencyCode, string>> = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "en-IE",
  GBP: "en-GB",
  AED: "en-AE",
  CAD: "en-CA",
  AUD: "en-AU",
  SGD: "en-SG",
};
const CurrencyContext = createContext<DemoCurrencyCode>("INR");
const primaryStages = [
  "Pending",
  "Contacted",
  "Qualified",
  "Demonstration",
  "Negotiation",
  "Quotation",
  "Converted",
];
const onboardingModules = [
  "Leads & pipeline",
  "Customers & catalog",
  "Sales documents",
  "Finance",
  "Operations",
];
type OnboardingDraft = {
  companyName: string;
  businessType: string;
  country: string;
  modules: string[];
  inviteEmail: string;
};
const settingPath = (key: string) => `/settings/${key}`;
const settingKeyFromPath = (path: string) => path.split("/").at(-1) ?? "organization";
type TenantSession = {
  email: string;
  name: string;
  tenantName: string;
  slug: string;
  planName: string;
  status: string;
  mustChangePassword: boolean;
  role: "Company admin" | "Employee";
  featurePaths: string[];
  workspace: WorkspaceState | null;
};
const initialTenant = tenants[0]!;
type OrganizationSettings = {
  name: string;
  subdomain: string;
  email: string;
  region: string;
};

type WorkspaceMember = DemoWorkspaceUser & { role: "Company admin" | "Employee" };
type SignatureStamp = {
  id: string;
  label: string;
  fileName: string;
  preview: string;
  isDefault: boolean;
};

type NewWorkspaceUser = Omit<DemoWorkspaceUser, "id"> & { password: string };

function moduleForRecordKind(kind: string) {
  if (kind === "Lead") return "leads";
  if (["Account", "Contact", "Product", "Service"].includes(kind)) return "customers";
  if (
    ["Introduction", "Quotation", "Proforma invoice", "Tax invoice", "Credit note"].includes(kind)
  )
    return "sales-documents";
  if (["Payment", "Receipt"].includes(kind)) return "finance";
  if (kind === "Warranty") return serialsWarrantyFeatureId;
  if (["E-Invoice", "E-Waybill", "Delivery challan", "Order", "Order tracking"].includes(kind))
    return "operations";
  return "unavailable";
}

const leadStageOrder = primaryStages;

function nextLeadStage(status: string, stages: ReadonlyArray<string> = leadStageOrder): string | null {
  const index = stages.indexOf(status);
  return index >= 0 ? (stages[index + 1] ?? null) : null;
}

function nextPaymentStatus(status: string): string | null {
  if (status === "Draft") return "Pending";
  return status === "Pending" || status === "Overdue" ? "Received" : null;
}

function sameRecord(
  left: Pick<DemoRecord, "id" | "kind">,
  right: Pick<DemoRecord, "id" | "kind">,
) {
  return left.id === right.id && left.kind === right.kind;
}

/** Leads, payments, tax invoices, credit notes, quotations, proforma invoices, sales outreach, and customer records are stored through the tenant API; other kinds are preview-only. */
function isPersistedKind(kind: string) {
  return (
    kind === "Lead" ||
    kind === "Payment" ||
    kind === "Tax invoice" ||
    kind === "Credit note" ||
    kind === "Quotation" ||
    kind === "Proforma invoice" ||
    kind === "Introduction" ||
    kind === "Account" ||
    kind === "Contact" ||
    kind === "Product" ||
    kind === "Service"
  );
}

const proformaActionLabels = {
  Issued: "Mark as issued →",
  Cancelled: "Cancel proforma invoice",
} as const;

const quotationActionLabels = {
  Sent: "Send quotation",
  Accepted: "Accept",
  Rejected: "Deny",
} as const;

function displayRecordKind(kind: string) {
  return kind === "Introduction" ? "Sales Outreach" : kind;
}

function displayRecordKindLower(kind: string) {
  return displayRecordKind(kind).toLowerCase();
}

function leadOwnerId(record: DemoRecord) {
  return record.ownerId;
}

function isRecycledLead(record: DemoRecord) {
  return (
    record.kind === "Lead" &&
    (record.deleted === true || ["Archived", "Deleted"].includes(record.status))
  );
}

function defaultPathForModules() {
  return "/dashboard";
}

const organizationDefaults = (tenant: (typeof tenants)[number]): OrganizationSettings => ({
  name: tenant.name,
  subdomain: `${tenant.name.toLowerCase().replaceAll(" ", "-")}.crms.demo`,
  email: "hello@example.demo",
  region: "India",
});

function navItemMatches(item: { path: string; children?: Array<{ path: string }> }, path: string) {
  return item.path === path || Boolean(item.children?.some((child) => child.path === path));
}

function titleFor(path: string) {
  if (path === "/support") return "Help center";
  const items = groups.flatMap((group) => group.items);
  const child = items.flatMap((item) => item.children ?? []).find((item) => item.path === path);
  if (child) return child.label;
  return items.find((item) => item.path === path)?.label ?? "Workspace";
}

function useMoneyFormatters() {
  const currencyCode = useContext(CurrencyContext);
  return useMemo(() => {
    const locale = currencyLocales[currencyCode] ?? "en";
    const standard = new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 0,
    });
    const compact = new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currencyCode,
      notation: "compact",
      maximumFractionDigits: 1,
    });
    return {
      code: currencyCode,
      format: (value: number) => (value ? standard.format(value) : "—"),
      formatExact: (value: number) => standard.format(value),
      formatCompact: (value: number) => compact.format(value),
    };
  }, [currencyCode]);
}

export function WorkspaceApp() {
  const router = useRouter();
  const pathname = usePathname();
  const path = pathname === "/" ? "/login" : pathname;
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [signedInUsername, setSignedInUsername] = useState("");
  const [tenantSession, setTenantSession] = useState<TenantSession | null>(null);
  const [workspaceConfigReady, setWorkspaceConfigReady] = useState(false);
  const [workspaceConfig, setWorkspaceConfig] = useState<DemoWorkspaceConfiguration>(
    defaultWorkspaceConfiguration,
  );
  const [appearanceAssetUrls, setAppearanceAssetUrls] = useState<AppearanceAssetUrls>({});
  const [leadStages, setLeadStages] = useState<string[]>([...primaryStages]);
  const [tenantIndex, setTenantIndex] = useState(0);
  const [recordsByTenant, setRecordsByTenant] = useState<Record<number, DemoRecord[]>>({
    0: initialRecords,
    1: orchardRecords,
  });
  const [signatureStamps, setSignatureStamps] = useState<SignatureStamp[]>([]);
  const [liveMembers, setLiveMembers] = useState<WorkspaceMember[]>([]);
  const [adminError, setAdminError] = useState("");
  const [accessUser, setAccessUser] = useState<WorkspaceMember | null>(null);
  const [invoiceFormOpen, setInvoiceFormOpen] = useState(false);
  const [creditNoteFormOpen, setCreditNoteFormOpen] = useState(false);
  const [quotationFormOpen, setQuotationFormOpen] = useState(false);
  const [quotationDraft, setQuotationDraft] = useState<DemoRecord | null>(null);
  const [quotationSection, setQuotationSection] = useState<"drafts" | "issued">("drafts");
  const [outreachFormOpen, setOutreachFormOpen] = useState(false);
  const [outreachSettings, setOutreachSettings] = useState<ApiOutreachSettings | null>(null);
  const salesOutreachConfiguration = useMemo(() => mergeOutreachSettings(outreachSettings), [outreachSettings]);
  const [orderFormOpen, setOrderFormOpen] = useState(false);
  const [proformaFormOpen, setProformaFormOpen] = useState(false);
  const [proformaPromptOpen, setProformaPromptOpen] = useState(false);
  const [proformaPromptCode, setProformaPromptCode] = useState("");
  const [proformaPromptBusy, setProformaPromptBusy] = useState(false);
  const [proformaPromptError, setProformaPromptError] = useState("");
  const [proformaPrefill, setProformaPrefill] = useState<{ leadId: string; quotationId: string } | null>(null);
  const [modules, setModules] = useState<string[]>([...initialTenant.modules]);
  const [tenantOptionalFeatures, setTenantOptionalFeatures] = useState<string[]>([]);
  const [tenantModuleAssignment, setTenantModuleAssignment] =
    useState<TenantModuleAccessAssignment | null>(null);
  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState("All statuses");
  const [page, setPage] = useState(0);
  const [dialog, setDialog] = useState<"create" | "edit" | "detail" | "create-user" | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<DemoRecord | null>(null);
  const [selectedKind, setSelectedKind] = useState("Lead");
  const [toast, setToast] = useState("");
  const [dashboardRevision, setDashboardRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [tourReplay, setTourReplay] = useState(0);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [onboardingDone, setOnboardingDone] = useState<string[]>([]);
  const [onboardingDraft, setOnboardingDraft] = useState<OnboardingDraft>({
    companyName: "",
    businessType: "Healthcare services",
    country: "India",
    modules: onboardingModules.slice(0, 3),
    inviteEmail: "",
  });
  const [organization, setOrganization] = useState(() => organizationDefaults(initialTenant));
  const [savedSettings, setSavedSettings] = useState<Record<string, string>>({});

  useEffect(() => {
    if (path !== "/sales-documents/introductions") setOutreachFormOpen(false);
    if (path !== "/operations/order-tracking") setOrderFormOpen(false);
    if (path !== "/sales-documents/quotations") setProformaPromptOpen(false);
    if (path !== "/sales-documents/proforma-invoices") {
      setProformaFormOpen(false);
      setProformaPrefill(null);
    }
  }, [path]);

  const tenant = {
    ...tenants[tenantIndex]!,
    // A signed-in company administrator always sees their real company, plan, and workspace ID.
    ...(tenantSession
      ? { name: tenantSession.tenantName, slug: tenantSession.slug, plan: tenantSession.planName }
      : {}),
    modules:
      tenantModuleAssignment?.moduleIds ??
      Array.from(
        new Set([
          ...modules,
          ...(tenantOptionalFeatures.includes(serialsWarrantyFeatureId)
            ? [serialsWarrantyFeatureId]
            : []),
        ]),
      ),
  };
  useEffect(() => {
    const accessKey = tenantSession?.slug ?? tenants[tenantIndex]!.slug;
    const refreshTenantAccess = () => {
      if (tenantSession?.slug) return;
      const assignment = readTenantModuleAssignment(accessKey);
      const optionalFeatures = readTenantOptionalFeatures(accessKey);
      setTenantModuleAssignment((current) =>
        JSON.stringify(current) === JSON.stringify(assignment) ? current : assignment,
      );
      setTenantOptionalFeatures((current) =>
        current.join(",") === optionalFeatures.join(",") ? current : optionalFeatures,
      );
    };
    const refreshLiveEntitlements = async () => {
      if (!tenantSession?.slug) return;
      try {
        const response = await fetch("/api/tenant/entitlements", { cache: "no-store" });
        if (!response.ok) return;
        const body: unknown = await response.json();
        if (!body || typeof body !== "object" || Array.isArray(body)) return;
        const record = body as { moduleIds?: unknown; featurePaths?: unknown };
        const assignment = parseTenantModuleAccess(
          JSON.stringify({ moduleIds: record.moduleIds, featurePaths: record.featurePaths }),
        );
        if (!assignment) return;
        setTenantModuleAssignment((current) =>
          JSON.stringify(current) === JSON.stringify(assignment) ? current : assignment,
        );
        setTenantOptionalFeatures(
          assignment.featurePaths.includes("/operations/warranty") ? [serialsWarrantyFeatureId] : [],
        );
      } catch {
        // Keep the last known grants if the entitlements service is briefly unavailable.
      }
    };
    refreshTenantAccess();
    void refreshLiveEntitlements();
    const interval = window.setInterval(() => {
      refreshTenantAccess();
      void refreshLiveEntitlements();
    }, 500);
    window.addEventListener("focus", refreshTenantAccess);
    document.addEventListener("visibilitychange", refreshTenantAccess);
    const onFocus = () => {
      void refreshLiveEntitlements();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshTenantAccess);
      document.removeEventListener("visibilitychange", refreshTenantAccess);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [tenantIndex, tenantSession]);
  const availableTenantModules = tenant.modules;
  const tenantConfigIdValue = tenantConfigId(tenant);
  const storedConfiguration =
    workspaceConfig[tenantConfigIdValue] ?? defaultWorkspaceConfiguration()[tenantConfigIdValue]!;
  // Preview-only branding keeps its demo defaults until an administrator edits them; until then the
  // identity shown in the workspace comes from the verified company record.
  const tenantConfiguration = useMemo(() => {
    if (!tenantSession) return storedConfiguration;
    const demoDefaults = defaultWorkspaceConfiguration()[tenantConfigIdValue]!;
    return {
      ...storedConfiguration,
      appearance:
        storedConfiguration.appearance.workspaceDisplayName ===
        demoDefaults.appearance.workspaceDisplayName
          ? { ...storedConfiguration.appearance, workspaceDisplayName: tenantSession.tenantName }
          : storedConfiguration.appearance,
      currency:
        tenantSession.workspace && storedConfiguration.currency === demoDefaults.currency
          ? tenantSession.workspace.defaults.currency
          : storedConfiguration.currency,
      organization: {
        ...storedConfiguration.organization,
        email:
          storedConfiguration.organization.email === demoDefaults.organization.email
            ? tenantSession.email
            : storedConfiguration.organization.email,
        subdomain:
          storedConfiguration.organization.subdomain === demoDefaults.organization.subdomain
            ? tenantSession.slug
            : storedConfiguration.organization.subdomain,
      },
    };
  }, [storedConfiguration, tenantConfigIdValue, tenantSession]);
  const appearance = tenantConfiguration.appearance;
  useEffect(() => {
    setOrganization({ name: appearance.workspaceDisplayName, ...tenantConfiguration.organization });
  }, [tenantConfigIdValue, appearance.workspaceDisplayName, tenantConfiguration.organization]);
  const currentUser: DemoLogin | null = tenantSession
    ? {
        id: tenantSession.email,
        name: tenantSession.name,
        email: tenantSession.email,
        role: tenantSession.role === "Employee" ? "Employee" : "Company admin",
        modules: tenant.modules,
        ...(tenantSession.role === "Employee" ? { featurePaths: tenantSession.featurePaths } : {}),
        tenantIndex,
      }
    : null;
  const role = currentUser?.role ?? "Employee";
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      document.title = `${appearance.workspaceDisplayName} | CRMS Workspace`;
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [appearance]);
  useEffect(() => {
    let disposed = false;
    const assetIds = [appearance.logoAssetId, appearance.faviconAssetId, appearance.backgroundAssetId];
    const kinds = ["logo", "favicon", "background"] as const;
    void Promise.all(
      kinds.map((kind, index) => {
        const assetId = assetIds[index];
        if (!assetId) return Promise.resolve(null);
        if (assetId === "logo" || assetId === "favicon" || assetId === "background") {
          return fetchAppearanceAsset(kind).then((body) => body.asset.dataUrl);
        }
        return Promise.resolve(null);
      }),
    )
      .then((urls) => {
        const nextUrls: Record<string, string | undefined> = {};
        urls.forEach((url, index) => {
          if (!url) return;
          const assetId = assetIds[index];
          if (assetId) nextUrls[assetId] = url;
          if (index === 0) nextUrls.logo = url;
          if (index === 1) nextUrls.favicon = url;
          if (index === 2) nextUrls.background = url;
        });
        if (!disposed) setAppearanceAssetUrls(nextUrls);
      })
      .catch(() => {
        if (!disposed) setAppearanceAssetUrls({});
      });
    return () => {
      disposed = true;
    };
  }, [tenantConfigIdValue, appearance.logoAssetId, appearance.faviconAssetId, appearance.backgroundAssetId]);
  const records = recordsByTenant[tenantIndex] ?? [];
  const featureAccessModules = currentUser?.featurePaths?.flatMap((featurePath) => {
    const group = groups.find((item) => item.items.some((entry) => entry.path === featurePath));
    const entry = group?.items.find((item) => item.path === featurePath);
    if (!group || !entry) return [];
    const moduleId = entry.moduleId ?? group.moduleId ?? group.id;
    return [moduleId];
  });
  const effectiveModules = Array.from(
    new Set([
      "dashboard",
      ...availableTenantModules.filter(
        (moduleId) =>
          role === "Company admin" ||
          (currentUser?.featurePaths
            ? featureAccessModules?.includes(moduleId)
            : currentUser?.modules.includes(moduleId)),
      ),
    ]),
  );
  const homePath = defaultPathForModules();
  const fontFamily = fontStackFor(appearance.fontFamily);
  const workspaceThemeStyle = {
    "--workspace-primary": appearance.primaryColor,
    "--workspace-accent": appearance.accentColor,
    "--workspace-button": appearance.primaryButtonColor,
    "--workspace-canvas": appearance.backgroundColor,
    "--workspace-background-color": appearance.backgroundColor,
    "--workspace-surface": appearance.surfaceColor,
    "--workspace-ink": appearance.textColor,
    "--workspace-muted": appearance.mutedTextColor,
    "--workspace-border": appearance.borderColor,
    "--workspace-sidebar-background": appearance.sidebarBackground,
    "--workspace-sidebar-foreground": appearance.sidebarForeground,
    "--workspace-header-background": appearance.headerBackground,
    "--workspace-nav-active-background": appearance.activeNavigationBackground,
    "--workspace-font": fontFamily,
    "--workspace-font-size": `${tenantFontSizePixels[appearance.fontSize]}px`,
    "--workspace-font-scale": String(tenantFontScale(appearance.fontSize)),
    "--workspace-body-weight": appearance.bodyFontWeight,
    "--workspace-heading-weight": appearance.headingFontWeight,
    "--workspace-custom-radius": `${appearance.customBorderRadius}px`,
    "--workspace-background-image": appearanceAssetUrls.background
      ? `url("${appearanceAssetUrls.background}")`
      : "none",
    "--workspace-background-position": appearance.backgroundPosition,
    "--workspace-background-fit": appearance.backgroundFit,
    "--workspace-background-opacity": String(appearance.backgroundOpacity),
    "--workspace-overlay-color": appearance.overlayColor,
    "--workspace-overlay-opacity": String(appearance.overlayOpacity * 100),
    "--workspace-background-blur": `${appearance.backgroundBlur}px`,
  } as CSSProperties;
  const visibleRecords =
    role === "Company admin"
      ? records.filter(
          (record) =>
            record.kind !== "Warranty" || tenant.modules.includes(serialsWarrantyFeatureId),
        )
      : records.filter((record) => effectiveModules.includes(moduleForRecordKind(record.kind)));
  const activeRecords = visibleRecords.filter((record) => !isRecycledLead(record));
  const assignableModules = groups
    .filter((group) => !["admin", "settings"].includes(group.id))
    .map((group) => ({ id: group.moduleId ?? group.id, label: group.label }))
    .filter(
      (module, index, all) =>
        availableTenantModules.includes(module.id) &&
        all.findIndex((item) => item.id === module.id) === index,
    );
  const assignableFeatures = groups
    .filter((group) => !["admin", "settings"].includes(group.id))
    .flatMap((group) =>
      group.items
        .filter(
          (item) =>
            availableTenantModules.includes(item.moduleId ?? group.moduleId ?? group.id) &&
            (!tenantModuleAssignment || tenantModuleAssignment.featurePaths.includes(item.path)),
        )
        .map((item) => ({ ...item, section: group.section })),
    )
    .filter(
      (item, index, all) => all.findIndex((candidate) => candidate.path === item.path) === index,
    );
  const workspaceMembers = liveMembers;
  const currentUserInitials =
    currentUser?.name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() ?? "AS";
  const isSettings = isSettingsRoute(path);
  const isAdmin = path.startsWith("/admin/");
  const isReports = path.startsWith("/reports/");
  const activeGroup =
    groups.find(
      (group) =>
        (path === `/dashboard` && group.id === "dashboard") ||
        group.items.some((item) => navItemMatches(item, path)),
    )?.id ?? "dashboard";
  const activeModule =
    path === "/settings/profile"
      ? "profile"
      : (groups
            .find((group) => group.id === activeGroup)
            ?.items.find((item) => navItemMatches(item, path))?.moduleId ??
          groups.find((group) => group.id === activeGroup)?.moduleId ??
          activeGroup);
  const hasFeatureAccess = (groupId: string, featurePath: string, moduleId?: string) => {
    if (groupId === "settings") return canAccessSettingsRoute(role, featurePath);
    if (tenantModuleAssignment) {
      const granted = tenantModuleAssignment.featurePaths;
      const allowed =
        granted.includes(featurePath) ||
        (featurePath === "/admin/logs/api" && granted.includes("/admin/logs"));
      if (!allowed) return false;
    }
    if (
      !tenantModuleAssignment &&
      moduleId === serialsWarrantyFeatureId &&
      !tenantOptionalFeatures.includes(serialsWarrantyFeatureId)
    )
      return false;
    if (role === "Company admin") return true;
    if (groupId === "admin") return false;
    if (featurePath === "/dashboard") return true;
    if (currentUser?.featurePaths) return currentUser.featurePaths.includes(featurePath);
    const group = groups.find((item) => item.id === groupId);
    return effectiveModules.includes(moduleId ?? group?.moduleId ?? groupId);
  };
  const visibleNavGroups = groups
    .filter((group) => group.id !== "finance")
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => hasFeatureAccess(group.id, item.path, item.moduleId)),
    }))
    .filter((group) => group.items.length > 0);
  const isStarterPath = [
    "/login",
    "/change-password",
    "/activation",
    "/invite/expired",
    "/workspace/unavailable",
    "/billing/suspended",
    "/onboarding",
  ].includes(path) || path.startsWith("/raise-complaint/");

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  };

  const navigate = (target: string) => {
    window.history.pushState(null, "", target);
    setMobileNavOpen(false);
    setSearchOpen(false);
    setNotificationsOpen(false);
    setProfileOpen(false);
  };

  const updateTenantAppearance = (appearance: TenantAppearance) =>
    setWorkspaceConfig((current) => {
      const currentConfiguration = current[tenantConfigIdValue] ?? tenantConfiguration;
      return {
        ...current,
        [tenantConfigIdValue]: {
          ...currentConfiguration,
          appearance,
        },
      };
    });

  const applyTenantAppearance = async (
    nextAppearance: TenantAppearance,
    assetChanges: AppearanceAssetChanges,
  ) => {
    if (role !== "Company admin") throw new Error("Only a company admin can change workspace branding.");
    const kinds = [
      ["logo", assetChanges.logo],
      ["favicon", assetChanges.favicon],
      ["background", assetChanges.background],
    ] as const;
    let saved = nextAppearance;
    for (const [kind, file] of kinds) {
      if (file === undefined) continue;
      const body = await saveAppearanceAsset(kind, file ? await fileToDataBase64(file) : null);
      saved = body.appearance;
    }
    const body = await saveWorkspaceAppearance({
      ...nextAppearance,
      logoAssetId: saved.logoAssetId,
      faviconAssetId: saved.faviconAssetId,
      backgroundAssetId: saved.backgroundAssetId,
    });
    updateTenantAppearance(body.appearance);
  };

  const resetTenantAppearance = async () => {
    if (role !== "Company admin") throw new Error("Only a company admin can reset workspace branding.");
    await Promise.all([
      saveAppearanceAsset("logo", null),
      saveAppearanceAsset("favicon", null),
      saveAppearanceAsset("background", null),
    ]);
    const body = await saveWorkspaceAppearance(
      defaultTenantAppearance(appearance.workspaceDisplayName, tenant.accent),
    );
    updateTenantAppearance(body.appearance);
  };

  const updateTenantCurrency = (currency: DemoCurrencyCode) => {
    setWorkspaceConfig((current) => ({
      ...current,
      [tenantConfigIdValue]: {
        ...(current[tenantConfigIdValue] ?? tenantConfiguration),
        currency,
      },
    }));
    void tenantApi("/api/tenant/workspace-settings", {
      method: "PATCH",
      body: {
        organizationName: organization.name.trim() || tenantSession?.tenantName || "Company",
        displayName: organization.name.trim() || tenantSession?.tenantName || "Company",
        organizationEmail: organization.email.trim(),
        organizationRegion: organization.region,
        currency,
      },
    }).catch((error: unknown) => notifyFailure(error, "Currency could not be saved."));
  };

  const saveOrganization = async () => {
    const name = organization.name.trim().slice(0, 120);
    if (!name) return false;
    try {
      const body = await tenantApi<{
        settings: {
          organizationName: string;
          organizationEmail: string;
          organizationRegion: string;
          currency: string;
          displayName: string;
          subdomain: string;
        };
      }>("/api/tenant/workspace-settings", {
        method: "PATCH",
        body: {
          organizationName: name,
          displayName: name,
          organizationEmail: organization.email.trim(),
          organizationRegion: organization.region,
          currency: tenantConfiguration.currency,
        },
      });
      setWorkspaceConfig((current) => {
        const configuration = current[tenantConfigIdValue] ?? tenantConfiguration;
        return {
          ...current,
          [tenantConfigIdValue]: {
            ...configuration,
            currency: body.settings.currency as typeof configuration.currency,
            appearance: { ...configuration.appearance, workspaceDisplayName: body.settings.displayName },
            organization: {
              subdomain: body.settings.subdomain,
              email: body.settings.organizationEmail,
              region: body.settings.organizationRegion,
            },
          },
        };
      });
      setOrganization({
        name: body.settings.organizationName,
        subdomain: body.settings.subdomain,
        email: body.settings.organizationEmail,
        region: body.settings.organizationRegion,
      });
      return true;
    } catch (error: unknown) {
      notifyFailure(error, "Organization settings could not be saved.");
      return false;
    }
  };

  // Letterhead, defaults and the attachment library are stored per company in the database.
  const updateSalesOutreachSettings = async (patch: OutreachSettingsPatch) => {
    if (role !== "Company admin") return false;
    try {
      setOutreachSettings(await saveOutreachSettings(patch));
      return true;
    } catch (error) {
      notifyFailure(error, "The sales outreach settings could not be saved.");
      return false;
    }
  };

  const createWorkspaceUser = async (draft: NewWorkspaceUser): Promise<string | null> => {
    const name = draft.name.trim();
    const email = draft.email.trim().toLowerCase();
    if (!name) return "Enter the user's name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid work email.";
    if (draft.password.length < 12) return "Use a password of at least 12 characters.";
    try {
      await createLiveWorkspaceUser({
        name,
        email,
        password: draft.password,
        featurePaths: draft.featurePaths ?? ["/dashboard"],
      });
      setLiveMembers(
        (await loadWorkspaceUsers()).map((user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          modules: [],
          featurePaths: user.featurePaths,
          role: user.role === "company_admin" ? "Company admin" : "Employee",
        })),
      );
      setDialog(null);
      notify(`Created ${name}. They can sign in with ${email} and the password you set.`);
      return null;
    } catch (error: unknown) {
      return error instanceof TenantApiError ? error.message : "The user could not be created.";
    }
  };

  const authenticateTenant = async (emailInput: string, password: string) => {
    const response = await fetch("/api/tenant-auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: emailInput.trim().toLowerCase(), password }),
    });
    const result = (await response.json()) as { message?: string; mustChangePassword?: boolean };
    if (!response.ok) throw new Error(result.message ?? "Invalid sign-in details.");
    const me = await fetch("/api/tenant-auth/me", { cache: "no-store" });
    const sessionBody = (await me.json()) as TenantSession & { message?: string };
    if (!me.ok) throw new Error(sessionBody.message ?? "Unable to load the tenant account.");
    const session: TenantSession = {
      ...sessionBody,
      role: sessionBody.role === "Employee" ? "Employee" : "Company admin",
      featurePaths: Array.isArray(sessionBody.featurePaths) ? sessionBody.featurePaths : [],
      workspace: parseWorkspaceState(sessionBody.workspace),
    };
    setTenantSession(session);
    setSignedInUsername(session.email);
    setTenantIndex(0);
    setModules([...tenants[0]!.modules]);
    setIsAuthenticated(true);
    return session.mustChangePassword || result.mustChangePassword
      ? "/change-password"
      : defaultPathForModules();
  };

  const completePasswordChange = async (password: string, newPassword: string) => {
    const response = await fetch("/api/tenant-auth/password-change", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, newPassword }),
    });
    const result = (await response.json()) as { message?: string };
    if (!response.ok) throw new Error(result.message ?? "Unable to update the password.");
    setTenantSession((current) => (current ? { ...current, mustChangePassword: false } : current));
    return defaultPathForModules();
  };

  const logOut = () => {
    void fetch("/api/tenant-auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    setIsAuthenticated(false);
    setTenantSession(null);
    setSignedInUsername("");
    setRecordsByTenant((current) => ({ ...current, 0: [] }));
    setDataSync({ state: "loading", syncedAt: null });
    setSelectedRecord(null);
    setDialog(null);
    navigate("/login");
  };

  useEffect(() => {
    let storedConfiguration: string | null = null;
    try {
      storedConfiguration = window.localStorage.getItem(demoTenantConfigStorageKey);
    } catch {
      // The preview can still run when browser storage is disabled.
    }
    setWorkspaceConfig(parseWorkspaceConfiguration(storedConfiguration));
    setWorkspaceConfigReady(true);
    void fetch("/api/tenant-auth/me", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const sessionBody = (await response.json()) as TenantSession;
        const session: TenantSession = {
          ...sessionBody,
          role: sessionBody.role === "Employee" ? "Employee" : "Company admin",
          featurePaths: Array.isArray(sessionBody.featurePaths) ? sessionBody.featurePaths : [],
          workspace: parseWorkspaceState(sessionBody.workspace),
        };
        setTenantSession(session);
        setSignedInUsername(session.email);
        setTenantIndex(0);
        setModules([...tenants[0]!.modules]);
        setIsAuthenticated(true);
      })
      .finally(() => setAuthReady(true));
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === demoTenantConfigStorageKey)
        setWorkspaceConfig(parseWorkspaceConfiguration(event.newValue));
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    if (!workspaceConfigReady) return;
    const serialized = JSON.stringify(workspaceConfig);
    try {
      if (window.localStorage.getItem(demoTenantConfigStorageKey) !== serialized)
        window.localStorage.setItem(demoTenantConfigStorageKey, serialized);
    } catch {
      setToast("This browser could not save workspace settings");
      window.setTimeout(() => setToast(""), 2800);
    }
  }, [workspaceConfig, workspaceConfigReady]);

  useEffect(() => {
    if (!authReady) return;
    if (isAuthenticated && tenantSession?.mustChangePassword && path !== "/change-password")
      router.replace("/change-password");
    else if (
      isAuthenticated &&
      !tenantSession?.mustChangePassword &&
      (path === "/login" || path === "/change-password") &&
      currentUser
    )
      router.replace(defaultPathForModules());
    else if (!isAuthenticated && (path === "/change-password" || !isStarterPath))
      router.replace("/login");
  }, [authReady, currentUser, isAuthenticated, isStarterPath, modules, path, router, tenantSession]);

  const updateRecords = (transform: (current: DemoRecord[]) => DemoRecord[]) => {
    setRecordsByTenant((current) => ({
      ...current,
      [tenantIndex]: transform(current[tenantIndex] ?? []),
    }));
  };

  // Leads, payments, tax invoices, credit notes, quotations, proforma invoices, and outreach are
  // persisted through the tenant API. Other kinds stay browser-memory preview data.
  const businessDataTenant =
    isAuthenticated && tenantSession && !tenantSession.mustChangePassword ? tenantSession.slug : null;
  useEffect(() => {
    if (!businessDataTenant || !tenantSession) return;
    void loadSignatureStamps()
      .then(setSignatureStamps)
      .catch(() => setSignatureStamps([]));
    if (tenantSession.role !== "Company admin") {
      setLiveMembers([]);
      return;
    }
    void loadWorkspaceUsers()
      .then((users) => {
        setLiveMembers(
          users.map((user) => ({
            id: user.id,
            name: user.name,
            email: user.email,
            modules: [],
            featurePaths: user.featurePaths,
            role: user.role === "company_admin" ? "Company admin" : "Employee",
          })),
        );
        setAdminError("");
      })
      .catch((error: unknown) => {
        setAdminError(error instanceof TenantApiError ? error.message : "Administration data is unavailable.");
      });
  }, [businessDataTenant, tenantSession]);
  useEffect(() => {
    if (!businessDataTenant) return;
    void tenantApi<{
      settings: {
        organizationName: string;
        organizationEmail: string;
        organizationRegion: string;
        currency: string;
        displayName: string;
        subdomain: string;
      };
    }>("/api/tenant/workspace-settings")
      .then((body) => {
        setOrganization({
          name: body.settings.organizationName,
          subdomain: body.settings.subdomain,
          email: body.settings.organizationEmail,
          region: body.settings.organizationRegion,
        });
        setWorkspaceConfig((current) => {
          const configuration = current[tenantConfigIdValue] ?? tenantConfiguration;
          return {
            ...current,
            [tenantConfigIdValue]: {
              ...configuration,
              currency: (body.settings.currency as typeof configuration.currency) || configuration.currency,
              appearance: {
                ...configuration.appearance,
                workspaceDisplayName: body.settings.displayName,
              },
              organization: {
                subdomain: body.settings.subdomain,
                email: body.settings.organizationEmail,
                region: body.settings.organizationRegion,
              },
            },
          };
        });
      })
      .catch(() => undefined);
    void fetchWorkspaceAppearance()
      .then((body) => {
        if (!body.persisted) return;
        setWorkspaceConfig((current) => {
          const configuration = current[tenantConfigIdValue] ?? tenantConfiguration;
          return {
            ...current,
            [tenantConfigIdValue]: {
              ...configuration,
              appearance: body.appearance,
            },
          };
        });
      })
      .catch(() => undefined);
    void fetchLeadPipeline()
      .then((body) => setLeadStages(body.stages))
      .catch(() => setLeadStages([...primaryStages]));
  }, [businessDataTenant, tenantConfigIdValue]);
  const [dataSync, setDataSync] = useState<{ state: "loading" | "ready" | "error"; syncedAt: string | null }>({
    state: "loading",
    syncedAt: null,
  });
  const [dataReload, setDataReload] = useState(0);
  const [creditNotesError, setCreditNotesError] = useState("");
  useEffect(() => {
    if (!businessDataTenant) return;
    const controller = new AbortController();
    setDataSync((current) => (current.syncedAt ? current : { state: "loading", syncedAt: null }));
    void Promise.allSettled([
      fetchLeadRecords(controller.signal),
      fetchPaymentRecords(controller.signal),
      fetchTaxInvoiceRecords(controller.signal),
      fetchCreditNoteRecords(controller.signal),
      fetchQuotationRecords(controller.signal),
      fetchProformaRecords(controller.signal),
      fetchOutreachRecords(controller.signal),
      fetchOutreachSettings(controller.signal),
      fetchCustomerRecords(controller.signal),
    ]).then(([leads, payments, invoices, creditNotes, quotations, proformas, outreach, outreachConfig, customers]) => {
      if (controller.signal.aborted) return;
      if (outreachConfig.status === "fulfilled") setOutreachSettings(outreachConfig.value);
      setCreditNotesError(
        creditNotes.status === "rejected"
          ? creditNotes.reason instanceof Error && creditNotes.reason.message
            ? creditNotes.reason.message
            : "Credit notes could not be loaded."
          : "",
      );
      // A failed read keeps the last rows that were loaded from the database; it never falls back
      // to sample data.
      setRecordsByTenant((current) => {
        const existing = current[0] ?? [];
        return {
          ...current,
          0: [
            ...(leads.status === "fulfilled"
              ? leads.value
              : existing.filter((record) => record.kind === "Lead")),
            ...(payments.status === "fulfilled"
              ? payments.value
              : existing.filter((record) => record.kind === "Payment")),
            ...(invoices.status === "fulfilled"
              ? invoices.value
              : existing.filter((record) => record.kind === "Tax invoice")),
            ...(creditNotes.status === "fulfilled"
              ? creditNotes.value
              : existing.filter((record) => record.kind === "Credit note")),
            ...(quotations.status === "fulfilled"
              ? quotations.value
              : existing.filter((record) => record.kind === "Quotation")),
            ...(proformas.status === "fulfilled"
              ? proformas.value
              : existing.filter((record) => record.kind === "Proforma invoice")),
            ...(outreach.status === "fulfilled"
              ? outreach.value
              : existing.filter((record) => record.kind === "Introduction")),
            ...(customers.status === "fulfilled"
              ? customers.value
              : existing.filter((record) =>
                  ["Account", "Contact", "Product", "Service"].includes(record.kind),
                )),
            ...existing.filter(
              (record) =>
                record.kind !== "Lead" &&
                record.kind !== "Payment" &&
                record.kind !== "Tax invoice" &&
                record.kind !== "Credit note" &&
                record.kind !== "Quotation" &&
                record.kind !== "Proforma invoice" &&
                record.kind !== "Introduction" &&
                record.kind !== "Account" &&
                record.kind !== "Contact" &&
                record.kind !== "Product" &&
                record.kind !== "Service",
            ),
          ],
        };
      });
      setDashboardRevision((value) => value + 1);
      const failed = [leads, payments, invoices, creditNotes, quotations, proformas, outreach, outreachConfig, customers].some(
        (result) =>
          result.status === "rejected" &&
          !(result.reason instanceof TenantApiError && result.reason.status === 403),
      );
      setDataSync((current) =>
        failed
          ? { state: "error", syncedAt: current.syncedAt }
          : { state: "ready", syncedAt: new Date().toISOString() },
      );
    });
    return () => controller.abort();
  }, [businessDataTenant, dataReload]);
  // Leads, tax invoices, and payments can change outside this page (for example a payment
  // marked Received changes an invoice's payment status), so re-read them when opening these areas.
  const inLeadsSection =
    path.startsWith("/leads") ||
    path.startsWith("/sales-documents/tax-invoices") ||
    path.startsWith("/sales-documents/credit-notes") ||
    path.startsWith("/finance");
  const leadsSectionSeen = useRef(false);
  useEffect(() => {
    // Pick up changes made elsewhere each time the Leads section is opened.
    if (!leadsSectionSeen.current) {
      leadsSectionSeen.current = true;
      return;
    }
    if (inLeadsSection) setDataReload((value) => value + 1);
  }, [inLeadsSection]);
  const inCustomersSection = path.startsWith("/customers");
  const customersSectionSeen = useRef(false);
  useEffect(() => {
    if (!customersSectionSeen.current) {
      customersSectionSeen.current = true;
      return;
    }
    if (inCustomersSection) setDataReload((value) => value + 1);
  }, [inCustomersSection]);

  const notifyFailure = (error: unknown, fallback: string) =>
    notify(error instanceof Error && error.message ? error.message : fallback);

  // A saved outreach is added to the loaded records, or replaces the copy already there.
  const applyOutreachRecord = (saved: DemoRecord) => {
    updateRecords((current) =>
      current.some((item) => sameRecord(item, saved))
        ? current.map((item) => (sameRecord(item, saved) ? saved : item))
        : [saved, ...current],
    );
    setSelectedRecord((current) => (current && sameRecord(current, saved) ? saved : current));
    setDashboardRevision((value) => value + 1);
  };

  const applyServerRecord = (updated: DemoRecord) => {
    updateRecords((current) => current.map((item) => (sameRecord(item, updated) ? updated : item)));
    setSelectedRecord((current) => (current && sameRecord(current, updated) ? updated : current));
    setDashboardRevision((value) => value + 1);
  };

  const updateLeadOnServer = async (record: DemoRecord, patch: Parameters<typeof updateLeadRecord>[1], success: string) => {
    try {
      applyServerRecord(await updateLeadRecord(record.id, patch));
      setDataReload((value) => value + 1);
      notify(success);
      return true;
    } catch (error) {
      notifyFailure(error, "The lead could not be saved.");
      return false;
    }
  };

  const openCreate = (kind = "Lead") => {
    if (kind === "E-Invoice") {
      navigate("/operations/e-invoice/generate");
      return;
    }
    if (kind === "E-Waybill") {
      navigate("/operations/e-waybill/generate");
      return;
    }
    if (kind === "Proforma invoice") {
      setProformaPrefill(null);
      setProformaFormOpen(true);
      return;
    }
    if (kind === "Quotation") {
      setQuotationFormOpen(true);
      return;
    }
    if (kind === "Tax invoice") {
      setInvoiceFormOpen(true);
      return;
    }
    if (kind === "Credit note") {
      setCreditNoteFormOpen(true);
      return;
    }
    setSelectedKind(kind);
    setDialog("create");
  };

  const openRecord = (record: DemoRecord) => {
    setSelectedRecord(record);
    setDialog("detail");
    setSearchOpen(false);
  };

  const openEdit = (record: DemoRecord) => {
    setSelectedRecord(record);
    setSelectedKind("Lead");
    setDialog("edit");
  };

  const exportCsv = (rows: DemoRecord[]) => {
    const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    if (rows.length > 0 && rows.every((row) => row.kind === "Lead")) {
      const headers = [
        "Lead ID",
        "First name",
        "Last name",
        "Email",
        "Phone",
        "Purpose",
        "Request for",
        "Organization",
        "Address",
        "Created at",
        "WhatsApp status",
        "Country ISO",
        "Origin",
        "Lead type",
        "Assigned to",
        "Status",
        "Estimated value",
      ];
      const csv = [
        headers.map(escape).join(","),
        ...rows.map((row) => {
          const lead = row.leadDetails;
          return [
            row.id,
            lead?.firstName,
            lead?.lastName,
            lead?.email,
            lead?.phone,
            lead?.purpose,
            lead?.requestFor,
            lead?.organization ?? row.name,
            lead?.address,
            lead?.createdAt,
            lead?.whatsappStatus,
            lead?.countryIso,
            lead?.origin,
            leadDirectionValue(lead?.leadDirection),
            row.owner,
            row.status,
            row.amount.toFixed(2),
          ]
            .map(escape)
            .join(",");
        }),
      ].join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `leads-${localCalendarDate(new Date())}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      notify(`${rows.length} ${rows.length === 1 ? "lead" : "leads"} exported as CSV`);
      return;
    }
    const csv = [
      "ID,Name,Details,Status,Owner,Amount,Updated",
      ...rows.map((row) =>
        [row.id, row.name, row.detail, row.status, row.owner, row.amount, row.updated]
          .map(escape)
          .join(","),
      ),
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "crms-demo-records.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    notify("Demo records exported as CSV");
  };

  const readLeadForm = (data: FormData) => ({
    firstName: String(data.get("firstName") ?? "").trim(),
    lastName: String(data.get("lastName") ?? "").trim(),
    email: String(data.get("email") ?? "").trim(),
    phone: String(data.get("phone") ?? "").trim(),
    purpose: String(data.get("purpose") ?? "").trim(),
    requestFor: String(data.get("requestFor") ?? "").trim(),
    organization: String(data.get("organization") ?? "").trim(),
    address: String(data.get("address") ?? "").trim(),
    countryIso: String(data.get("countryIso") ?? "IN").trim().toUpperCase(),
    origin: String(data.get("origin") ?? "Manual entry"),
    leadDirection: String(data.get("leadDirection") ?? ""),
  });

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    if (["Account", "Contact", "Product", "Service"].includes(selectedKind)) {
      setSaving(true);
      try {
        const catalogKind = String(data.get("catalogKind") ?? selectedKind);
        const record = await createCustomerRecord(
          selectedKind === "Product" || selectedKind === "Service" ? catalogKind : selectedKind,
          {
            name: String(data.get("name") ?? "").trim(),
            firstName: String(data.get("name") ?? "").trim(),
            detail: String(data.get("detail") ?? "").trim(),
            email: String(data.get("email") ?? "").trim(),
            phone: String(data.get("phone") ?? "").trim(),
            amount: String(data.get("amount") ?? "").trim() || "0",
          },
        );
        updateRecords((current) => [record, ...current]);
        setDialog(null);
        setSearch("");
        notify(`${selectedKind} saved to your workspace`);
      } catch (error) {
        notifyFailure(error, `The ${selectedKind.toLowerCase()} could not be saved.`);
      } finally {
        setSaving(false);
      }
      return;
    }
    if (selectedKind === "Lead" || selectedKind === "Payment") {
      setSaving(true);
      try {
        const amount = String(data.get("amount") ?? "").trim();
        const record =
          selectedKind === "Lead"
            ? await createLeadRecord({ ...readLeadForm(data), amount })
            : await createPaymentRecord({
                name: String(data.get("name") ?? "").trim(),
                detail: String(data.get("detail") ?? "").trim(),
                amount,
                // A linked invoice decides the lead, so the lead select only applies without one.
                ...(data.get("taxInvoiceId")
                  ? { taxInvoiceCode: String(data.get("taxInvoiceId")) }
                  : data.get("leadId")
                    ? { leadCode: String(data.get("leadId")) }
                    : {}),
              });
        updateRecords((current) => [record, ...current]);
        if (record.taxInvoiceId || selectedKind === "Lead") setDataReload((value) => value + 1);
        setDashboardRevision((value) => value + 1);
        setDialog(null);
        setSearch("");
        if (selectedKind === "Lead") setFilter("All statuses");
        notify(`${selectedKind} saved to your workspace`);
      } catch (error) {
        notifyFailure(error, `The ${selectedKind.toLowerCase()} could not be saved.`);
      } finally {
        setSaving(false);
      }
      return;
    }
    const name = String(data.get("name") ?? "").trim();
    if (!name) return;
    const record: DemoRecord = {
      id: `${selectedKind.slice(0, 2).toUpperCase()}-${String(Date.now()).slice(-6)}`,
      name,
      detail: String(data.get("detail") ?? "Demo workspace record"),
      status: "Draft",
      owner: currentUser?.name ?? "Workspace user",
      ...(currentUser ? { ownerId: currentUser.id } : {}),
      amount: Number(data.get("amount") ?? 0) || 0,
      updated: "Just now",
      kind: selectedKind,
      createdAt: new Date().toISOString(),
      ...(data.get("leadId") ? { leadId: String(data.get("leadId")) } : {}),
    };
    updateRecords((current) => [record, ...current]);
    setDialog(null);
    setSearch("");
    notify(`${selectedKind} added to this demo view`);
  };

  const handleUpdateLead = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedRecord || saving) return;
    const data = new FormData(event.currentTarget);
    setSaving(true);
    const saved = await updateLeadOnServer(
      selectedRecord,
      { ...readLeadForm(data), amount: String(data.get("amount") ?? "").trim() },
      "Lead updated",
    );
    setSaving(false);
    if (saved) setDialog(null);
  };

  const changeRecordStatus = (record: DemoRecord, status: string) => {
    if (record.kind === "Tax invoice" || record.kind === "Credit note") return;
    if (record.kind === "Lead") {
      void updateLeadOnServer(record, { status }, "Lead status updated");
      return;
    }
    if (record.kind === "Quotation") {
      if (status !== "Sent" && status !== "Accepted" && status !== "Rejected") return;
      void (async () => {
        try {
          if (status === "Sent") {
            await deliverQuotationPdf(
              record,
              {
                name: organization.name || appearance.workspaceDisplayName,
                email: organization.email,
              },
              signatureStamps,
            );
          }
          const updated = await moveQuotation(record.id, status);
          applyServerRecord(updated);
          setQuotationSection(status === "Sent" ? "issued" : quotationSection);
          setDataReload((value) => value + 1);
          notify(
            status === "Sent"
              ? `Quotation ${updated.id} sent to ${updated.quotation?.email || "the customer"}`
              : `Quotation ${updated.id} ${status === "Accepted" ? "accepted" : "denied"}`,
          );
        } catch (error) {
          notifyFailure(error, "The quotation status could not be saved.");
        }
      })();
      return;
    }
    if (record.kind === "Proforma invoice") {
      if (status !== "Issued" && status !== "Cancelled") return;
      void moveProforma(record.id, status)
        .then((updated) => {
          applyServerRecord(updated);
          setDataReload((value) => value + 1);
          notify(`Proforma invoice ${updated.id} ${status === "Issued" ? "issued" : "cancelled"}`);
        })
        .catch((error: unknown) => notifyFailure(error, "The proforma invoice status could not be saved."));
      return;
    }
    if (record.kind === "Introduction") {
      if (status !== "Sent") return;
      void markOutreachSent(record.id)
        .then((updated) => {
          applyServerRecord(updated);
          setDataReload((value) => value + 1);
          notify(`Sales outreach ${updated.id} marked as sent`);
        })
        .catch((error: unknown) => notifyFailure(error, "The outreach status could not be saved."));
      return;
    }
    if (record.kind === "Payment") {
      void updatePaymentStatus(record.id, status)
        .then((updated) => {
          applyServerRecord(updated);
          if (updated.taxInvoiceId) setDataReload((value) => value + 1);
          notify("Payment status updated");
        })
        .catch((error: unknown) => notifyFailure(error, "The payment could not be saved."));
      return;
    }
    if (
      (record.kind === "Account" ||
        record.kind === "Contact" ||
        record.kind === "Product" ||
        record.kind === "Service") &&
      (status === "Active" || status === "Inactive")
    ) {
      void updateCustomerStatus(record.kind, record.id, status)
        .then((updated) => {
          applyServerRecord(updated);
          notify(`${record.kind} marked ${status.toLowerCase()}`);
        })
        .catch((error: unknown) => notifyFailure(error, `The ${record.kind.toLowerCase()} could not be saved.`));
      return;
    }
    if (isPersistedKind(record.kind)) return;
    updateRecords((current) =>
      current.map((item) =>
        item.id === record.id ? { ...item, status, updated: "Just now" } : item,
      ),
    );
    setSelectedRecord({ ...record, status, updated: "Just now" });
    notify("Status updated in this demo view");
  };

  const issueDemoInvoice = (record: DemoRecord) => {
    if (record.kind !== "Tax invoice" || record.status !== "Draft") return;
    const issuedAt = new Date().toISOString();
    updateRecords((current) =>
      current.map((item) =>
        item.id === record.id && item.kind === "Tax invoice" && item.status === "Draft"
          ? { ...item, status: "Issued", issuedAt, updated: "Just now" }
          : item,
      ),
    );
    setSelectedRecord({ ...record, status: "Issued", issuedAt, updated: "Just now" });
    notify("Demo invoice marked as issued");
  };

  const setLeadRecycled = (record: DemoRecord, deleted: boolean) => {
    if (record.kind !== "Lead") return;
    const restoredStatus = !deleted && ["Archived", "Deleted"].includes(record.status) ? "Pending" : null;
    void updateLeadOnServer(
      record,
      { deleted, ...(restoredStatus ? { status: restoredStatus } : {}) },
      deleted ? "Lead moved to Recycle bin" : "Lead restored",
    ).then((saved) => {
      if (!saved) return;
      setPage(0);
      setFilter("All statuses");
    });
  };

  if (path.startsWith("/raise-complaint/")) {
    return <RaiseComplaintPage slug={path.slice("/raise-complaint/".length)} />;
  }

  if ((!authReady && (!isStarterPath || path === "/change-password")) || (path === "/login" && !workspaceConfigReady)) {
    return (
      <main className="auth-check-screen" role="status">
        Checking access…
      </main>
    );
  }

  if (isAuthenticated && tenantSession?.workspace?.access === "blocked") {
    return <BlockedWorkspace state={tenantSession.workspace} onLogOut={logOut} />;
  }

  if (isStarterPath || (authReady && !isAuthenticated)) {
    return (
      <EntryExperience
        path={!isAuthenticated && (!isStarterPath || path === "/change-password") ? "/login" : path}
        step={onboardingStep}
        setStep={setOnboardingStep}
        done={onboardingDone}
        setDone={setOnboardingDone}
        draft={onboardingDraft}
        setDraft={setOnboardingDraft}
        onNavigate={navigate}
        onAuthenticate={authenticateTenant}
        onChangePassword={completePasswordChange}
      />
    );
  }

  if (
    !hasModuleAccessForRoute(path, activeModule, effectiveModules) ||
    (() => {
      const group = groups.find((item) => item.items.some((entry) => navItemMatches(entry, path)));
      const feature = group?.items.find((item) => navItemMatches(item, path));
      return Boolean(group && feature && !hasFeatureAccess(group.id, path, feature.moduleId));
    })() ||
    (role === "Employee" && isSettings && path !== "/settings/profile") ||
    (path === "/support" &&
      role === "Employee" &&
      Boolean(currentUser?.featurePaths) &&
      !currentUser?.featurePaths?.includes("/support")) ||
    (isSettings &&
      path !== "/settings" &&
      path !== "/settings/profile" &&
      !settingsCategories.some((category) => settingPath(category.key) === path)) ||
    (role !== "Company admin" && isAdmin)
  ) {
    return (
      <UnavailablePage tenantName={appearance.workspaceDisplayName} path={path} onBack={() => navigate(homePath)} />
    );
  }

  const pageDefinition = pageDefinitions[path];
  const isDashboard = path === "/dashboard";
  const tourPage = isDashboard ? "dashboard" : path === "/leads" ? "leads" : path === "/lead-journey" ? "journey" : path === "/sales-documents/introductions" ? outreachFormOpen ? "outreach-form" : "outreach" : path === "/sales-documents/quotations" ? quotationFormOpen ? "quotation-form" : "quotation" : path === "/sales-documents/proforma-invoices" ? proformaFormOpen ? "proforma-form" : "proforma" : path === "/sales-documents/tax-invoices/generate" || (path === "/sales-documents/tax-invoices" && invoiceFormOpen) ? "tax-form" : path === "/sales-documents/tax-invoices" ? "tax" : path === "/operations/e-invoice" ? "einvoice" : path === "/operations/e-invoice/generate" ? "einvoice-form" : path === "/operations/e-waybill" ? "ewaybill" : path === "/operations/e-waybill/generate" ? "ewaybill-form" : path === "/operations/delivery-challans" ? "challan" : path === "/operations/order-tracking" ? orderFormOpen ? "order-form" : "order" : "general";
  const isSettingsRoot = path === "/settings";
  const settingKey = settingKeyFromPath(path);
  const setting =
    settingsCategories.find((item) => item.key === settingKey) ?? settingsCategories[0]!;

  return (
    <CurrencyContext.Provider value={tenantConfiguration.currency}>
      <div
        className="workspace-frame"
        data-sidebar-collapsed={sidebarCollapsed}
        data-theme-mode={appearance.themeMode}
        data-corner-preset={appearance.cornerPreset}
        data-density={appearance.density}
        data-background-type={appearance.backgroundType}
        data-background-scope={appearance.backgroundScope}
        data-current-page={isDashboard ? "dashboard" : "workspace"}
        style={workspaceThemeStyle}
        onClickCapture={(event) => {
          const element = event.target;
          if (!(element instanceof Element)) return;
          const anchor = element.closest("a[href]");
          if (
            !(anchor instanceof HTMLAnchorElement) ||
            anchor.target ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          const destination = new URL(anchor.href, window.location.href);
          if (destination.origin !== window.location.origin) return;
          event.preventDefault();
          navigate(`${destination.pathname}${destination.search}${destination.hash}`);
        }}
      >
        <link rel="icon" href={appearanceAssetUrls.favicon ?? "/favicon.ico"} />
        {mobileNavOpen && (
          <button
            aria-label="Close navigation"
            className="mobile-scrim"
            onClick={() => setMobileNavOpen(false)}
          />
        )}
        <aside
          id="workspace-sidebar"
          className={`workspace-sidebar ${mobileNavOpen ? "is-mobile-open" : ""}`}
          aria-label="Main navigation"
        >
          <div className="sidebar-heading">
          <Link className="brand-lockup" href={homePath} aria-label="CRMS workspace home">
            {appearanceAssetUrls.logo ? (
              <img
                className="brand-company-logo"
                src={appearanceAssetUrls.logo}
                alt={`${appearance.workspaceDisplayName} logo`}
              />
            ) : (
              <span className="brand-mark">{appearance.workspaceDisplayName.slice(0, 1).toUpperCase()}</span>
            )}
            <span>
              <strong title={appearance.workspaceDisplayName}>{appearance.workspaceDisplayName}</strong>
              <small>{tenant.plan} plan</small>
            </span>
          </Link>
          <button className="sidebar-toggle" type="button" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-controls="workspace-sidebar" aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" /><path className="sidebar-toggle-arrow" d="m15 9-3 3 3 3" /></svg>
          </button>
          <button className="sidebar-mobile-close" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)}>×</button>
          </div>
          <div className="tenant-summary">
            <span className="tenant-avatar">{appearance.workspaceDisplayName.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase()}</span>
            <div className="tenant-summary-details">
              <strong className="tenant-summary-name">{appearance.workspaceDisplayName}</strong>
              <span title={tenantConfiguration.organization.email}>{tenantConfiguration.organization.region} · {tenantConfiguration.organization.email}</span>
              <span title={tenantConfiguration.organization.subdomain}>{tenantConfiguration.organization.subdomain}</span>
            </div>
          </div>
          <div className="sidebar-divider" />
          <nav className="nav-groups">
            {[...new Set(visibleNavGroups.map((group) => group.section))].map((section) => (
              <div className="nav-section" key={section}>
                <div className="nav-section-label">{section}</div>
                {visibleNavGroups
                  .filter((group) => group.section === section)
                  .map((group) => {
                    const items =
                      group.id === "settings" && role === "Employee"
                        ? group.items.filter(
                            (item) =>
                              item.path === "/settings/profile" ||
                              item.path === "/complaints",
                          )
                        : group.items;
                    if (group.flat) {
                      return items.map((item) => (
                        <section
                          className={`nav-group ${path === item.path ? "active" : ""}`}
                          key={item.path}
                        >
                          <Link
                            className="nav-group-trigger"
                            href={item.path}
                            aria-current={path === item.path ? "page" : undefined}
                            title={item.label}
                            onClick={() => setMobileNavOpen(false)}
                          >
                            <span className="nav-icon" aria-hidden="true">
                              {item.icon ?? group.icon}
                            </span>
                            <span className="nav-label">{item.label}</span>
                          </Link>
                        </section>
                      ));
                    }
                    const isActive = activeGroup === group.id;
                    const hasSubitems = items.length > 1;
                    const expanded = isActive && hasSubitems && !sidebarCollapsed;
                    return (
                      <section className={`nav-group ${isActive ? "active" : ""}`} key={group.id}>
                        <button
                          className="nav-group-trigger"
                          aria-expanded={hasSubitems ? expanded : undefined}
                          title={group.label}
                          onClick={() => {
                            if (sidebarCollapsed && hasSubitems) {
                              setSidebarCollapsed(false);
                              if (!isActive) navigate(items[0]?.path ?? "/dashboard");
                              return;
                            }
                            if (items.length === 1) navigate(items[0]!.path);
                            else if (isActive) navigate("/dashboard");
                            else navigate(items[0]?.path ?? "/dashboard");
                            setMobileNavOpen(false);
                          }}
                        >
                          <span className="nav-icon" aria-hidden="true">
                            {group.icon}
                          </span>
                          <span className="nav-label">{group.label}</span>
                          {hasSubitems && <span className="nav-chevron" aria-hidden="true" />}
                        </button>
                        {expanded && (
                          <div
                            className={`nav-subitems ${group.id === "admin" ? "nav-subitems-admin" : ""}`}
                          >
                            {items.map((item) =>
                              item.children ? (
                                <div className="nav-subitems-nested" key={item.path}>
                                  <span className="nav-subitems-nested-label">
                                    {item.icon && (
                                      <span className="nav-subitem-icon" aria-hidden="true">
                                        {item.icon}
                                      </span>
                                    )}
                                    {item.label}
                                  </span>
                                  {item.children.map((child) => (
                                    <Link
                                      className={path === child.path ? "current" : ""}
                                      href={child.path}
                                      key={child.path}
                                      onClick={() => setMobileNavOpen(false)}
                                    >
                                      {child.label}
                                    </Link>
                                  ))}
                                </div>
                              ) : (
                                <Link
                                  className={path === item.path ? "current" : ""}
                                  href={item.path}
                                  key={item.path}
                                  onClick={() => setMobileNavOpen(false)}
                                >
                                  {item.icon && (
                                    <span className="nav-subitem-icon" aria-hidden="true">
                                      {item.icon}
                                    </span>
                                  )}
                                  {item.label}
                                </Link>
                              ),
                            )}
                          </div>
                        )}
                      </section>
                    );
                  })}
              </div>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <Link
              className={`sidebar-help ${path === "/support" ? "current" : ""}`}
              href="/support"
              aria-label="Open help center"
              aria-current={path === "/support" ? "page" : undefined}
              onClick={() => setMobileNavOpen(false)}
            >
              <span className="help-dot">?</span>
              <span>
                <strong>Need a hand?</strong>
                <small>Contact platform support</small>
              </span>
              <span className="sidebar-help-open" aria-hidden="true">
                ↗
              </span>
            </Link>
            <div className="sidebar-footnote">Saved records stay available after refresh</div>
          </div>
        </aside>

        <div className="workspace-main">
          <header className={`workspace-topbar ${searchOpen ? "searching" : ""}`}>
            <button
              className="mobile-menu-button"
              aria-label="Open navigation"
              onClick={() => {
                setSidebarCollapsed(false);
                setMobileNavOpen(true);
              }}
            >
              ☰
            </button>
            <div className="crumbs">
              <span>
                {isDashboard
                  ? "Workspace"
                  : path === "/support"
                    ? "Help"
                    : groups.find((group) => group.id === activeGroup)?.label}
              </span>
              <i>/</i>
              <strong>
                {isDashboard ? "Overview" : isSettingsRoot ? "Settings" : titleFor(path)}
              </strong>
            </div>
            <div className="topbar-actions">
              <button type="button" className="workspace-tour-help" onClick={() => setTourReplay((value) => value + 1)}>Take a tour</button>
              <WorkspaceSearch
                inputRef={searchInputRef}
                open={searchOpen}
                onOpenChange={setSearchOpen}
                onNavigate={navigate}
              />
              {effectiveModules.includes("leads") && (
                <div className="popover-anchor">
                  <button
                    type="button"
                    className={`icon-button notification-button ${notificationsOpen ? "is-open" : ""}`}
                    aria-label="Notifications"
                    aria-expanded={notificationsOpen}
                    onClick={() => {
                      setNotificationsOpen(!notificationsOpen);
                      setProfileOpen(false);
                    }}
                  >
                    <svg className="notification-bell" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                      <path d="M10 20a2 2 0 0 0 4 0" />
                    </svg>
                    <i className="notification-dot" aria-hidden="true" />
                  </button>
                  {notificationsOpen && (
                    <div className="small-popover">
                      <strong>Notifications</strong>
                      <p>2 updates need your attention.</p>
                      <button
                        onClick={() => {
                          setNotificationsOpen(false);
                          navigate("/leads/follow-ups");
                        }}
                      >
                        View follow-ups
                      </button>
                    </div>
                  )}
                </div>
              )}
              <div className="popover-anchor">
                <button
                  className="profile-button"
                  aria-expanded={profileOpen}
                  onClick={() => {
                    setProfileOpen(!profileOpen);
                    setNotificationsOpen(false);
                  }}
                >
                  <span className="profile-avatar">{currentUserInitials}</span>
                  <span className="profile-copy">
                    <strong>{currentUser?.name ?? "Workspace user"}</strong>
                    <small>{role}</small>
                  </span>
                  <span aria-hidden="true">⌄</span>
                </button>
                {profileOpen && (
                  <div className="small-popover profile-popover">
                    <strong>{currentUser?.name ?? "Workspace user"}</strong>
                    <p>{currentUser?.email}</p>
                    {role === "Employee" && (
                      <p>
                        Module access:{" "}
                        {effectiveModules
                          .map(
                            (id) => assignableModules.find((item) => item.id === id)?.label ?? id,
                          )
                          .join(", ") || "None"}
                      </p>
                    )}
                    <button onClick={() => navigate("/settings/profile")} type="button">
                      My profile
                    </button>
                    <button className="profile-sign-out" onClick={logOut} type="button">
                      Log out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main
            className="page-content"
            onClick={() => {
              if (searchOpen) setSearchOpen(false);
            }}
          >
            {tenantSession?.workspace ? <SubscriptionNotices state={tenantSession.workspace} /> : null}
            {path === "/settings/profile" ? (
              <ProfilePage
                user={currentUser}
                modules={effectiveModules}
                availableModules={assignableModules}
              />
            ) : isAdmin ? (
              <AdminPage
                section={
                  path === "/admin/logs/api"
                    ? "api-logs"
                    : path.startsWith("/admin/logs")
                      ? "logs"
                      : (path.split("/").at(-1) ?? "users")
                }
                members={workspaceMembers}
                error={adminError}
                stamps={signatureStamps}
                onStampsChange={setSignatureStamps}
                openCreateUser={() => setDialog("create-user")}
                openAccessUser={setAccessUser}
              />
            ) : path === "/sales-documents/quotations" ? (
              quotationFormOpen ? (
                <QuotationForm
                  leads={activeRecords.filter((item) => item.kind === "Lead")}
                  stamps={signatureStamps}
                  currency={tenantConfiguration.currency}
                  {...(quotationDraft ? { editing: quotationDraft } : {})}
                  onCancel={() => {
                    setQuotationFormOpen(false);
                    setQuotationDraft(null);
                  }}
                  onSave={async (record) => {
                    const built = buildQuotationRequest(record);
                    if ("error" in built) {
                      notify(built.error);
                      return;
                    }
                    try {
                      const saved = await saveQuotationDraft(quotationDraft?.id, built.request);
                      updateRecords((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
                      setQuotationFormOpen(false);
                      setQuotationDraft(null);
                      setQuotationSection("drafts");
                      setDataReload((value) => value + 1);
                      setProformaPromptCode(saved.id);
                      setProformaPromptError("");
                      setProformaPromptOpen(true);
                      notify(`Quotation ${saved.id} saved as a draft`);
                    } catch (error) {
                      notifyFailure(error, "The quotation could not be saved.");
                    }
                  }}
                  onSend={async (record) => {
                    const built = buildQuotationRequest(record);
                    if ("error" in built) {
                      notify(built.error);
                      return;
                    }
                    try {
                      const saved = await saveQuotationDraft(quotationDraft?.id, built.request);
                      await deliverQuotationPdf(
                        saved,
                        {
                          name: organization.name || appearance.workspaceDisplayName,
                          email: organization.email,
                        },
                        signatureStamps,
                      );
                      const sent = await moveQuotation(saved.id, "Sent");
                      updateRecords((current) => [sent, ...current.filter((item) => item.id !== sent.id)]);
                      setQuotationFormOpen(false);
                      setQuotationDraft(null);
                      setQuotationSection("issued");
                      setDataReload((value) => value + 1);
                      setProformaPromptCode(sent.id);
                      setProformaPromptError("");
                      setProformaPromptOpen(true);
                      notify(`Quotation ${sent.id} sent to ${sent.quotation?.email || "the customer"}`);
                    } catch (error) {
                      notifyFailure(error, "The quotation could not be sent.");
                    }
                  }}
                />
              ) : (
                <>
                <QuotationsList
                  reloadKey={dataReload}
                  section={quotationSection}
                  onSectionChange={setQuotationSection}
                  onCreate={() => {
                    setQuotationDraft(null);
                    setQuotationFormOpen(true);
                  }}
                  onOpen={openRecord}
                  onEdit={(record) => {
                    setQuotationDraft(record);
                    setQuotationFormOpen(true);
                  }}
                  onDelete={(record) => {
                    if (!window.confirm(`Delete draft ${record.id}? This cannot be undone.`)) return;
                    void removeQuotationDraft(record.id)
                      .then(() => {
                        updateRecords((current) => current.filter((item) => item.id !== record.id));
                        setDataReload((value) => value + 1);
                        notify(`Draft ${record.id} deleted`);
                      })
                      .catch((error: unknown) => notifyFailure(error, "The draft could not be deleted."));
                  }}
                  onSend={async (record) => {
                    try {
                      await deliverQuotationPdf(
                        record,
                        {
                          name: organization.name || appearance.workspaceDisplayName,
                          email: organization.email,
                        },
                        signatureStamps,
                      );
                      const sent = await moveQuotation(record.id, "Sent");
                      updateRecords((current) => [sent, ...current.filter((item) => item.id !== sent.id)]);
                      setQuotationSection("issued");
                      setDataReload((value) => value + 1);
                      notify(`Quotation ${sent.id} sent to ${sent.quotation?.email || "the customer"}`);
                    } catch (error) {
                      notifyFailure(error, "The quotation could not be sent.");
                    }
                  }}
                  onAccept={(record) => changeRecordStatus(record, "Accepted")}
                  onDeny={(record) => changeRecordStatus(record, "Rejected")}
                  onCreateOrder={(record) => navigate(`/operations/order-tracking?quotation=${encodeURIComponent(record.id)}`)}
                  onAskProforma={() => {
                    const quotations = activeRecords.filter(
                      (item) => item.kind === "Quotation" && item.status !== "Denied" && item.status !== "Rejected" && item.leadId,
                    );
                    if (quotations.length === 0) {
                      notify("Create a quotation with a lead before creating a proforma invoice.");
                      return;
                    }
                    setProformaPromptCode((current) =>
                      quotations.some((item) => item.id === current) ? current : quotations[0]!.id,
                    );
                    setProformaPromptError("");
                    setProformaPromptOpen(true);
                  }}
                />
                {proformaPromptOpen && (
                  <ProformaDecisionDialog
                    quotations={activeRecords.filter(
                      (item) =>
                        item.kind === "Quotation" &&
                        item.status !== "Rejected" &&
                        item.status !== "Denied" &&
                        item.leadId,
                    )}
                    selectedCode={proformaPromptCode}
                    busy={proformaPromptBusy}
                    error={proformaPromptError}
                    onSelect={setProformaPromptCode}
                    onClose={() => {
                      if (!proformaPromptBusy) setProformaPromptOpen(false);
                    }}
                    onDecision={(decision) => {
                      const quotation = activeRecords.find(
                        (item) => item.kind === "Quotation" && item.id === proformaPromptCode,
                      );
                      if (!quotation) {
                        setProformaPromptError("Choose a quotation first.");
                        return;
                      }
                      setProformaPromptBusy(true);
                      setProformaPromptError("");
                      void saveProformaDecision(quotation.id, decision)
                        .then((recorded) => {
                          setProformaPromptOpen(false);
                          switch (decision) {
                            case "no":
                              notify(`Proforma decision for ${quotation.id} recorded as No`);
                              return;
                            case "yes":
                              if (!recorded.leadCode) {
                                notify("This quotation has no lead, so a proforma invoice cannot be created.");
                                return;
                              }
                              setProformaPrefill({ leadId: recorded.leadCode, quotationId: recorded.quotationCode });
                              setProformaFormOpen(true);
                              navigate(
                                `/sales-documents/proforma-invoices?lead=${encodeURIComponent(recorded.leadCode)}&quotation=${encodeURIComponent(recorded.quotationCode)}`,
                              );
                              notify(`Proforma decision for ${quotation.id} recorded as Yes`);
                              return;
                            default: {
                              const exhaustive: never = decision;
                              return exhaustive;
                            }
                          }
                        })
                        .catch((error: unknown) => {
                          setProformaPromptError(
                            error instanceof Error ? error.message : "The proforma decision could not be saved.",
                          );
                        })
                        .finally(() => setProformaPromptBusy(false));
                    }}
                  />
                )}
                </>
              )
            ) : path === "/sales-documents/proforma-invoices" ? (
              proformaFormOpen ? (
              <QuotationForm
                proforma
                leads={activeRecords.filter((item) => item.kind === "Lead")}
                quotations={activeRecords.filter(
                  (item) => item.kind === "Quotation" && item.status !== "Rejected" && item.leadId,
                )}
                initialLeadId={proformaPrefill?.leadId ?? ""}
                initialQuotationId={proformaPrefill?.quotationId ?? ""}
                stamps={signatureStamps}
                currency={tenantConfiguration.currency}
                onCancel={() => {
                  setProformaFormOpen(false);
                  setProformaPrefill(null);
                }}
                onSave={async (record) => {
                  const built = buildProformaRequest(record);
                  if ("error" in built) {
                    notify(built.error);
                    return;
                  }
                  try {
                    const saved = await saveProforma(built.request);
                    updateRecords((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
                    setProformaFormOpen(false);
                    setProformaPrefill(null);
                    setDataReload((value) => value + 1);
                    notify(`Proforma invoice ${saved.id} saved`);
                  } catch (error) {
                    notifyFailure(error, "The proforma invoice could not be saved.");
                  }
                }}
              />
              ) : (
                <ProformaList
                  reloadKey={dataReload}
                  onCreate={() => {
                    setProformaPrefill(null);
                    setProformaFormOpen(true);
                  }}
                  onOpen={openRecord}
                />
              )
            ) : (invoiceFormOpen && path === "/sales-documents/tax-invoices") ||
              path === "/sales-documents/tax-invoices/generate" ? (
              <OrderInvoiceGenerate
                stamps={signatureStamps}
                quotations={activeRecords.filter((item) => item.kind === "Quotation")}
                onCancel={() => {
                  setInvoiceFormOpen(false);
                  if (path.endsWith("/generate")) navigate("/sales-documents/tax-invoices");
                }}
                onGenerated={(order) => {
                  setDataReload((value) => value + 1);
                  notify(
                    order.taxInvoice
                      ? `Tax invoice ${order.taxInvoice.code} generated for ${order.code}`
                      : `Invoice generated for ${order.code}`,
                  );
                }}
              />
            ) : path === "/operations/delivery-challans" ? (
              <DeliveryChallanPage
                leads={activeRecords.filter((record) => record.kind === "Lead")}
                companyName={appearance.workspaceDisplayName}
                stamps={signatureStamps}
                onNotify={notify}
              />
            ) : path === "/operations/e-invoice/generate" ? (
              <EInvoiceGenerate
                onDone={(created) => {
                  setDataReload((value) => value + 1);
                  navigate("/operations/e-invoice");
                  notify(`E-invoice ${created.code} registered for ${created.taxInvoice.code}`);
                }}
              />
            ) : path === "/operations/e-invoice" ? (
              <EInvoicesPage onNotify={notify} />
            ) : path === "/operations/e-waybill/generate" ? (
              <EWaybillGenerate
                onDone={(created) => {
                  setDataReload((value) => value + 1);
                  navigate("/operations/e-waybill");
                  notify(`E-way bill ${created.code} saved for ${created.taxInvoice.code}`);
                }}
              />
            ) : path === "/operations/e-waybill" ? (
              <EWaybillsPage onNotify={notify} />
            ) : isDashboard ? (
              <Dashboard
                refreshKey={dashboardRevision}
                userName={currentUser?.name ?? "Workspace user"}
                isAdmin={role === "Company admin"}
                canLeads={effectiveModules.includes("leads")}
                canReports={effectiveModules.includes("reports")}
                canFinance={effectiveModules.includes("finance")}
                onOpen={openRecord}
                onCreate={openCreate}
                navigate={navigate}
                leadStages={leadStages}
              />
            ) : path === "/lead-journey" ? (
              <>
                <PageHeading
                  eyebrow="LEADS"
                  title="Leads journey"
                  description="Select a lead to see its full journey: outreach, quotations, invoices, payments and dispatch documents in order."
                />
                <LeadJourneyPage
                  records={activeRecords}
                  refreshKey={dataReload}
                  onOpen={openRecord}
                  onArchive={(lead) => {
                    void updateLeadOnServer(lead, { journeyArchived: true }, "Lead journey archived");
                  }}
                />
              </>
            ) : isSettings || isSettingsRoot ? (
              <SettingsPage
                setting={setting}
                modules={modules}
                setModules={setModules}
                tenant={tenant}
                organization={organization}
                setOrganization={setOrganization}
                onSaveOrganization={saveOrganization}
                onLeadStagesSaved={setLeadStages}
                canConfigureSettings={role === "Company admin"}
                tenantKey={tenantConfigIdValue}
                appearance={appearance}
                appearanceAssetUrls={appearanceAssetUrls}
                onApplyAppearance={applyTenantAppearance}
                onResetAppearance={resetTenantAppearance}
                currency={tenantConfiguration.currency}
                setCurrency={updateTenantCurrency}
                moduleAccessManagedByPlatform={Boolean(tenantModuleAssignment)}
                canConfigureOrderTrackingWorkflow={
                  role === "Company admin" && tenant.modules.includes("operations")
                }
                saved={savedSettings}
                setSaved={setSavedSettings}
                notify={notify}
              />
            ) : path === "/reports/leads" || path === "/reports/sales" || path === "/reports/payments" || path === "/reports/customers" || path === "/reports/geography" ? (
              <TenantReportPage key={`${path}:${tenantConfiguration.currency}`} path={path} currency={tenantConfiguration.currency} onExport={exportCsv} onOpen={openRecord} />
            ) : isReports ? (
              <ReportPage
                definition={pageDefinition}
                records={activeRecords}
                onExport={() =>
                  exportCsv(
                    activeRecords.filter((record) =>
                      pageDefinition ? record.kind === pageDefinition.kind : true,
                    ),
                  )
                }
              />
            ) : path === "/sales-documents/credit-notes" && creditNoteFormOpen ? (
              <CreditNoteForm
                currency={tenantConfiguration.currency}
                onCancel={() => setCreditNoteFormOpen(false)}
                onIssued={(record) => {
                  updateRecords((current) => [record, ...current]);
                  setCreditNoteFormOpen(false);
                  setDataReload((value) => value + 1);
                  notify(`${record.id} issued`);
                }}
              />
            ) : path === "/sales-documents/tax-invoices" ||
              path === "/sales-documents/credit-notes" ? (
              <InvoiceRecords
                key={path}
                creditNotes={path.endsWith("credit-notes")}
                records={activeRecords}
                currency={tenantConfiguration.currency}
                onOpen={openRecord}
                onCreate={openCreate}
                onExport={exportCsv}
                {...(path.endsWith("credit-notes") && creditNotesError
                  ? { loadError: creditNotesError, onReload: () => setDataReload((value) => value + 1) }
                  : {})}
              />
            ) : path === "/sales-documents/introductions" ? (
              <SalesOutreachPage
                onFormChange={setOutreachFormOpen}
                leads={activeRecords.filter((record) => record.kind === "Lead")}
                currency={tenantConfiguration.currency}
                isAdmin={role === "Company admin"}
                settings={salesOutreachConfiguration}
                onUpdateSettings={updateSalesOutreachSettings}
                onSaved={applyOutreachRecord}
                onOpen={openRecord}
                reloadKey={dataReload}
                notify={notify}
              />
            ) : path === "/support" ? (
              <>
                <PageHeading
                  eyebrow="SUPPORT"
                  title="Help center"
                  description="Raise a complaint or query to Super Admin and follow replies on the live platform queue."
                />
                <SupportPage notify={notify} />
              </>
            ) : path === "/complaints" ? (
              <>
                <PageHeading
                  eyebrow="SUPPORT"
                  title="Lead complaints"
                  description="Leads raise complaints on the public company link. Company admins and employees review and resolve them here."
                />
                <ComplaintsPage
                  notify={notify}
                  intakePath={`/raise-complaint/${tenantSession?.slug ?? ""}`}
                  currentUserName={currentUser?.name ?? "Workspace user"}
                />
              </>
            ) : path === "/operations/order-tracking" ? (
              <OrderTrackingPage
                reloadKey={dataReload}
                defaultAssignee={currentUser?.name ?? ""}
                isAdmin={role === "Company admin"}
                canWrite
                onCreateTourChange={setOrderFormOpen}
                onNotify={notify}
              />
            ) : pageDefinition ? (
              <RecordsPage
                path={path}
                currentUserId={currentUser?.id}
                definition={pageDefinition}
                records={path === "/leads/recycle-bin" ? visibleRecords : activeRecords}
                filter={filter}
                setFilter={setFilter}
                search={search}
                setSearch={setSearch}
                page={page}
                setPage={setPage}
                onCreate={openCreate}
                onOpen={openRecord}
                onEdit={openEdit}
                onRecycle={setLeadRecycled}
                onExport={exportCsv}
                dataState={tenantSession ? dataSync.state : "ready"}
                syncedAt={dataSync.syncedAt}
                onReload={() => setDataReload((value) => value + 1)}
                leadStages={leadStages}
                {...(path === "/finance/payments"
                  ? {
                      onRemind: (record: DemoRecord) =>
                        notify(
                          `No reminder was sent to ${record.name.split(" · ")[0]}; notification delivery is not connected in this demo.`,
                        ),
                    }
                  : {})}
              />
            ) : (
              <UnavailablePage
                tenantName={appearance.workspaceDisplayName}
                path={path}
                onBack={() => navigate(homePath)}
              />
            )}
          </main>
          <WorkspaceTour key={`${tenant.slug}:${signedInUsername}:${activeModule}:${tourPage}`} storageKey={`crms-tour-v1:${tenant.slug}:${signedInUsername}:${activeModule}${tourPage === "dashboard" ? ":dashboard-v2" : tourPage === "general" ? "" : `:${tourPage}-v1`}`} replay={tourReplay} page={tourPage} />
        </div>

        {(dialog === "create" || dialog === "edit") && (
          <CreateDialog
            kind={selectedKind}
            leads={activeRecords.filter((item) => item.kind === "Lead")}
            invoices={activeRecords.filter((item) => item.kind === "Tax invoice" && item.status === "Issued")}
            record={dialog === "edit" ? (selectedRecord ?? undefined) : undefined}
            saving={saving}
            onClose={() => setDialog(null)}
            onSubmit={dialog === "edit" ? handleUpdateLead : handleCreate}
          />
        )}
        {dialog === "create-user" && (
          <CreateWorkspaceUserDialog
            onClose={() => setDialog(null)}
            features={assignableFeatures}
            onCreateUser={createWorkspaceUser}
          />
        )}
        {accessUser && (
          <ChangeWorkspaceUserAccessDialog
            user={accessUser}
            features={assignableFeatures}
            onClose={() => setAccessUser(null)}
            onSave={async (featurePaths) => {
              try {
                await updateWorkspaceUserAccess(accessUser.id, featurePaths);
                setLiveMembers(
                  (await loadWorkspaceUsers()).map((user) => ({
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    modules: [],
                    featurePaths: user.featurePaths,
                    role: user.role === "company_admin" ? "Company admin" : "Employee",
                  })),
                );
                setAccessUser(null);
                notify(`Updated access for ${accessUser.name}.`);
                return null;
              } catch (error: unknown) {
                return error instanceof TenantApiError ? error.message : "Access could not be saved.";
              }
            }}
          />
        )}
        {dialog === "detail" && selectedRecord && (
          <RecordDialog
            record={records.find((item) => sameRecord(item, selectedRecord)) ?? selectedRecord}
            stamps={signatureStamps}
            onClose={() => setDialog(null)}
            onStatusChange={changeRecordStatus}
            onIssueInvoice={issueDemoInvoice}
            leadStages={leadStages}
            onFollowUpChange={(record, followUp) => {
              void updateLeadOnServer(
                record,
                { followUp: followUp ?? null },
                followUp ? "Follow-up saved" : "Follow-up completed",
              );
            }}
            onCreateOrderFromQuotation={(record) => {
              setDialog(null);
              navigate(`/operations/order-tracking?quotation=${encodeURIComponent(record.id)}`);
            }}
          />
        )}
        {toast && (
          <div className="toast" role="status">
            <span>✓</span>
            {toast}
          </div>
        )}
      </div>
    </CurrencyContext.Provider>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="page-description">{description}</p>
      </div>
      {children && <div className="heading-actions">{children}</div>}
    </div>
  );
}

function Dashboard({
  refreshKey,
  userName,
  isAdmin,
  canLeads,
  canReports,
  canFinance,
  onOpen,
  onCreate,
  navigate,
  leadStages,
}: {
  refreshKey: number;
  userName: string;
  isAdmin: boolean;
  canLeads: boolean;
  canReports: boolean;
  canFinance: boolean;
  onOpen: (record: DemoRecord) => void;
  onCreate: (kind?: string) => void;
  navigate: (path: string) => void;
  leadStages: string[];
}) {
  const money = useMoneyFormatters();
  const [teamFollowUpsOpen, setTeamFollowUpsOpen] = useState(false);
  const [filters, setFilters] = useState<DashboardFilterState>(emptyDashboardFilters);
  const [retry, setRetry] = useState(0);
  const teamButtonRef = useRef<HTMLButtonElement>(null);
  const formatMoney = money.format;
  const timezone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const filterError = dashboardFilterError(filters);
  const query =
    (canLeads || canFinance) && !filterError ? buildDashboardQuery(filters, timezone) : null;
  const { summary, loading, error } = useDashboardSummary(query, refreshKey + retry);
  const showLoading = summary === null && !error;
  const count = (value: number | undefined) => (value === undefined ? "—" : String(value));
  const followUpsToday = summary?.today ?? "";
  const followUps = summary?.followUps.mine.map((lead) => leadToRecord(lead)) ?? [];
  const teamFollowUps = summary?.followUps.team.map((lead) => leadToRecord(lead)) ?? [];
  const recentLeads = summary?.recent.map((lead) => leadToRecord(lead)) ?? [];
  const stages = leadStages.slice(0, 6).map((label) => {
    const stage = summary?.stages.find((item) => item.status === label);
    return { label, count: stage?.count ?? 0, value: Number(stage?.value ?? 0) };
  });
  const pipelineTotal = Number(summary?.pipelineValue ?? 0);
  const openCount = summary?.openOpportunities ?? 0;
  const received = Number(summary?.paymentsReceived ?? 0);
  const followUpTimeLabel = (date: string, separator: string) =>
    `${date < followUpsToday ? "Overdue" : date === followUpsToday ? "Today" : ""}${
      date <= followUpsToday ? separator : ""
    }${date}`;
  return (
    <>
      <PageHeading
        eyebrow={`${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} · ${greetingForHour(new Date().getHours())}`}
        title={`Good to see you, ${userName.split(/\s+/)[0]}`}
        description="Here’s what needs your attention across the workspace today."
      >
        {canLeads && (
          <Button onClick={() => onCreate("Lead")} className="primary-button" data-tour="dashboard-new-lead">
            ＋ New lead
          </Button>
        )}
        {canReports && (
          <Button onClick={() => navigate("/reports/sales")} data-tour="dashboard-reports">
            View reports <span aria-hidden="true">↗</span>
          </Button>
        )}
      </PageHeading>
      {error && (
        <section className="panel dashboard-load-error" role="alert">
          <div>
            <strong>Dashboard data could not be loaded</strong>
            <p>{error}</p>
          </div>
          <Button onClick={() => setRetry((value) => value + 1)}>Try again</Button>
        </section>
      )}
      {canLeads && (
        <DashboardFilters
          state={filters}
          onChange={(changes) => setFilters((current) => ({ ...current, ...changes }))}
          options={summary?.filterOptions ?? { owners: [], statuses: [], sources: [] }}
          matching={summary?.matchingLeads ?? null}
          total={summary?.totalLeads ?? null}
          currencyCode={money.code}
          loading={loading}
          validationMessage={filterError}
        />
      )}
      {(canLeads || canFinance) && (
        <section
          className="metric-grid dashboard-metrics"
          aria-label="Workspace summary"
          aria-busy={loading}
        >
          {canLeads && (
            <Metric
              label="Total leads"
              value={count(summary?.matchingLeads)}
              note="Leads matching the selected filters"
            />
          )}
          {canLeads && (
            <Metric
              label="Open opportunities"
              value={count(summary?.openOpportunities)}
              note="Matching leads in the active pipeline"
            />
          )}
          {canLeads && (
            <Metric
              label="Conversion rate"
              value={summary ? `${summary.conversionRate}%` : "—"}
              note={`${summary?.convertedLeads ?? 0} converted leads in this view`}
            />
          )}
          {canLeads && (
            <Metric
              label="Pipeline value"
              value={summary ? formatMoney(pipelineTotal) : "—"}
              note="Estimated value of matching open leads"
            />
          )}
          {canLeads && (
            <Metric
              label="Scheduled follow-ups"
              value={count(summary?.followUps.total)}
              note="Matching open follow-ups assigned to you"
            />
          )}
          {canFinance && (
            <Metric
              label="Payments received"
              value={summary ? formatMoney(received) : "—"}
              note="Workspace-wide total; lead filters do not apply"
            />
          )}
        </section>
      )}
      {canLeads ? (
        <>
          <section className="panel dashboard-trend-panel">
            <PipelineValueChart stages={stages} totalValue={pipelineTotal} totalCount={openCount} />
          </section>
          <section className="dashboard-main-grid">
            <div className="panel action-panel">
              <div className="panel-heading">
                <div>
                  <h2>Upcoming follow-ups</h2>
                  <p className="dashboard-chart-subtitle">Your scheduled actions</p>
                </div>
                {isAdmin ? (
                  <button
                    type="button"
                    className="text-action"
                    ref={teamButtonRef}
                    onClick={() => setTeamFollowUpsOpen(true)}
                  >
                    Team follow-ups
                  </button>
                ) : (
                  <Link href="/leads/follow-ups">View all</Link>
                )}
              </div>
              <div className="followup-summary">
                <div>
                  <span>Overdue</span>
                  <strong>{count(summary?.followUps.overdue)}</strong>
                </div>
                <div>
                  <span>Today</span>
                  <strong>{count(summary?.followUps.today)}</strong>
                </div>
                <div>
                  <span>Upcoming</span>
                  <strong>{count(summary?.followUps.upcoming)}</strong>
                </div>
              </div>
              <div className="action-list">
                {followUps.map((lead) => (
                  <button className="action-row" key={lead.id} onClick={() => onOpen(lead)}>
                    <span className="action-main">
                      <strong>{lead.name}</strong>
                      <small>{lead.followUp!.action}</small>
                    </span>
                    <span className="action-time">{followUpTimeLabel(lead.followUp!.date, " - ")}</span>
                    <span className="row-arrow" aria-hidden="true">
                      ›
                    </span>
                  </button>
                ))}
                {!followUps.length && !showLoading && (
                  <EmptyState
                    title="No scheduled follow-ups"
                    text="Open a lead to schedule an action."
                  />
                )}
              </div>
            </div>
            <div className="panel pipeline-panel">
              <div className="panel-heading">
                <div>
                  <h2>Pipeline overview</h2>
                  <p className="pipeline-description">Open leads by stage</p>
                </div>
                <button className="text-action" onClick={() => navigate("/leads/pipeline")}>
                  Open pipeline <span aria-hidden="true">→</span>
                </button>
              </div>
              <div className="pipeline-list">
                {stages.map((stage) => {
                  const width = (stage.count / Math.max(1, openCount)) * 100;
                  return (
                    <div className="pipeline-stage" key={stage.label}>
                      <div>
                        <span>{stage.label}</span>
                        <strong>
                          {stage.count} {stage.count === 1 ? "lead" : "leads"}
                        </strong>
                      </div>
                      <div className="stage-track">
                        <span style={{ width: `${width}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="pipeline-total">
                <span>Total open pipeline</span>
                <strong>{formatMoney(pipelineTotal)}</strong>
              </div>
            </div>
          </section>
          {isAdmin && teamFollowUpsOpen && (
            <div
              className="modal-backdrop"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                  setTeamFollowUpsOpen(false);
                  teamButtonRef.current?.focus();
                }
              }}
            >
              <section
                className="modal-card team-followups-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="team-followups-title"
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setTeamFollowUpsOpen(false);
                    teamButtonRef.current?.focus();
                  }
                }}
              >
                <button
                  type="button"
                  className="modal-close"
                  aria-label="Close team follow-ups"
                  autoFocus
                  onClick={() => {
                    setTeamFollowUpsOpen(false);
                    teamButtonRef.current?.focus();
                  }}
                >
                  ×
                </button>
                <h2 id="team-followups-title">Team follow-ups</h2>
                <p className="modal-description">
                  Scheduled follow-ups assigned to employees in this workspace.
                </p>
                {teamFollowUps.length ? (
                  <div className="team-followups-list">
                    {teamFollowUps.map((lead) => (
                      <button
                        type="button"
                        className="team-followup-row"
                        key={lead.id}
                        onClick={() => {
                          setTeamFollowUpsOpen(false);
                          onOpen(lead);
                        }}
                      >
                        <span>
                          <strong>{lead.name}</strong>
                          <small>{lead.followUp!.action}</small>
                        </span>
                        <span>
                          <strong>{lead.owner}</strong>
                          <small>{followUpTimeLabel(lead.followUp!.date, " · ")}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="No team follow-ups"
                    text="Employee follow-ups will appear here when scheduled."
                  />
                )}
              </section>
            </div>
          )}
          <section className="panel recent-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">RECENTLY UPDATED</p>
                <h2>Recent opportunities</h2>
              </div>
              <Link href="/leads">
                View all leads <span aria-hidden="true">→</span>
              </Link>
            </div>
            <RecordsTable records={recentLeads} onOpen={onOpen} compact />
          </section>
        </>
      ) : (
        <section className="panel dashboard-access-note">
          <strong>This dashboard shows data only from modules assigned to your account.</strong>
          <p>Your company administrator manages which modules are available to you.</p>
        </section>
      )}
    </>
  );
}

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  return hour < 17 ? "Good afternoon" : "Good evening";
}

function PipelineValueChart({
  stages,
  totalValue,
  totalCount,
}: {
  stages: Array<{ label: string; count: number; value: number }>;
  totalValue: number;
  totalCount: number;
}) {
  const money = useMoneyFormatters();
  const [metric, setMetric] = useState<"value" | "count">("value");
  const [selected, setSelected] = useState<string | null>(null);
  const total = metric === "value" ? totalValue : totalCount;
  const format = (value: number) => (metric === "value" ? money.formatExact(value) : String(value));
  const maxValue = Math.max(...stages.map((stage) => stage[metric]));
  const rawStep = maxValue / 4;
  const magnitude = rawStep > 0 ? 10 ** Math.floor(Math.log10(rawStep)) : 1;
  const step =
    rawStep > 0
      ? Math.max(metric === "count" ? 1 : 0, Math.ceil(rawStep / magnitude) * magnitude)
      : 1;
  const max = step * 4;
  const plotTop = 25;
  const plotBottom = 185;
  const points = stages.map((stage, index) => ({
    ...stage,
    x: 150 + index * 154,
    y: plotBottom - (stage[metric] / max) * (plotBottom - plotTop),
  }));
  const path = points
    .map((point, index) => {
      if (index === 0) return `M${point.x},${point.y}`;
      const previous = points[index - 1]!;
      const midpoint = (previous.x + point.x) / 2;
      return `C${midpoint},${previous.y} ${midpoint},${point.y} ${point.x},${point.y}`;
    })
    .join(" ");
  const activePoint = points.find((point) => point.label === selected);

  return (
    <>
      <div className="chart-dashboard-header">
        <div>
          <p className="chart-kicker">
            PIPELINE OVERVIEW <span>·</span> CURRENT
          </p>
          <h2>{metric === "value" ? money.formatExact(total) : total}</h2>
          <p className="dashboard-chart-subtitle">
            {metric === "value" ? "Total open pipeline value" : "Open opportunities"}
          </p>
        </div>
        <div className="chart-metric-toggle" role="group" aria-label="Chart metric">
          <button
            type="button"
            aria-pressed={metric === "value"}
            onClick={() => setMetric("value")}
          >
            Value
          </button>
          <button
            type="button"
            aria-pressed={metric === "count"}
            onClick={() => setMetric("count")}
          >
            Leads
          </button>
        </div>
      </div>
      <div className="dashboard-trend-chart">
        <div className="chart-axis-caption">
          {metric === "value" ? `Pipeline value (${money.code})` : "Number of leads"}
        </div>
        <div className="chart-plot">
          <svg
            viewBox="0 0 960 238"
            role="img"
            aria-label={`Open pipeline ${metric} by sales stage`}
          >
            <defs>
              <linearGradient id="lead-chart-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" className="chart-fill-top" />
                <stop offset="100%" className="chart-fill-bottom" />
              </linearGradient>
            </defs>
            {[4, 3, 2, 1, 0].map((position) => {
              const tick = step * position;
              const y = plotBottom - (tick / max) * (plotBottom - plotTop);
              return (
                <g key={tick}>
                  <line x1="140" x2="935" y1={y} y2={y} className="chart-grid-line" />
                  <text x="130" y={y + 4} textAnchor="end" className="chart-axis-label">
                    {format(tick)}
                  </text>
                </g>
              );
            })}
            <path
              d={`${path} L${points.at(-1)!.x},${plotBottom} L${points[0]!.x},${plotBottom} Z`}
              className="chart-trend-area"
            />
            <path d={path} className="chart-trend-line" />
            {points.map((point) => (
              <g key={point.label}>
                <circle
                  cx={point.x}
                  cy={point.y}
                  r="4"
                  className="chart-trend-point"
                  onMouseEnter={() => setSelected(point.label)}
                  onMouseLeave={() => setSelected(null)}
                />
                <text x={point.x} y="218" textAnchor="middle" className="chart-month-label">
                  {point.label}
                </text>
              </g>
            ))}
          </svg>
          {activePoint && (
            <div
              className="chart-tooltip"
              role="status"
              style={{
                left: `${Math.max(12, Math.min(88, (activePoint.x / 960) * 100))}%`,
                top: `${Math.max(28, (activePoint.y / 238) * 100)}%`,
              }}
            >
              <strong>{activePoint.label}</strong>
              <span>
                Value <b>{money.formatExact(activePoint.value)}</b>
              </span>
              <span>
                Leads <b>{activePoint.count}</b>
              </span>
            </div>
          )}
        </div>
        <div className="chart-axis-caption chart-x-caption">Lead stage</div>
        <div className="chart-footer">
          <span className="chart-legend">
            <i aria-hidden="true" /> {metric === "value" ? "Open pipeline value" : "Open leads"}
          </span>
          <span>Demo data · {metric === "value" ? money.code : "Current pipeline"}</span>
        </div>
      </div>
      <div className="chart-stage-list" aria-label="Pipeline stage details">
        {stages.map((stage) => (
          <button
            type="button"
            key={stage.label}
            onFocus={() => setSelected(stage.label)}
            onBlur={() => setSelected(null)}
          >
            <span>{stage.label}</span>
            <strong>{format(stage[metric])}</strong>
          </button>
        ))}
      </div>
    </>
  );
}

function Metric({
  label,
  value,
  note,
  icon,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  icon?: string;
  tone?: string;
}) {
  return (
    <article className="metric-card">
      {icon && (
        <div className={`metric-icon ${tone}`} aria-hidden="true">
          {icon}
        </div>
      )}
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{note}</span>
    </article>
  );
}

function RecordsPage({
  path,
  currentUserId,
  definition,
  records,
  filter,
  setFilter,
  search,
  setSearch,
  page,
  setPage,
  onCreate,
  onOpen,
  onEdit,
  onRecycle,
  onExport,
  dataState,
  syncedAt,
  onReload,
  onRemind,
  leadStages,
}: {
  path: string;
  currentUserId: string | undefined;
  dataState: "loading" | "ready" | "error";
  syncedAt: string | null;
  onReload: () => void;
  definition: { title: string; description: string; kind: string; section: string };
  records: DemoRecord[];
  filter: string;
  setFilter: (value: string) => void;
  search: string;
  setSearch: (value: string) => void;
  page: number;
  setPage: (value: number) => void;
  onCreate: (kind?: string) => void;
  onOpen: (record: DemoRecord) => void;
  onEdit: (record: DemoRecord) => void;
  onRecycle: (record: DemoRecord, deleted: boolean) => void;
  onExport: (rows: DemoRecord[]) => void;
  onRemind?: (record: DemoRecord) => void;
  leadStages: string[];
}) {
  const { format: formatMoney } = useMoneyFormatters();
  const view = path === "/leads/pipeline" ? "pipeline" : "table";
  const isLeadPage = path.startsWith("/leads") && view === "table";
  const [originFilter, setOriginFilter] = useState("All origins");
  const [dateRange, setDateRange] = useState<LeadDatePreset>("All time");
  const [ownerFilter, setOwnerFilter] = useState("All users");
  const [leadPageSize, setLeadPageSize] = useState("10");
  const leadCount = records.filter((record) => record.kind === "Lead").length;
  const previousLeadCount = useRef(leadCount);
  useEffect(() => {
    if (previousLeadCount.current === leadCount) return;
    previousLeadCount.current = leadCount;
    setOriginFilter("All origins");
    setDateRange("All time");
    setOwnerFilter("All users");
    setPage(0);
  }, [leadCount, setPage]);
  let rows = records.filter(
    (record) =>
      record.kind === definition.kind ||
      (path === "/finance/outstanding" && record.kind === "Tax invoice") ||
      (path === "/customers/catalog" && record.kind === "Service"),
  );
  if (path === "/leads/mine")
    rows = rows.filter((row) => !!currentUserId && leadOwnerId(row) === currentUserId);
  if (path === "/leads/follow-ups") rows = rows.filter((row) => !!row.followUp);
  if (path === "/leads/recycle-bin") rows = rows.filter(isRecycledLead);
  if (path === "/finance/outstanding") rows = rows.filter((row) => row.status !== "Paid");
  rows = rows.filter((row) => {
    const lead = row.leadDetails;
    const searchableText = [
      row.name,
      row.detail,
      row.id,
      row.owner,
      lead?.firstName,
      lead?.lastName,
      lead?.email,
      lead?.phone,
      lead?.purpose,
      lead?.requestFor,
      lead?.organization,
      lead?.address,
      lead?.origin,
      lead?.leadDirection,
      lead?.countryIso,
      row.invoiceDetails?.flatMap((section) =>
        section.fields.map((field) => `${field.label} ${field.value}`),
      ),
    ]
      .join(" ")
      .toLowerCase();
    return searchableText.includes(search.toLowerCase());
  });
  if (filter !== "All statuses") rows = rows.filter((row) => row.status === filter);
  if (isLeadPage && originFilter !== "All origins")
    rows = rows.filter((row) => row.leadDetails?.origin === originFilter);
  if (isLeadPage && ownerFilter !== "All users")
    rows = rows.filter((row) => row.owner === ownerFilter);
  if (isLeadPage && dateRange !== "All time") {
    rows = rows.filter((row) => createdWithinPreset(row.leadDetails?.createdAt, dateRange));
  }
  const receivedTotal = rows
    .filter((row) => row.kind === "Payment" && row.status === "Received")
    .reduce((total, row) => total + row.amount, 0);
  const outstandingTotal = rows
    .filter((row) => row.kind === "Payment" && row.status !== "Received")
    .reduce((total, row) => total + row.amount, 0);
  const kindRecords = records.filter((record) => record.kind === definition.kind);
  const statuses =
    definition.kind === "Lead"
      ? leadStatusOptions(kindRecords, leadStages)
      : Array.from(new Set(kindRecords.map((record) => record.status)));
  const persistedPage = isPersistedKind(definition.kind);
  const showLoading = persistedPage && dataState === "loading" && kindRecords.length === 0;
  const loadFailed = persistedPage && dataState === "error";
  const leadFiltersActive =
    isLeadPage &&
    (!!search.trim() ||
      filter !== "All statuses" ||
      originFilter !== "All origins" ||
      ownerFilter !== "All users" ||
      dateRange !== "All time");
  const resetLeadFilters = () => {
    setSearch("");
    setFilter("All statuses");
    setOriginFilter("All origins");
    setDateRange("All time");
    setOwnerFilter("All users");
    setPage(0);
  };
  const syncedLabel = syncedAt
    ? `Synced ${new Intl.DateTimeFormat("en-IN", { timeStyle: "short" }).format(new Date(syncedAt))}`
    : "Syncing…";
  const todayDate = localCalendarDate(new Date());
  const pageSize = isLeadPage
    ? leadPageSize === "All"
      ? Math.max(1, rows.length)
      : Number(leadPageSize)
    : 6;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const visibleRows = rows.slice(page * pageSize, page * pageSize + pageSize);

  return (
    <>
      <PageHeading
        eyebrow={definition.section.toUpperCase()}
        title={definition.title}
        description={definition.description}
      >
        {definition.kind !== "Warranty" &&
          definition.kind !== "Receipt" &&
          (definition.kind !== "Lead" || path === "/leads/pipeline") && (
            <Button className="primary-button" onClick={() => onCreate(definition.kind)}>
              ＋ New {displayRecordKindLower(definition.kind)}
            </Button>
          )}
      </PageHeading>
      {path === "/finance/payments" && (
        <section className="payment-kpis" aria-label="Payment collection totals">
          <article>
            <span>Received</span>
            <strong>{formatMoney(receivedTotal)}</strong>
            <small>Payments marked as received in the current results</small>
          </article>
          <article>
            <span>Outstanding</span>
            <strong>{formatMoney(outstandingTotal)}</strong>
            <small>Payments not yet marked as received in the current results</small>
          </article>
        </section>
      )}
      {path.startsWith("/leads") && (
        <div className="view-tabs" role="tablist" aria-label="Lead views">
          {[
            { label: "All leads", path: "/leads" },
            { label: "My leads", path: "/leads/mine" },
            { label: "Follow-ups", path: "/leads/follow-ups" },
            { label: "Pipeline", path: "/leads/pipeline" },
          ].map((tab) => (
            <Link
              role="tab"
              aria-selected={path === tab.path}
              className={path === tab.path ? "active" : ""}
              href={tab.path}
              key={tab.path}
            >
              {tab.label}
            </Link>
          ))}
        </div>
      )}
      {loadFailed && (
        <div className="leads-data-banner" role="alert">
          <span>
            {kindRecords.length
              ? "Latest data could not be loaded. Showing the last synced records."
              : "Your data could not be loaded from the server."}
          </span>
          <button type="button" onClick={onReload}>
            Try again
          </button>
        </div>
      )}
      {path === "/leads/follow-ups" ? (
        showLoading ? (
          <section className="panel" aria-busy="true" aria-label="Loading follow-ups">
            <div className="leads-skeleton">
              <span />
              <span />
              <span />
            </div>
          </section>
        ) : rows.length ? (
          <FollowUpSections groups={groupFollowUps(rows, todayDate)} onOpen={onOpen} />
        ) : (
          <section className="panel action-panel" aria-label="Scheduled follow-ups">
            <EmptyState
              title="No scheduled follow-ups"
              text="Open a lead and schedule its next action. Scheduled follow-ups appear here."
            />
          </section>
        )
      ) : view === "pipeline" ? (
        <PipelineBoard rows={rows} onOpen={onOpen} loading={showLoading} leadStages={leadStages} />
      ) : (
        <section className="panel records-panel">
          <div className={`records-toolbar ${isLeadPage ? "lead-records-toolbar" : ""}`}>
            <div className="records-count">
              <strong>{rows.length}</strong> {isLeadPage ? (rows.length === 1 ? "lead" : "leads") : "records"}{" "}
              <span>·</span> {persistedPage ? syncedLabel : "Updated just now"}
            </div>
            {isLeadPage ? (
              <LeadsToolbar
                search={search}
                onSearch={(value) => {
                  setSearch(value);
                  setPage(0);
                }}
                status={filter}
                statusOptions={statuses}
                onStatus={(value) => {
                  setFilter(value);
                  setPage(0);
                }}
                origin={originFilter}
                originOptions={leadOriginChoices(kindRecords)}
                onOrigin={(value) => {
                  setOriginFilter(value);
                  setPage(0);
                }}
                datePreset={dateRange}
                onDatePreset={(value) => {
                  setDateRange(value);
                  setPage(0);
                }}
                owner={ownerFilter}
                ownerOptions={uniqueValues(kindRecords.map((record) => record.owner)).sort((a, b) =>
                  a.localeCompare(b),
                )}
                onOwner={(value) => {
                  setOwnerFilter(value);
                  setPage(0);
                }}
                pageSize={leadPageSize}
                onPageSize={(value) => {
                  setLeadPageSize(value);
                  setPage(0);
                }}
                resultCount={rows.length}
                exportDisabled={rows.length === 0}
                onExport={() => onExport(rows)}
                onAdd={() => onCreate("Lead")}
                onReset={resetLeadFilters}
              />
            ) : (
              <div className="toolbar-controls">
                <label className="filter-search">
                  <span aria-hidden="true">⌕</span>
                  <input
                    placeholder={`Search ${definition.title.toLowerCase()}`}
                    aria-label={`Search ${definition.title}`}
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(0);
                    }}
                  />
                </label>
                <label className="status-filter">
                  <span className="sr-only">Filter by status</span>
                  <select
                    value={filter}
                    onChange={(event) => {
                      setFilter(event.target.value);
                      setPage(0);
                    }}
                  >
                    <option>All statuses</option>
                    {statuses.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                </label>
                <button className="export-button" onClick={() => onExport(rows)}>
                  <span aria-hidden="true">↓</span> Export
                </button>
              </div>
            )}
          </div>
          {showLoading ? (
            <div className="leads-skeleton" aria-busy="true" aria-label="Loading records">
              <span />
              <span />
              <span />
              <span />
            </div>
          ) : visibleRows.length ? (
            <>
              {isLeadPage ? (
                <LeadRecordsTable
                  records={visibleRows}
                  onOpen={onOpen}
                  onEdit={onEdit}
                  onRecycle={onRecycle}
                  recycled={path === "/leads/recycle-bin"}
                />
              ) : (
                <RecordsTable
                  records={visibleRows}
                  onOpen={onOpen}
                  {...(onRemind ? { onRemind } : {})}
                />
              )}
              <div className="table-footer">
                <span>
                  Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, rows.length)} of{" "}
                  {rows.length}
                </span>
                <div>
                  <button disabled={page === 0} onClick={() => setPage(Math.max(0, page - 1))}>
                    Previous
                  </button>
                  <span>
                    {page + 1} / {pageCount}
                  </span>
                  <button
                    disabled={page + 1 >= pageCount}
                    onClick={() => setPage(Math.min(pageCount - 1, page + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          ) : (
            <EmptyState
              title={
                isLeadPage
                  ? leadFiltersActive
                    ? "No leads match these filters"
                    : path === "/leads/mine"
                      ? "No leads are assigned to you"
                      : path === "/leads/recycle-bin"
                        ? "The recycle bin is empty"
                        : "No leads yet"
                  : "No records found"
              }
              text={
                isLeadPage
                  ? leadFiltersActive
                    ? "Try removing a filter or searching for something else."
                    : path === "/leads/recycle-bin"
                      ? "Leads you delete are kept here until you restore them."
                      : "Add your first lead to start tracking your pipeline."
                  : persistedPage
                    ? "Try a different search or status filter, or add a new record."
                    : "Try a different search or status filter, or add a demo record."
              }
              action={
                leadFiltersActive ? (
                  <Button onClick={resetLeadFilters}>Clear filters</Button>
                ) : definition.kind !== "Warranty" && path !== "/leads/recycle-bin" ? (
                  <Button onClick={() => onCreate(definition.kind)}>
                    ＋ Add {displayRecordKindLower(definition.kind)}
                  </Button>
                ) : undefined
              }
            />
          )}
        </section>
      )}
      {!persistedPage && (
        <p className="scope-note">
          Showing illustrative records only. Business rules, approvals and document issuance require
          connected services.
        </p>
      )}
    </>
  );
}

function FollowUpSections({
  groups,
  onOpen,
}: {
  groups: FollowUpGroups;
  onOpen: (record: DemoRecord) => void;
}) {
  const sections: Array<{ key: keyof FollowUpGroups; title: string; rows: DemoRecord[] }> = [
    { key: "overdue", title: "Overdue", rows: groups.overdue },
    { key: "today", title: "Due today", rows: groups.today },
    { key: "upcoming", title: "Upcoming", rows: groups.upcoming },
  ];
  return (
    <div className="followup-groups">
      {sections
        .filter((section) => section.rows.length > 0)
        .map((section) => (
          <section
            className="panel action-panel followup-group"
            data-tone={section.key}
            key={section.key}
            aria-label={`${section.title} follow-ups`}
          >
            <header>
              <h2>{section.title}</h2>
              <span>{section.rows.length}</span>
            </header>
            {section.rows.map((lead) => (
              <button className="action-row" key={lead.id} onClick={() => onOpen(lead)}>
                <span className="action-main">
                  <strong>{lead.name}</strong>
                  <small>
                    {lead.followUp?.action} · {lead.owner} · {lead.id}
                  </small>
                </span>
                <span className="action-time">{lead.followUp?.date}</span>
                <span className="row-arrow" aria-hidden="true">
                  ›
                </span>
              </button>
            ))}
          </section>
        ))}
    </div>
  );
}

function LeadRecordsTable({
  records,
  onOpen,
  onEdit,
  onRecycle,
  recycled,
}: {
  records: DemoRecord[];
  onOpen: (record: DemoRecord) => void;
  onEdit: (record: DemoRecord) => void;
  onRecycle: (record: DemoRecord, deleted: boolean) => void;
  recycled: boolean;
}) {
  return (
    <div className="table-scroll lead-table-scroll">
      <table className="lead-data-table">
        <thead>
          <tr>
            <th scope="col">Lead ID</th>
            <th scope="col">First name</th>
            <th scope="col">Last name</th>
            <th scope="col">Email</th>
            <th scope="col">Phone</th>
            <th scope="col">Purpose</th>
            <th scope="col">Request for</th>
            <th scope="col">Organization</th>
            <th scope="col">Address</th>
            <th scope="col">Created</th>
            <th scope="col">WhatsApp</th>
            <th scope="col">Country ISO</th>
            <th scope="col">Origin</th>
            <th scope="col">Lead type</th>
            <th scope="col">Assigned to</th>
            <th scope="col">Status</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => {
            const lead = record.leadDetails;
            const created = lead?.createdAt
              ? new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(lead.createdAt))
              : "—";
            return (
              <tr key={`${record.kind}-${record.id}`}>
                <td className="lead-id-cell">{record.id}</td>
                <td>{lead?.firstName || "—"}</td>
                <td>{lead?.lastName || "—"}</td>
                <td>{lead?.email || "—"}</td>
                <td>{lead?.phone || "—"}</td>
                <td>{lead?.purpose || "—"}</td>
                <td>{lead?.requestFor || "—"}</td>
                <td>{lead?.organization || record.name}</td>
                <td className="lead-address-cell">{lead?.address || "—"}</td>
                <td>{created}</td>
                <td>
                  <span
                    className={`status-chip ${lead?.whatsappStatus === "Sent" ? "positive" : "muted"}`}
                  >
                    {lead?.whatsappStatus || "Not sent"}
                  </span>
                </td>
                <td>{lead?.countryIso || "—"}</td>
                <td>{lead?.origin || "—"}</td>
                <td>{leadDirectionValue(lead?.leadDirection)}</td>
                <td>{record.owner}</td>
                <td>
                  <span className={`status-chip ${statusTone(record.status)}`}>
                    {record.status}
                  </span>
                </td>
                <td>
                  <div className="lead-row-actions">
                    {!recycled && (
                      <button className="lead-edit-button" onClick={() => onEdit(record)}>
                        Edit
                      </button>
                    )}
                    {!recycled && (
                      <button className="lead-view-button" onClick={() => onOpen(record)}>
                        View
                      </button>
                    )}
                    <button
                      className={recycled ? "lead-view-button" : "lead-delete-button"}
                      onClick={() => onRecycle(record, !recycled)}
                      aria-label={`${recycled ? "Restore" : "Delete"} lead ${record.id}`}
                      title={recycled ? "Restore lead" : "Move lead to recycle bin"}
                    >
                      {recycled ? "Restore" : "×"}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RecordsTable({
  records,
  onOpen,
  onRemind,
  compact = false,
}: {
  records: DemoRecord[];
  onOpen: (record: DemoRecord) => void;
  onRemind?: (record: DemoRecord) => void;
  compact?: boolean;
}) {
  const { format: formatMoney } = useMoneyFormatters();
  return (
    <div className={`table-scroll ${compact ? "compact-table" : ""}`}>
      <table>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Status</th>
            <th scope="col">Owner</th>
            <th scope="col">Amount</th>
            <th scope="col">Updated</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr key={`${record.kind}-${record.id}`} onClick={() => onOpen(record)}>
              <td>
                {onRemind && record.kind === "Payment" && record.status !== "Received" && (
                  <button
                    type="button"
                    className="payment-reminder"
                    aria-label={`Send payment reminder to ${record.name.split(" · ")[0]}`}
                    title="Send payment reminder"
                    onClick={(event) => {
                      event.stopPropagation();
                      onRemind(record);
                    }}
                  >
                    <span aria-hidden="true">♧</span>
                  </button>
                )}
                <button
                  className="record-name"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpen(record);
                  }}
                >
                  <span className="record-symbol">{record.kind.slice(0, 1)}</span>
                  <span>
                    <strong>{record.name}</strong>
                    <small>
                      {record.id} <i>·</i> {record.detail}
                    </small>
                  </span>
                </button>
              </td>
              <td>
                <span className={`status-chip ${statusTone(record.status)}`}>{record.status}</span>
              </td>
              <td>{record.owner}</td>
              <td className="amount-cell">
                {record.kind === "Proforma invoice" && record.quotation?.total
                  ? `${record.quotation.currency} ${record.quotation.total}`
                  : formatMoney(record.amount)}
              </td>
              <td className="date-cell">{record.updated}</td>
              <td>
                <button
                  className="row-menu"
                  aria-label={`Open ${record.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpen(record);
                  }}
                >
                  ···
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function statusTone(status: string) {
  if (["Active", "Received", "Generated", "Issued", "In warranty", "Converted", "Accepted"].includes(status))
    return "positive";
  if (
    [
      "Pending",
      "Pending review",
      "Ready for review",
      "In transit",
      "Negotiation",
      "Quotation",
      "Sent",
      "Email draft opened",
    ].includes(status)
  )
    return "attention";
  if (["Draft", "Archived", "Deleted", "Rejected", "Denied", "Expired", "Cancelled"].includes(status)) return "muted";
  return "neutral";
}

function PipelineBoard({
  rows,
  onOpen,
  loading,
  leadStages,
}: {
  rows: DemoRecord[];
  onOpen: (record: DemoRecord) => void;
  loading: boolean;
  leadStages: string[];
}) {
  const { format: formatMoney } = useMoneyFormatters();
  const columns = pipelineColumns(rows, leadStages);
  return (
    <div className="pipeline-board" aria-busy={loading}>
      {columns.map((column) => (
        <section className="pipeline-column" key={column.stage}>
          <header>
            <span>{column.stage}</span>
            <small>{column.rows.length}</small>
          </header>
          <span className="pipeline-column-value">{formatMoney(column.value)}</span>
          {column.rows.length ? (
            column.rows.map((row) => (
              <button className="pipeline-card" key={row.id} onClick={() => onOpen(row)}>
                <small>{row.id}</small>
                <strong>{row.name}</strong>
                <span>{row.owner}</span>
                <b>{formatMoney(row.amount)}</b>
              </button>
            ))
          ) : (
            <div className="pipeline-empty">{loading ? "Loading…" : "No opportunities"}</div>
          )}
        </section>
      ))}
    </div>
  );
}

function ReportPage({
  definition,
  records,
  onExport,
}: {
  definition: { title: string; description: string; kind: string; section: string } | undefined;
  records: DemoRecord[];
  onExport: () => void;
}) {
  const { format: formatMoney } = useMoneyFormatters();
  const title = definition?.title ?? "Report";
  const related = records.filter((record) => record.kind === definition?.kind);
  const total = related.reduce((sum, record) => sum + record.amount, 0);
  const counts = Array.from(new Set(related.map((record) => record.status))).map((status) => ({
    status,
    count: related.filter((record) => record.status === status).length,
  }));
  return (
    <>
      <PageHeading
        eyebrow="REPORTS & ANALYTICS"
        title={title}
        description={definition?.description ?? "Choose a report from the navigation."}
      >
        <Button onClick={onExport}>↓ Export demo CSV</Button>
      </PageHeading>
      <div className="report-summary">
        <Metric
          label="Records in view"
          value={String(related.length)}
          note="Shared fictional dataset"
          icon="▤"
          tone="blue"
        />
        <Metric
          label="Illustrative total"
          value={formatMoney(total)}
          note="No tax calculation"
          icon="¤"
          tone="green"
        />
      </div>
      <section className="panel report-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">STATUS BREAKDOWN</p>
            <h2>Records by status</h2>
          </div>
          <span className="demo-pill">SAMPLE</span>
        </div>
        {counts.length ? (
          counts.map((item) => (
            <div className="report-bar" key={item.status}>
              <span>{item.status}</span>
              <div>
                <i
                  style={{
                    width: `${Math.max(5, (item.count / Math.max(1, related.length)) * 100)}%`,
                  }}
                />
              </div>
              <strong>{item.count}</strong>
            </div>
          ))
        ) : (
          <EmptyState
            title="No report data yet"
            text="This report will populate as matching demo records are added."
          />
        )}
      </section>
      <p className="scope-note">
        Report figures are calculated from the current fictional demo records; they are not
        accounting outputs.
      </p>
    </>
  );
}

function AdminPage({
  section,
  members,
  error,
  stamps,
  onStampsChange,
  openCreateUser,
  openAccessUser,
}: {
  section: string;
  members: WorkspaceMember[];
  error: string;
  stamps: SignatureStamp[];
  onStampsChange: (stamps: SignatureStamp[]) => void;
  openCreateUser: () => void;
  openAccessUser: (user: WorkspaceMember) => void;
}) {
  const sections = [
    {
      key: "users",
      title: "Users",
      description: "Manage workspace users and their page access.",
    },
    { key: "logs", title: "Audit logs", description: "Search and page through activity in this workspace." },
    { key: "api-logs", title: "API logs", description: "Review live workspace API requests, including error status codes." },
    {
      key: "signatures",
      title: "Signatures",
      description: "Upload and manage PNG signature stamps for PDF documents.",
    },
  ];
  const active = sections.find((item) => item.key === section) ?? sections[0]!;

  return (
    <>
      <PageHeading eyebrow="ADMINISTRATION" title={active.title} description={active.description} />
      <section className="panel settings-panel">
        {error ? (
          <p className="login-error" role="alert">
            {error}
          </p>
        ) : null}
        {active.key === "users" ? (
          <>
            <div className="settings-inline-action">
              <div>
                <strong>People in this workspace</strong>
                <p>
                  {members.length} {members.length === 1 ? "person" : "people"} · new users sign in
                  with the email and password you set.
                </p>
              </div>
              <Button className="primary-button" onClick={openCreateUser}>
                + Create user
              </Button>
            </div>
            <div className="people-list">
              {members.map((person) => (
                <div key={person.id}>
                  <span className="person-avatar">
                    {person.name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part[0])
                      .join("")
                      .toUpperCase()}
                  </span>
                  <span>
                    <strong>{person.name}</strong>
                    <small>{person.email}</small>
                    <small>
                      Access:{" "}
                      {person.role === "Company admin"
                        ? "All granted company pages"
                        : person.featurePaths
                            ?.map((featurePath) =>
                              featurePath === "/dashboard"
                                ? "Dashboard"
                                : (groups
                                    .flatMap((group) => group.items)
                                    .find((feature) => feature.path === featurePath)?.label ??
                                  featurePath),
                            )
                            .join(", ") || "Dashboard only"}
                    </small>
                  </span>
                  <span className="person-role">{person.role}</span>
                  {person.role === "Employee" ? (
                    <Button
                      className="people-access-button"
                      type="button"
                      onClick={() => openAccessUser(person)}
                    >
                      Change access
                    </Button>
                  ) : (
                    <span className="people-access-spacer" aria-hidden="true" />
                  )}
                </div>
              ))}
            </div>
          </>
        ) : active.key === "logs" ? (
          <ActivityLogs />
        ) : active.key === "api-logs" ? (
          <ApiLogs />
        ) : (
          <SignatureManagement stamps={stamps} onStampsChange={onStampsChange} />
        )}
      </section>
    </>
  );
}

function SettingsPage({
  setting,
  modules,
  setModules,
  tenant,
  organization,
  setOrganization,
  onSaveOrganization,
  onLeadStagesSaved,
  canConfigureSettings,
  tenantKey,
  appearance,
  appearanceAssetUrls,
  onApplyAppearance,
  onResetAppearance,
  currency,
  setCurrency,
  moduleAccessManagedByPlatform,
  canConfigureOrderTrackingWorkflow,
  saved,
  setSaved,
  notify,
}: {
  setting: { key: string; title: string; description: string };
  modules: string[];
  setModules: (modules: string[]) => void;
  tenant: (typeof tenants)[number];
  organization: OrganizationSettings;
  setOrganization: (settings: OrganizationSettings) => void;
  onSaveOrganization: () => boolean | Promise<boolean>;
  onLeadStagesSaved: (stages: string[]) => void;
  canConfigureSettings: boolean;
  tenantKey: string;
  appearance: TenantAppearance;
  appearanceAssetUrls: AppearanceAssetUrls;
  onApplyAppearance: (
    appearance: TenantAppearance,
    assetChanges: AppearanceAssetChanges,
  ) => void | Promise<void>;
  onResetAppearance: () => void | Promise<void>;
  currency: DemoCurrencyCode;
  setCurrency: (currency: DemoCurrencyCode) => void;
  moduleAccessManagedByPlatform: boolean;
  canConfigureOrderTrackingWorkflow: boolean;
  saved: Record<string, string>;
  setSaved: (saved: Record<string, string>) => void;
  notify: (message: string) => void;
}) {
  const save = async () => {
    if (setting.key === "organization") {
      const savedOrganization = await onSaveOrganization();
      if (!savedOrganization) {
        if (!organization.name.trim()) notify("Enter a company name.");
        return;
      }
    }
    setSaved({
      ...saved,
      [setting.key]: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
    notify(setting.key === "organization" ? "Organization settings saved" : "Saved in this preview until you refresh");
  };
  const enabled = (id: string) => modules.includes(id);
  const toggleModule = (id: string) =>
    !moduleAccessManagedByPlatform &&
    tenant.modules.includes(id) &&
    setModules(enabled(id) ? modules.filter((item) => item !== id) : [...modules, id]);
  return (
    <>
      <PageHeading
        eyebrow="COMPANY SETTINGS"
        title={setting.title}
        description={setting.description}
      >
        {setting.key === "appearance" ? (
          <span className="saved-label">Company appearance</span>
        ) : setting.key !== "users" &&
          setting.key !== "modules" &&
          setting.key !== "workflows" &&
          setting.key !== "templates" &&
          setting.key !== "profile" &&
          setting.key !== "billing" ? (
          <Button className="primary-button" onClick={save}>
            Save changes
          </Button>
        ) : null}
      </PageHeading>
      <div className="settings-layout">
        <SettingsNavigation activeKey={setting.key} includeWorkspaceSettings />
        <section className="panel settings-panel">
          {setting.key !== "appearance" && (
            <div className="settings-panel-title">
              <div>
                <p className="eyebrow">{setting.title.toUpperCase()}</p>
                <h2>{setting.title} settings</h2>
                <p>{setting.description}</p>
              </div>
              {saved[setting.key] && <span className="saved-label">Saved {saved[setting.key]}</span>}
            </div>
          )}
          {setting.key === "organization" && (
            <div className="settings-form-grid">
              <Field
                label="Company name"
                value={organization.name}
                onChange={(name) => setOrganization({ ...organization, name })}
              />
              <Field
                label="Workspace subdomain"
                value={organization.subdomain}
                onChange={(subdomain) => setOrganization({ ...organization, subdomain })}
              />
              <Field
                label="Business email"
                value={organization.email}
                onChange={(email) => setOrganization({ ...organization, email })}
              />
              <label className="field">
                <span>Primary region</span>
                <select
                  value={organization.region}
                  onChange={(event) =>
                    setOrganization({ ...organization, region: event.target.value })
                  }
                >
                  <option>India</option>
                  <option>United Arab Emirates</option>
                  <option>United Kingdom</option>
                </select>
              </label>
              <label className="field">
                <span>Workspace currency</span>
                <select
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value as DemoCurrencyCode)}
                >
                  {demoCurrencyOptions.map((option) => (
                    <option key={option.code} value={option.code}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="settings-note full-span">
                Saved organization details update this workspace. The subdomain stays the company
                slug; domain provisioning is not connected.
              </div>
              <div className="settings-note full-span">
                Currency changes update amount formatting across the workspace. Stored amounts are
                relabeled; they are not converted.
              </div>
            </div>
          )}
          {setting.key === "appearance" && (
            <AppearanceStudio
              tenantKey={tenantKey}
              tenantName={appearance.workspaceDisplayName}
              appearance={appearance}
              assetUrls={appearanceAssetUrls}
              onApply={onApplyAppearance}
              onReset={onResetAppearance}
              notify={notify}
            />
          )}{" "}
          {setting.key === "modules" && (
            <div className="module-settings">
              {groups
                .filter((group) => !["admin", "settings"].includes(group.id))
                .map((group) => {
                  const moduleId = group.moduleId ?? group.id;
                  const selected = moduleAccessManagedByPlatform
                    ? tenant.modules.includes(moduleId)
                    : enabled(moduleId);
                  return (
                    <label key={group.id}>
                      <span className="module-icon">{group.icon}</span>
                      <span>
                        <strong>{group.label}</strong>
                        <small>
                          {moduleAccessManagedByPlatform
                            ? selected
                              ? "Assigned by Super Admin"
                              : "Not assigned by Super Admin"
                            : tenant.modules.includes(moduleId)
                              ? `Included in the ${tenant.plan} plan`
                              : `Not included in the ${tenant.plan} plan`}
                        </small>
                      </span>
                      <input
                        type="checkbox"
                        checked={selected}
                        disabled={
                          moduleAccessManagedByPlatform || !tenant.modules.includes(moduleId)
                        }
                        onChange={() => toggleModule(moduleId)}
                        aria-label={`${selected ? "Disable" : "Enable"} ${group.label}`}
                      />
                    </label>
                  );
                })}
              <p className="settings-note">
                {moduleAccessManagedByPlatform
                  ? "Module access is managed by Super Admin in Modules & Features."
                  : "Changes affect demo navigation only. Plan entitlements are not changed."}
              </p>
            </div>
          )}
          {setting.key === "workflows" && (
            <>
              <LeadStagesSettings
                canConfigure={canConfigureSettings}
                onSaved={onLeadStagesSaved}
                onNotify={notify}
              />
              <OrderWorkflowSettings
                canConfigure={canConfigureOrderTrackingWorkflow}
                onNotify={notify}
              />
            </>
          )}
          {setting.key === "templates" && (
            <TemplatesSettings canConfigure={canConfigureSettings} onNotify={notify} />
          )}
          {setting.key === "billing" && <BillingSettings canViewAudit={canConfigureSettings} />}
        </section>
      </div>
    </>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function CreateDialog({
  kind,
  leads,
  invoices,
  record,
  saving,
  onClose,
  onSubmit,
}: {
  kind: string;
  leads: DemoRecord[];
  invoices: DemoRecord[];
  record?: DemoRecord | undefined;
  saving: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const persisted = isPersistedKind(kind);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={`modal-card ${kind === "Lead" ? "lead-create-modal" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-title"
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <button className="modal-close" aria-label="Close dialog" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">{persisted ? kind.toUpperCase() : "DEMO RECORD"}</p>
        <h2 id="create-title">{record ? "Edit lead" : `Add ${displayRecordKindLower(kind)}`}</h2>
        <p className="modal-description">
          {persisted
            ? record
              ? "Changes are saved to your company workspace."
              : `This ${displayRecordKindLower(kind)} is saved to your company workspace.`
            : "This creates a fictional record. Refreshing the page resets the preview."}
        </p>
        <form onSubmit={onSubmit}>
          {kind === "Lead" ? (
            <div className="lead-form-grid">
              <label className="field">
                <span>
                  First name <i>*</i>
                </span>
                <input
                  name="firstName"
                  required
                  autoFocus
                  defaultValue={record?.leadDetails?.firstName ?? ""}
                />
              </label>
              <label className="field">
                <span>
                  Last name <i>*</i>
                </span>
                <input
                  name="lastName"
                  required
                  defaultValue={record?.leadDetails?.lastName ?? ""}
                />
              </label>
              <label className="field">
                <span>
                  Email <i>*</i>
                </span>
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="name@company.com"
                  defaultValue={record?.leadDetails?.email ?? ""}
                />
              </label>
              <label className="field">
                <span>Phone</span>
                <input
                  name="phone"
                  type="tel"
                  placeholder="+91 98765 43210"
                  defaultValue={record?.leadDetails?.phone ?? ""}
                />
              </label>
              <label className="field">
                <span>Purpose</span>
                <input
                  name="purpose"
                  placeholder="What does the person need?"
                  defaultValue={record?.leadDetails?.purpose ?? ""}
                />
              </label>
              <label className="field">
                <span>Request for</span>
                <input
                  name="requestFor"
                  placeholder="Product or service"
                  defaultValue={record?.leadDetails?.requestFor ?? ""}
                />
              </label>
              <label className="field">
                <span>Organization</span>
                <input
                  name="organization"
                  placeholder="Company name"
                  defaultValue={record?.leadDetails?.organization ?? record?.name ?? ""}
                />
              </label>
              <label className="field">
                <span>Address</span>
                <input
                  name="address"
                  placeholder="City, state or full address"
                  defaultValue={record?.leadDetails?.address ?? ""}
                />
              </label>
              <label className="field">
                <span>Country ISO</span>
                <input
                  name="countryIso"
                  defaultValue={record?.leadDetails?.countryIso ?? "IN"}
                  maxLength={2}
                />
              </label>
              <label className="field">
                <span>Origin</span>
                <select name="origin" defaultValue={record?.leadDetails?.origin ?? "Manual entry"}>
                  {(leadOriginOptions.some((option) => option === record?.leadDetails?.origin) || !record?.leadDetails?.origin
                    ? [...leadOriginOptions]
                    : [...leadOriginOptions, record.leadDetails.origin]
                  ).map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>
                  Lead type <i>*</i>
                </span>
                <select
                  name="leadDirection"
                  required
                  defaultValue={record ? leadDirectionValue(record.leadDetails?.leadDirection) : ""}
                >
                  <option value="">Choose inbound or outbound</option>
                  {leadDirectionOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Estimated value</span>
                <input
                  name="amount"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0"
                  defaultValue={record?.amount ? String(record.amount) : ""}
                />
              </label>
            </div>
          ) : (
            <>
              <label className="field">
                <span>
                  {displayRecordKind(kind)} name <i>*</i>
                </span>
                <input name="name" required autoFocus placeholder="Record name" />
              </label>
              <label className="field">
                <span>Details</span>
                <input name="detail" placeholder="Type, location or note" />
              </label>
              {["Account", "Contact"].includes(kind) && (
                <>
                  <label className="field">
                    <span>Email</span>
                    <input name="email" type="email" placeholder="name@company.com" />
                  </label>
                  <label className="field">
                    <span>Phone</span>
                    <input name="phone" placeholder="+91" />
                  </label>
                </>
              )}
              {["Product", "Service"].includes(kind) && (
                <>
                  <label className="field">
                    <span>Type</span>
                    <select name="catalogKind" defaultValue={kind === "Service" ? "Service" : "Product"}>
                      <option>Product</option>
                      <option>Service</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Unit price</span>
                    <input name="amount" type="number" min="0" step="0.01" placeholder="0" />
                  </label>
                </>
              )}
            </>
          )}
          {["Introduction", "Quotation", "Proforma invoice", "Payment"].includes(kind) && (
            <label className="field">
              <span>Related lead</span>
              <select name="leadId" defaultValue="">
                <option value="">No linked lead</option>
                {leads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.id} - {lead.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {kind === "Payment" && (
            <label className="field">
              <span>Tax invoice</span>
              <select name="taxInvoiceId" defaultValue="">
                <option value="">Not linked to an invoice</option>
                {invoices.map((invoice) => (
                  <option key={invoice.id} value={invoice.id}>
                    {invoice.id} - {invoice.name} ({invoice.leadId ?? "no lead"})
                  </option>
                ))}
              </select>
              <small>
                Linked payments update the invoice and its e-invoice automatically once marked Received. The lead
                comes from the invoice.
              </small>
            </label>
          )}
          {kind !== "Lead" &&
            ["Quotation", "Tax invoice", "Payment", "Credit note"].includes(kind) && (
              <label className="field">
                <span>{kind === "Payment" ? "Amount" : "Illustrative amount"}</span>
                <input
                  name="amount"
                  type="number"
                  min="0"
                  step={kind === "Payment" ? "0.01" : "1"}
                  placeholder="0"
                />
              </label>
            )}
          <div className="modal-footer">
            <Button type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button className="primary-button" type="submit" disabled={saving}>
              {saving
                ? "Saving…"
                : record
                  ? "Save changes"
                  : persisted
                    ? `Save ${displayRecordKindLower(kind)}`
                    : `Add demo ${displayRecordKindLower(kind)}`}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

function ProfilePage({
  user,
  modules,
  availableModules,
}: {
  user: DemoLogin | null;
  modules: string[];
  availableModules: Array<{ id: string; label: string }>;
}) {
  return (
    <>
      <PageHeading
        eyebrow="ACCOUNT"
        title="My profile"
        description="Review your workspace account and the modules available to you."
      />
      <div className="settings-layout">
        <SettingsNavigation
          activeKey="profile"
          includeWorkspaceSettings={user?.role === "Company admin"}
        />
        <section className="panel settings-panel">
          <div className="settings-panel-title">
            <div>
              <p className="eyebrow">ACCOUNT</p>
              <h2>Profile details</h2>
              <p>Your workspace identity and assigned access.</p>
            </div>
          </div>
          <div className="profile-settings-panel">
            <div className="profile-settings-avatar">
              {user?.name
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join("")
                .toUpperCase() ?? "U"}
            </div>
            <div>
              <p className="eyebrow">WORKSPACE ACCOUNT</p>
              <h2>{user?.name ?? "Workspace user"}</h2>
              <p>{user?.email ?? "No signed-in account"}</p>
              <span className="person-role">{user?.role ?? "Employee"}</span>
            </div>
            <div className="profile-module-access">
              <strong>Available modules</strong>
              {modules.length ? (
                <ul>
                  {modules.map((id) => (
                    <li key={id}>
                      {availableModules.find((module) => module.id === id)?.label ?? id}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No modules are currently assigned to this account.</p>
              )}
            </div>
            <p className="settings-note">
              Your company administrator manages your account and module access.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}

function SettingsNavigation({
  activeKey,
  includeWorkspaceSettings,
}: {
  activeKey: string;
  includeWorkspaceSettings: boolean;
}) {
  return (
    <nav className="settings-menu" aria-label="Company settings">
      {includeWorkspaceSettings &&
        settingsCategories.map((category) => (
          <Link
            className={activeKey === category.key ? "active" : ""}
            href={settingPath(category.key)}
            key={category.key}
            aria-current={activeKey === category.key ? "page" : undefined}
          >
            <span>{category.title}</span>
            <small>{category.description}</small>
          </Link>
        ))}
      <Link
        className={activeKey === "profile" ? "active" : ""}
        href="/settings/profile"
        aria-current={activeKey === "profile" ? "page" : undefined}
      >
        <span>My profile</span>
        <small>Your account details and assigned workspace access.</small>
      </Link>
    </nav>
  );
}

function CreateWorkspaceUserDialog({
  onClose,
  features,
  onCreateUser,
}: {
  onClose: () => void;
  features: Array<{ path: string; label: string; section: string }>;
  onCreateUser: (draft: NewWorkspaceUser) => Promise<string | null>;
}) {
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>(["/dashboard"]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const toggleFeature = (featurePath: string, checked: boolean) =>
    setSelectedFeatures((current) =>
      checked
        ? [...new Set([...current, featurePath])]
        : current.filter((item) => item !== featurePath),
    );

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal-card create-user-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-user-title"
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <button className="modal-close" aria-label="Close dialog" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">USERS & ACCESS</p>
        <h2 id="create-user-title">Create workspace user</h2>
        <p className="modal-description">
          Set the email, password, and pages this person can open in the company workspace.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            setSaving(true);
            void onCreateUser({
              name: String(data.get("name") ?? ""),
              email: String(data.get("email") ?? ""),
              password: String(data.get("password") ?? ""),
              modules: [],
              featurePaths: selectedFeatures,
            }).then((message) => {
              setSaving(false);
              if (message) setError(message);
            });
          }}
        >
          <label className="field">
            <span>Full name</span>
            <input name="name" required autoFocus placeholder="e.g. Mira Patel" />
          </label>
          <label className="field">
            <span>Work email (username)</span>
            <input name="email" type="email" required placeholder="name@company.com" />
          </label>
          <label className="field">
            <span>Password</span>
            <input name="password" type="password" required minLength={12} autoComplete="new-password" />
          </label>
          <fieldset className="user-module-fieldset">
            <legend>Sidebar page access</legend>
            {Array.from(new Set(features.map((feature) => feature.section))).map((section) => (
              <div className="user-feature-section" key={section}>
                <h3>{section}</h3>
                <div className="user-module-options">
                  {features
                    .filter((feature) => feature.section === section)
                    .map((feature) => (
                      <label key={feature.path}>
                        <input
                          type="checkbox"
                          checked={
                            feature.path === "/dashboard" || selectedFeatures.includes(feature.path)
                          }
                          disabled={feature.path === "/dashboard"}
                          onChange={(event) => toggleFeature(feature.path, event.target.checked)}
                        />
                        <span>{feature.path === "/dashboard" ? "Dashboard" : feature.label}</span>
                      </label>
                    ))}
                </div>
              </div>
            ))}
          </fieldset>
          <p className="settings-note">
            The person signs in with this email and password. No invitation email is sent.
          </p>
          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-footer">
            <Button type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button className="primary-button" type="submit" disabled={saving}>
              {saving ? "Creating…" : "Create user"}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

function ChangeWorkspaceUserAccessDialog({
  user,
  features,
  onClose,
  onSave,
}: {
  user: WorkspaceMember;
  features: Array<{ path: string; label: string; section: string }>;
  onClose: () => void;
  onSave: (featurePaths: string[]) => Promise<string | null>;
}) {
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>(user.featurePaths ?? ["/dashboard"]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const toggleFeature = (featurePath: string, checked: boolean) =>
    setSelectedFeatures((current) =>
      checked
        ? [...new Set([...current, featurePath])]
        : current.filter((item) => item !== featurePath),
    );

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal-card create-user-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-access-title"
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <button className="modal-close" aria-label="Close dialog" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">USERS & ACCESS</p>
        <h2 id="change-access-title">Change access for {user.name}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSaving(true);
            void onSave(selectedFeatures).then((message) => {
              setSaving(false);
              if (message) setError(message);
            });
          }}
        >
          <fieldset className="user-module-fieldset">
            <legend>Sidebar page access</legend>
            {Array.from(new Set(features.map((feature) => feature.section))).map((section) => (
              <div className="user-feature-section" key={section}>
                <h3>{section}</h3>
                <div className="user-module-options">
                  {features
                    .filter((feature) => feature.section === section)
                    .map((feature) => (
                      <label key={feature.path}>
                        <input
                          type="checkbox"
                          checked={
                            feature.path === "/dashboard" || selectedFeatures.includes(feature.path)
                          }
                          disabled={feature.path === "/dashboard"}
                          onChange={(event) => toggleFeature(feature.path, event.target.checked)}
                        />
                        <span>{feature.path === "/dashboard" ? "Dashboard" : feature.label}</span>
                      </label>
                    ))}
                </div>
              </div>
            ))}
          </fieldset>
          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-footer">
            <Button type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button className="primary-button" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save access"}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

function RecordDialog({
  record,
  stamps,
  onClose,
  onStatusChange,
  onIssueInvoice,
  onFollowUpChange,
  onCreateOrderFromQuotation,
  leadStages,
}: {
  record: DemoRecord;
  stamps: SignatureStamp[];
  onClose: () => void;
  onStatusChange: (record: DemoRecord, status: string) => void;
  onIssueInvoice: (record: DemoRecord) => void;
  onFollowUpChange: (record: DemoRecord, followUp: DemoRecord["followUp"]) => void;
  onCreateOrderFromQuotation: (record: DemoRecord) => void;
  leadStages: string[];
}) {
  const { format: formatMoney } = useMoneyFormatters();
  const [printing, setPrinting] = useState(false);
  const stamp = stampFromDetails(record.invoiceDetails, stamps);
  const canPrint = ["Quotation", "Proforma invoice", "Tax invoice"].includes(record.kind);
  useEffect(() => {
    if (!printing) return;
    const timer = window.setTimeout(() => window.print(), 100);
    const clear = () => setPrinting(false);
    window.addEventListener("afterprint", clear);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", clear);
    };
  }, [printing]);
  const invoiceCurrency =
    record.invoiceDetails
      ?.find((item) => item.section === "Document type & currency" || item.section === "Credit note details")
      ?.fields.find((item) => item.label === "Currency")?.value || "INR";
  const invoiceValue = record.invoiceDetails
    ?.find((item) => item.section === "Amount summary")
    ?.fields.find((item) => item.label === "Grand total")?.value;
  const creditNoteValue = record.invoiceDetails
    ?.find((item) => item.section === "Credit note details")
    ?.fields.find((item) => item.label === "Deduction amount")?.value;
  return (
    <div
      className="modal-backdrop detail-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="detail-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-title"
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <button className="modal-close" aria-label="Close details" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">
          {record.kind.toUpperCase()} · {record.id}
        </p>
        <h2 id="detail-title">{record.name}</h2>
        <p className="detail-subtitle">{record.detail}</p>
        {canPrint && (
          <button type="button" className="quotation-action quotation-action-primary" onClick={() => setPrinting(true)}>
            Print with signature
          </button>
        )}
        <div className="detail-status">
          <span className={`status-chip ${statusTone(record.status)}`}>{record.status}</span>
          {record.kind === "Tax invoice" ? (
            record.status === "Draft" && (
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      "Mark this demo invoice as issued? This does not issue a real tax invoice.",
                    )
                  )
                    onIssueInvoice(record);
                }}
              >
                Issue demo invoice
              </button>
            )
          ) : record.kind === "E-Waybill" || record.kind === "Credit note" ? null : record.kind === "Lead" ? (
            nextLeadStage(record.status, leadStages) && (
              <button onClick={() => onStatusChange(record, nextLeadStage(record.status, leadStages)!)}>
                Advance to {nextLeadStage(record.status, leadStages)} →
              </button>
            )
          ) : record.kind === "Quotation" ? (
            <div className="quotation-row-actions">
              {quotationNextStatuses(record.status).map((next) => (
                <button
                  key={next}
                  type="button"
                  className={next === "Rejected" ? "quotation-action quotation-action-danger" : "quotation-action quotation-action-primary"}
                  onClick={() => onStatusChange(record, next)}
                >
                  {quotationActionLabels[next]}
                </button>
              ))}
              {record.status === "Accepted" && (
                <button
                  type="button"
                  className="quotation-action quotation-action-primary"
                  onClick={() => onCreateOrderFromQuotation(record)}
                >
                  Create order
                </button>
              )}
            </div>
          ) : record.kind === "Introduction" ? (
            record.status !== "Sent" && (
              <button onClick={() => onStatusChange(record, "Sent")}>Mark as sent →</button>
            )
          ) : record.kind === "Proforma invoice" ? (
            proformaNextStatuses(record.status).map((next) => (
              <button key={next} onClick={() => onStatusChange(record, next)}>
                {proformaActionLabels[next]}
              </button>
            ))
          ) : record.kind === "Payment" ? (
            nextPaymentStatus(record.status) && (
              <button onClick={() => onStatusChange(record, nextPaymentStatus(record.status)!)}>
                Mark as {nextPaymentStatus(record.status)!.toLowerCase()} →
              </button>
            )
          ) : (record.kind === "Account" ||
            record.kind === "Contact" ||
            record.kind === "Product" ||
            record.kind === "Service") &&
            !isLeadBackedCustomer(record) ? (
            <button
              onClick={() =>
                onStatusChange(record, record.status === "Active" ? "Inactive" : "Active")
              }
            >
              {record.status === "Active" ? "Mark as inactive →" : "Mark as active →"}
            </button>
          ) : isPersistedKind(record.kind) ? null : (
            <button
              onClick={() => {
                const next =
                  record.status === "Contacted"
                    ? "Qualified"
                    : record.status === "Negotiation"
                      ? "Quotation"
                      : record.status === "Draft"
                        ? "Ready for review"
                        : "Contacted";
                onStatusChange(record, next);
              }}
            >
              Advance demo status →
            </button>
          )}
        </div>
        <dl className="detail-fields">
          {record.trackingAttachment && (
            <div>
              <dt>Tracking attachment</dt>
              <dd>{record.trackingAttachment.name} (demo session)</dd>
            </div>
          )}
          {record.issuedAt && (
            <div>
              <dt>{isPersistedKind(record.kind) ? "Issued" : "Issued (demo)"}</dt>
              <dd>
                {isPersistedKind(record.kind)
                  ? displayInvoiceDateTime(record.issuedAt)
                  : new Date(record.issuedAt).toLocaleString()}
              </dd>
            </div>
          )}
          <div>
            <dt>Owner</dt>
            <dd>{record.owner}</dd>
          </div>
          <div>
            <dt>{isPersistedKind(record.kind) ? "Value" : "Illustrative value"}</dt>
            <dd>
              {record.kind === "Tax invoice" || record.kind === "Credit note"
                ? formatInvoiceMoney(
                    record.kind === "Credit note"
                      ? creditNoteValue || record.amount.toFixed(2)
                      : invoiceValue || record.amount.toFixed(2),
                    invoiceCurrency,
                  )
                : formatMoney(record.amount)}
            </dd>
          </div>
          <div>
            <dt>Last updated</dt>
            <dd>{record.updated}</dd>
          </div>
          {!isPersistedKind(record.kind) && (
            <div>
              <dt>Workspace</dt>
              <dd>Current demo tenant</dd>
            </div>
          )}
        </dl>
        {record.kind === "Lead" && (
          <section className="followup-editor">
            <h3>Follow-up</h3>
            <form
              key={`${record.id}-${record.followUp?.date ?? ""}-${record.followUp?.action ?? ""}`}
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const action = String(data.get("action") ?? "").trim();
                const date = String(data.get("date") ?? "");
                if (action && date) onFollowUpChange(record, { action, date });
              }}
            >
              <label className="field">
                <span>Action</span>
                <input
                  name="action"
                  defaultValue={record.followUp?.action ?? ""}
                  required
                  maxLength={150}
                  placeholder="e.g. Call customer"
                />
              </label>
              <label className="field">
                <span>Date</span>
                <input
                  type="date"
                  name="date"
                  defaultValue={record.followUp?.date ?? ""}
                  required
                />
              </label>
              <div className="followup-actions">
                <Button className="primary-button" type="submit">
                  {record.followUp ? "Save changes" : "Schedule follow-up"}
                </Button>
                {record.followUp && (
                  <Button type="button" onClick={() => onFollowUpChange(record, undefined)}>
                    Mark complete
                  </Button>
                )}
              </div>
            </form>
          </section>
        )}
        {canPrint && stamp && !record.invoiceDetails?.some((section) => section.section === "Authorized signatory") && (
          <section className="invoice-detail-section">
            <h3>Authorized signatory</h3>
            <div className="detail-signature-preview">
              <span>{stamp.label}</span>
              <img src={compactPngPreview(stamp.preview)} alt={`${stamp.label} signature stamp`} />
            </div>
          </section>
        )}
        {record.invoiceDetails?.map((section) => (
          <section className="invoice-detail-section" key={section.section}>
            <h3>{section.section}</h3>
            <dl className="detail-fields">
              {section.fields
                .filter((field) => field.label !== "Signature stamp id")
                .map((field, index) => (
                <div key={`${field.label}-${index}`}>
                  <dt>{field.label}</dt>
                  <dd>
                    {field.label === "Signature stamp" && stamp
                      ? stamp.label
                      : record.kind === "Tax invoice" || record.kind === "Credit note"
                        ? displayInvoiceDetailValue(section.section, field.label, field.value, invoiceCurrency)
                        : field.value}
                  </dd>
                </div>
              ))}
            </dl>
            {section.section === "Authorized signatory" && stamp && (
              <div className="detail-signature-preview">
                <span>{stamp.label}</span>
                <img src={compactPngPreview(stamp.preview)} alt={`${stamp.label} signature stamp`} />
              </div>
            )}
          </section>
        ))}
        {printing && <DocumentPrintout record={record} stamps={stamps} />}
        <section className="timeline">
          <h3>Activity timeline</h3>
          {(isPersistedKind(record.kind)
            ? [
                {
                  text: "Record created",
                  when: record.createdAt ? displayInvoiceDateTime(record.createdAt) : "—",
                },
                { text: `Status: ${record.status}`, when: record.updated },
              ]
            : [
                { text: "Record created in demo workspace", when: "24 Nov 2026 · 09:30" },
                { text: `Status: ${record.status}`, when: "Today · 10:42" },
                { text: "Commercial history is illustrative", when: "Today · 10:42" },
              ]
          ).map((item) => (
            <div key={item.text}>
              <span className="timeline-dot" />
              <p>
                {item.text}
                <small>{item.when}</small>
              </p>
            </div>
          ))}
        </section>
        {!isPersistedKind(record.kind) && (
          <div className="detail-disclaimer">
            This record is fictional. Changes reset when you refresh the page.
          </div>
        )}
      </section>
    </div>
  );
}

function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span aria-hidden="true">⌕</span>
      <strong>{title}</strong>
      <p>{text}</p>
      {action}
    </div>
  );
}

function UnavailablePage({
  tenantName,
  path,
  onBack,
}: {
  tenantName: string;
  path: string;
  onBack: () => void;
}) {
  return (
    <main className="status-screen">
      <div className="status-card">
        <span className="brand-mark">C</span>
        <p className="eyebrow">WORKSPACE PREVIEW</p>
        <h1>This area isn’t available in this preview</h1>
        <p>
          <strong>{tenantName}</strong> may not have this module enabled, or the page {path} is
          outside this demo.
        </p>
        <p>Plan access and user permissions must be confirmed by a connected service.</p>
        <Button className="primary-button" onClick={onBack}>
          Return to dashboard
        </Button>
      </div>
    </main>
  );
}

function EntryExperience({
  path,
  step,
  setStep,
  done,
  setDone,
  draft,
  setDraft,
  onNavigate,
  onAuthenticate,
  onChangePassword,
}: {
  path: string;
  step: number;
  setStep: (step: number) => void;
  done: string[];
  setDone: (done: string[]) => void;
  draft: OnboardingDraft;
  setDraft: (draft: OnboardingDraft) => void;
  onNavigate: (path: string) => void;
  onAuthenticate: (email: string, password: string) => Promise<string>;
  onChangePassword: (password: string, newPassword: string) => Promise<string>;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const steps = ["Organization", "Appearance", "Business setup", "Invite team", "Review & launch"];
  const review = [
    { label: "Organization", value: draft.companyName.trim() || "Company name not provided" },
    { label: "Appearance", value: done[0] ?? "Default blue" },
    { label: "Business configuration", value: `${draft.modules.length} modules selected` },
    { label: "Invite team", value: draft.inviteEmail.trim() || "No teammate added" },
  ];
  if (path === "/onboarding")
    return (
      <main className="entry-screen">
        <div className="onboarding-card">
          <div className="entry-brand">
            <span className="brand-mark">C</span>
            <span>
              CRMS <small>WORKSPACE SETUP</small>
            </span>
          </div>
          <div className="onboarding-progress">
            <span>STEP {step + 1} OF 5</span>
            <div>
              {steps.map((item, index) => (
                <i key={item} className={index <= step ? "active" : ""} />
              ))}
            </div>
          </div>
          <p className="eyebrow">{(steps[step] ?? "Organization").toUpperCase()}</p>
          <h1>
            {
              [
                "Tell us about your company",
                "Make the workspace yours",
                "Choose a starting setup",
                "Bring your team along",
                "Ready to review",
              ][step]
            }
          </h1>
          <p className="entry-description">
            {
              [
                "Add the basics to personalize your workspace.",
                "Choose a brand color for your workspace preview.",
                "Start with the modules your team uses day to day.",
                "Invite colleagues when you are ready.",
                "Review your choices before entering the workspace.",
              ][step]
            }
          </p>
          {step === 0 && (
            <div className="entry-fields">
              <label className="field">
                <span>Company name</span>
                <input
                  value={draft.companyName}
                  onChange={(event) => setDraft({ ...draft, companyName: event.target.value })}
                  placeholder="Your company name"
                />
              </label>
              <label className="field">
                <span>Business type</span>
                <select
                  value={draft.businessType}
                  onChange={(event) => setDraft({ ...draft, businessType: event.target.value })}
                >
                  <option>Healthcare services</option>
                  <option>Professional services</option>
                  <option>Wholesale & distribution</option>
                  <option>Other</option>
                </select>
              </label>
              <label className="field">
                <span>Country</span>
                <select
                  value={draft.country}
                  onChange={(event) => setDraft({ ...draft, country: event.target.value })}
                >
                  <option>India</option>
                  <option>United Arab Emirates</option>
                  <option>United Kingdom</option>
                </select>
              </label>
            </div>
          )}
          {step === 1 && (
            <div className="onboarding-colors">
              {["#2358a7", "#1d766f", "#6543a5", "#b45a33"].map((color) => (
                <button
                  key={color}
                  aria-label={`Choose ${color}`}
                  className={done.includes(color) ? "selected" : ""}
                  style={{ background: color }}
                  onClick={() => setDone([color])}
                />
              ))}
              <p>Branding is a local preview. You can update it later in Settings.</p>
            </div>
          )}
          {step === 2 && (
            <div className="onboarding-checklist">
              {onboardingModules.map((item) => (
                <label key={item}>
                  <input
                    type="checkbox"
                    checked={draft.modules.includes(item)}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        modules: event.target.checked
                          ? [...draft.modules, item]
                          : draft.modules.filter((module) => module !== item),
                      })
                    }
                  />
                  <span>
                    <strong>{item}</strong>
                    <small>Included in your demo workspace setup</small>
                  </span>
                </label>
              ))}
            </div>
          )}
          {step === 3 && (
            <div className="entry-fields">
              <label className="field">
                <span>Teammate email (optional)</span>
                <input
                  type="email"
                  value={draft.inviteEmail}
                  onChange={(event) => setDraft({ ...draft, inviteEmail: event.target.value })}
                  placeholder="teammate@company.com"
                />
              </label>
              <p className="settings-note">
                This preview does not send invitations. You can add people later in Settings.
              </p>
            </div>
          )}
          {step === 4 && (
            <div className="review-list">
              {review.map((item) => (
                <div key={item.label}>
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </div>
              ))}
            </div>
          )}
          <div className="onboarding-actions">
            <Button onClick={() => (step ? setStep(step - 1) : onNavigate("/login"))}>
              {step ? "Back" : "Cancel"}
            </Button>
            <Button
              className="primary-button"
              disabled={step === 0 && !draft.companyName.trim()}
              onClick={() => (step < 4 ? setStep(step + 1) : onNavigate("/dashboard"))}
            >
              {step === 4 ? "Enter demo workspace" : "Continue →"}
            </Button>
          </div>
          <p className="entry-demo-note">SIMULATED SETUP · No tenant is created or configured.</p>
        </div>
      </main>
    );

  const status =
    path === "/invite/expired"
      ? {
          tag: "INVITATION",
          title: "This invitation has expired",
          body: "Ask your workspace administrator to send a new invitation. Resending is simulated in this preview.",
          action: "Preview resend",
        }
      : path === "/workspace/unavailable"
        ? {
            tag: "WORKSPACE STATUS",
            title: "Workspace is unavailable",
            body: "The workspace could not be loaded. In a live app, access and service status would be checked securely.",
            action: "Try demo workspace",
          }
        : path === "/billing/suspended"
          ? {
              tag: "SUBSCRIPTION STATUS",
              title: "Workspace access is paused",
              body: "Contact your company administrator to review the subscription. Billing status is not connected in this preview.",
              action: "Return to sign in",
            }
          : path === "/activation"
            ? {
                tag: "ACCOUNT ACTIVATION",
                title: "Finish setting up your account",
                body: "Email verification and password setup require connected identity services. Continue to the onboarding preview to explore the experience.",
                action: "Continue setup preview",
              }
            : null;
  if (status)
    return (
      <main className="entry-screen">
        <div className="entry-card">
          <div className="entry-brand">
            <span className="brand-mark">C</span>
            <span>
              CRMS <small>COMPANY WORKSPACE</small>
            </span>
          </div>
          <p className="eyebrow">{status.tag}</p>
          <h1>{status.title}</h1>
          <p className="entry-description">{status.body}</p>
          <Button
            className="primary-button full-button"
            onClick={() =>
              onNavigate(
                path === "/activation"
                  ? "/onboarding"
                  : path === "/invite/expired"
                    ? "/login"
                    : "/dashboard",
              )
            }
          >
            {status.action}
          </Button>
          <button className="plain-link" onClick={() => onNavigate("/login")}>
            Back to sign in
          </button>
        </div>
      </main>
    );
  if (path === "/change-password") {
    return (
      <main className="entry-screen sign-in-screen">
        <section className="sign-in-card" aria-label="Change tenant administrator password">
          <aside className="sign-in-context">
            <div className="entry-brand">
              <span className="brand-mark">C</span>
              <span>
                CRMS <small>COMPANY WORKSPACE</small>
              </span>
            </div>
            <p className="eyebrow">FIRST SIGN-IN</p>
            <h2>Set your own password.</h2>
            <p className="sign-in-context-copy">
              The temporary password works only for the first sign-in. Choose a new password of at
              least 12 characters.
            </p>
          </aside>
          <div className="sign-in-panel">
            <div className="sign-in-heading">
              <p className="eyebrow">ACCOUNT SECURITY</p>
              <h1>Change password</h1>
              <p>Enter the temporary password, then choose your own password.</p>
            </div>
            <form
              className="login-form"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const password = String(data.get("password") ?? "");
                const newPassword = String(data.get("newPassword") ?? "");
                const confirmPassword = String(data.get("confirmPassword") ?? "");
                if (newPassword !== confirmPassword) {
                  setLoginError("The new passwords do not match.");
                  return;
                }
                setSigningIn(true);
                setLoginError("");
                void onChangePassword(password, newPassword)
                  .then((destination) => onNavigate(destination))
                  .catch((reason: unknown) => {
                    setLoginError(
                      reason instanceof Error ? reason.message : "Unable to update the password.",
                    );
                  })
                  .finally(() => setSigningIn(false));
              }}
            >
              <label className="field">
                <span>Temporary password</span>
                <input autoComplete="current-password" name="password" type="password" required />
              </label>
              <label className="field">
                <span>New password</span>
                <input
                  autoComplete="new-password"
                  name="newPassword"
                  type="password"
                  minLength={12}
                  required
                />
              </label>
              <label className="field">
                <span>Confirm new password</span>
                <input
                  autoComplete="new-password"
                  name="confirmPassword"
                  type="password"
                  minLength={12}
                  required
                />
              </label>
              {loginError && (
                <p className="login-error" id="login-error" role="alert">
                  {loginError}
                </p>
              )}
              <Button className="primary-button full-button" type="submit" disabled={signingIn}>
                {signingIn ? "Saving…" : "Save password"}
              </Button>
            </form>
          </div>
        </section>
      </main>
    );
  }
  return (
    <main className="entry-screen sign-in-screen">
      <section className="sign-in-card" aria-label="CRMS tenant workspace sign in">
        <aside className="sign-in-context">
          <div className="entry-brand">
            <span className="brand-mark">C</span>
            <span>
              CRMS <small>COMPANY WORKSPACE</small>
            </span>
          </div>
          <p className="eyebrow">YOUR TEAM&apos;S WORKFLOW</p>
          <h2>From first conversation to fulfilled order.</h2>
          <p className="sign-in-context-copy">
            Keep customer activity and commercial handoffs together in one workspace.
          </p>
          <div className="workflow-sequence" aria-label="Leads, documents, fulfillment">
            <span>Leads</span>
            <span aria-hidden="true">→</span>
            <span>Documents</span>
            <span aria-hidden="true">→</span>
            <span>Fulfillment</span>
          </div>
          <p className="sign-in-context-footnote">
            A focused home for your company&apos;s daily work.
          </p>
        </aside>

        <div className="sign-in-panel">
          <div className="sign-in-heading">
            <p className="eyebrow">WORKSPACE</p>
            <h1>Sign in to your workspace</h1>
            <p>Use the email and password set for your company account.</p>
          </div>
          <form
            className="login-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const email = String(data.get("username") ?? "")
                .trim()
                .toLowerCase();
              const password = String(data.get("password") ?? "");
              setSigningIn(true);
              setLoginError("");
              void onAuthenticate(email, password)
                .then((destination) => onNavigate(destination))
                .catch((reason: unknown) => {
                  setLoginError(
                    reason instanceof Error ? reason.message : "Invalid sign-in details.",
                  );
                })
                .finally(() => setSigningIn(false));
            }}
          >
            <label className="field">
              <span>Email</span>
              <input
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                name="username"
                type="email"
                placeholder="Enter email"
                aria-invalid={Boolean(loginError)}
                onChange={() => setLoginError("")}
                required
              />
            </label>
            <label className="field">
              <span>Password</span>
              <div className="login-password-field">
                <input
                  autoComplete="current-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter password"
                  aria-invalid={Boolean(loginError)}
                  onChange={() => setLoginError("")}
                  required
                />
                <Button
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="password-toggle"
                  onClick={() => setShowPassword((visible) => !visible)}
                  type="button"
                >
                  {showPassword ? "Hide" : "Show"}
                </Button>
              </div>
            </label>
            {loginError && (
              <p className="login-error" id="login-error" role="alert">
                {loginError}
              </p>
            )}
            <Button className="primary-button full-button" type="submit" disabled={signingIn}>
              {signingIn ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </div>
      </section>
    </main>
  );
}
