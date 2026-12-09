"use client";

import {
  useEffect,
  useContext,
  useMemo,
  useRef,
  useState,
  createContext,
  type CSSProperties,
  type Dispatch,
  type FormEvent,
  type RefObject,
  type ReactNode,
  type SetStateAction,
} from "react";
import Link from "next/link";
import { QuotationForm, QuotationsList } from "./QuotationPage";
import { InvoiceRecords } from "./InvoiceRecords";
import { CreditNoteForm } from "./CreditNoteForm";
import { EInvoiceForm } from "./EInvoiceForm";
import { DeliveryChallanPage } from "./DeliveryChallanPage";
import { SalesOutreachPage } from "./SalesOutreachPage";
import { OrderTrackingPage } from "./OrderTrackingPage";
import { AnalysisReport } from "./AnalysisReport";
import { PaymentReport } from "./PaymentReport";
import { CustomerReport } from "./CustomerReport";
import { GeographicReport } from "./GeographicReport";
import { WorkspaceTour } from "./WorkspaceTour";
import { filterDashboardLeads } from "./dashboard-filtering";
import {
  canAccessSettingsRoute,
  hasModuleAccessForRoute,
  isSettingsRoute,
} from "./workspace-route-access";
import AppearanceStudio from "./AppearanceStudio";
import { usePathname } from "next/navigation";
import { Button } from "@crms/ui";
import {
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
  loadAppearanceAsset,
  saveAppearanceAssets,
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
  taxInvoiceRelatedRecordIds,
  tenants,
  type DemoRecord,
} from "./mock-data";
import {
  demoAccountForTenant,
  demoCurrencyOptions,
  demoEmployee,
  demoPassword,
  demoTenantConfigStorageKey,
  defaultWorkspaceConfiguration,
  findDemoLogin,
  parseWorkspaceConfiguration,
  orderTrackingWorkflowTemplates,
  tenantConfigId,
  type DemoLogin,
  type DemoCurrencyCode,
  type DemoWorkspaceUser,
  type DemoWorkspaceConfiguration,
  type DemoOrderTrackingStageDefinition,
  type OrderTrackingWorkflowTemplate,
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
const demoSessionKey = "crms-workspace-demo-session";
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

type NewWorkspaceUser = Omit<DemoWorkspaceUser, "id">;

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

function displayRecordKind(kind: string) {
  return kind === "Introduction" ? "Sales Outreach" : kind;
}

function displayRecordKindLower(kind: string) {
  return displayRecordKind(kind).toLowerCase();
}

function leadOwnerId(record: DemoRecord) {
  return (
    record.ownerId ??
    (record.owner === "Aarav Shah"
      ? "demo-admin"
      : record.owner === "Mira Patel"
        ? "demo-employee"
        : undefined)
  );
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

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function localDateDaysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const organizationDefaults = (tenant: (typeof tenants)[number]): OrganizationSettings => ({
  name: tenant.name,
  subdomain: `${tenant.name.toLowerCase().replaceAll(" ", "-")}.crms.demo`,
  email: "hello@example.demo",
  region: "India",
});

function titleFor(path: string) {
  return (
    groups.flatMap((group) => group.items).find((item) => item.path === path)?.label ?? "Workspace"
  );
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
  const [signedInUsername, setSignedInUsername] = useState("admin");
  const [workspaceConfigReady, setWorkspaceConfigReady] = useState(false);
  const [workspaceConfig, setWorkspaceConfig] = useState<DemoWorkspaceConfiguration>(
    defaultWorkspaceConfiguration,
  );
  const [appearanceAssetUrls, setAppearanceAssetUrls] = useState<AppearanceAssetUrls>({});
  const [tenantIndex, setTenantIndex] = useState(0);
  const [recordsByTenant, setRecordsByTenant] = useState<Record<number, DemoRecord[]>>({
    0: initialRecords,
    1: orchardRecords,
  });
  const [stampsByTenant, setStampsByTenant] = useState<Record<number, SignatureStamp[]>>({});
  const [invoiceFormOpen, setInvoiceFormOpen] = useState(false);
  const [creditNoteFormOpen, setCreditNoteFormOpen] = useState(false);
  const [quotationFormOpen, setQuotationFormOpen] = useState(false);
  const [outreachFormOpen, setOutreachFormOpen] = useState(false);
  const [orderFormOpen, setOrderFormOpen] = useState(false);
  const [proformaFormOpen, setProformaFormOpen] = useState(false);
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
  }, [path]);

  const tenant = {
    ...tenants[tenantIndex]!,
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
    const refreshTenantAccess = () => {
      const key = tenants[tenantIndex]!.slug;
      const assignment = readTenantModuleAssignment(key);
      const optionalFeatures = readTenantOptionalFeatures(key);
      setTenantModuleAssignment((current) =>
        JSON.stringify(current) === JSON.stringify(assignment) ? current : assignment,
      );
      setTenantOptionalFeatures((current) =>
        current.join(",") === optionalFeatures.join(",") ? current : optionalFeatures,
      );
    };
    refreshTenantAccess();
    const interval = window.setInterval(refreshTenantAccess, 750);
    window.addEventListener("focus", refreshTenantAccess);
    document.addEventListener("visibilitychange", refreshTenantAccess);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshTenantAccess);
      document.removeEventListener("visibilitychange", refreshTenantAccess);
    };
  }, [tenantIndex]);
  const availableTenantModules = tenant.modules;
  const tenantConfigIdValue = tenantConfigId(tenant);
  const tenantConfiguration =
    workspaceConfig[tenantConfigIdValue] ?? defaultWorkspaceConfiguration()[tenantConfigIdValue]!;
  const appearance = tenantConfiguration.appearance;
  useEffect(() => {
    setOrganization({ name: appearance.workspaceDisplayName, ...tenantConfiguration.organization });
  }, [tenantConfigIdValue, appearance.workspaceDisplayName, tenantConfiguration.organization]);
  const currentUser = demoAccountForTenant(signedInUsername, tenantIndex, workspaceConfig);
  const role = currentUser?.role ?? "Employee";
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      document.title = `${appearance.workspaceDisplayName} | CRMS Workspace`;
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [appearance]);
  useEffect(() => {
    let disposed = false;
    const objectUrls: string[] = [];
    const assetIds = [appearance.logoAssetId, appearance.faviconAssetId, appearance.backgroundAssetId];
    void Promise.all(assetIds.map((assetId) => assetId ? loadAppearanceAsset(assetId) : null))
      .then((blobs) => {
        const nextUrls: Record<string, string | undefined> = {};
        blobs.forEach((blob, index) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          objectUrls.push(url);
          const assetId = assetIds[index];
          if (assetId) nextUrls[assetId] = url;
          if (index === 0) nextUrls.logo = url;
          if (index === 1) nextUrls.favicon = url;
          if (index === 2) nextUrls.background = url;
        });
        if (disposed) objectUrls.forEach(URL.revokeObjectURL);
        else setAppearanceAssetUrls(nextUrls);
      })
      .catch(() => {
        if (!disposed) setAppearanceAssetUrls({});
      });
    return () => {
      disposed = true;
      objectUrls.forEach(URL.revokeObjectURL);
    };
  }, [tenantConfigIdValue, appearance.logoAssetId, appearance.faviconAssetId, appearance.backgroundAssetId]);
  const records = recordsByTenant[tenantIndex] ?? [];
  const featureAccessModules = currentUser?.featurePaths?.flatMap((featurePath) => {
    const group = groups.find((item) => item.items.some((entry) => entry.path === featurePath));
    const entry = group?.items.find((item) => item.path === featurePath);
    if (!group || !entry) return [];
    const moduleId = entry.moduleId ?? group.moduleId ?? group.id;
    return [moduleId === "global-search" ? "reports" : moduleId];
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
      : records.filter(
          (record) =>
            effectiveModules.includes(moduleForRecordKind(record.kind)) &&
            (record.kind !== "Lead" || (currentUser && leadOwnerId(record) === currentUser.id)),
        );
  const activeRecords = visibleRecords.filter((record) => !isRecycledLead(record));
  const assignableModules = groups
    .filter((group) => !["admin", "global-search", "settings"].includes(group.id))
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
            availableTenantModules.includes(
              (item.moduleId ?? group.moduleId ?? group.id) === "global-search"
                ? "reports"
                : (item.moduleId ?? group.moduleId ?? group.id),
            ) &&
            (!tenantModuleAssignment || tenantModuleAssignment.featurePaths.includes(item.path)),
        )
        .map((item) => ({ ...item, section: group.section })),
    )
    .filter(
      (item, index, all) => all.findIndex((candidate) => candidate.path === item.path) === index,
    );
  const workspaceMembers: WorkspaceMember[] = [
    {
      id: "demo-admin",
      name: "Aarav Shah",
      email: "admin",
      role: "Company admin",
      modules,
    },
    ...(tenantIndex === 0 ? [{ ...demoEmployee, role: "Employee" as const }] : []),
    ...tenantConfiguration.users.map((user) => ({ ...user, role: "Employee" as const })),
  ];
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
        group.items.some((item) => item.path === path),
    )?.id ?? "dashboard";
  const activeModule =
    path === "/settings/profile"
      ? "profile"
      : activeGroup === "global-search"
        ? "reports"
        : (groups
            .find((group) => group.id === activeGroup)
            ?.items.find((item) => item.path === path)?.moduleId ??
          groups.find((group) => group.id === activeGroup)?.moduleId ??
          activeGroup);
  const hasFeatureAccess = (groupId: string, featurePath: string, moduleId?: string) => {
    if (groupId === "settings") return canAccessSettingsRoute(role, featurePath);
    if (tenantModuleAssignment && !tenantModuleAssignment.featurePaths.includes(featurePath))
      return false;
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
    "/activation",
    "/invite/expired",
    "/workspace/unavailable",
    "/billing/suspended",
    "/onboarding",
  ].includes(path);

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

  const searchableRecords = useMemo(
    () =>
      activeRecords
        .filter((record) =>
          `${record.name} ${record.detail} ${record.id} ${record.owner}`
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
        .slice(0, 5),
    [search, activeRecords],
  );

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
    const assetIds = await saveAppearanceAssets(tenantConfigIdValue, assetChanges);
    updateTenantAppearance({ ...nextAppearance, ...assetIds });
  };

  const resetTenantAppearance = async () => {
    if (role !== "Company admin") throw new Error("Only a company admin can reset workspace branding.");
    await saveAppearanceAssets(tenantConfigIdValue, { logo: null, favicon: null, background: null });
    updateTenantAppearance(defaultTenantAppearance(appearance.workspaceDisplayName, tenant.accent));
  };

  const updateTenantCurrency = (currency: DemoCurrencyCode) =>
    setWorkspaceConfig((current) => ({
      ...current,
      [tenantConfigIdValue]: {
        ...(current[tenantConfigIdValue] ?? tenantConfiguration),
        currency,
      },
    }));

  const saveOrganization = () => {
    const name = organization.name.trim().slice(0, 120);
    if (!name) return false;
    setWorkspaceConfig((current) => {
      const configuration = current[tenantConfigIdValue] ?? tenantConfiguration;
      return {
        ...current,
        [tenantConfigIdValue]: {
          ...configuration,
          appearance: { ...configuration.appearance, workspaceDisplayName: name },
          organization: {
            subdomain: organization.subdomain.trim().slice(0, 253),
            email: organization.email.trim().slice(0, 254),
            region: organization.region,
          },
        },
      };
    });
    return true;
  };

  const updateSalesOutreachSettings = (
    updates: Partial<(typeof tenantConfiguration)["salesOutreach"]>,
  ) => {
    if (role !== "Company admin") return;
    setWorkspaceConfig((current) => {
      const configuration = current[tenantConfigIdValue] ?? tenantConfiguration;
      return {
        ...current,
        [tenantConfigIdValue]: {
          ...configuration,
          salesOutreach: { ...configuration.salesOutreach, ...updates },
        },
      };
    });
  };

  const saveOrderTrackingWorkflow = (
    workflow: DemoOrderTrackingStageDefinition[],
    template: OrderTrackingWorkflowTemplate,
  ) => {
    if (role !== "Company admin" || !tenant.modules.includes("operations")) return;
    setWorkspaceConfig((current) => {
      const configuration = current[tenantConfigIdValue] ?? tenantConfiguration;
      return {
        ...current,
        [tenantConfigIdValue]: {
          ...configuration,
          orderTrackingWorkflow: workflow.map((stage, index) => ({
            ...stage,
            sequence: index + 1,
          })),
          orderTrackingTemplate: template,
          orderTrackingWorkflowVersion: configuration.orderTrackingWorkflowVersion + 1,
        },
      };
    });
  };

  const createWorkspaceUser = (draft: NewWorkspaceUser): string | null => {
    const name = draft.name.trim();
    const email = draft.email.trim().toLowerCase();
    if (!name) return "Enter the user's name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid work email.";
    if (email === "admin" || email === "employee") return "That demo username is reserved.";
    const alreadyUsed = tenants.some((company) =>
      (workspaceConfig[tenantConfigId(company)]?.users ?? []).some(
        (user) => user.email.toLowerCase() === email,
      ),
    );
    if (alreadyUsed) return "A user with that email already exists in this demo.";
    const availableFeatures = new Set(assignableFeatures.map((item) => item.path));
    const featurePaths = Array.from(
      new Set(
        draft.featurePaths?.filter((featurePath) => availableFeatures.has(featurePath)) ?? [],
      ),
    );
    const availableModules = new Set(assignableModules.map((item) => item.id));
    const grantedModules = Array.from(
      new Set([
        "dashboard",
        ...featurePaths.flatMap((featurePath) => {
          const group = groups.find((item) =>
            item.items.some((entry) => entry.path === featurePath),
          );
          const entry = group?.items.find((item) => item.path === featurePath);
          const moduleId = entry?.moduleId ?? group?.moduleId ?? group?.id;
          return moduleId && availableModules.has(moduleId) ? [moduleId] : [];
        }),
      ]),
    );

    setWorkspaceConfig((current) => {
      const currentConfiguration = current[tenantConfigIdValue] ?? tenantConfiguration;
      return {
        ...current,
        [tenantConfigIdValue]: {
          ...currentConfiguration,
          users: [
            ...currentConfiguration.users,
            {
              id: window.crypto.randomUUID(),
              name,
              email,
              modules: grantedModules,
              featurePaths,
            },
          ],
        },
      };
    });
    setDialog(null);
    notify(`Created ${name}. They can sign in as ${email} with demo password ${demoPassword}.`);
    return null;
  };

  const authenticateDemoUser = (usernameInput: string) => {
    const account = findDemoLogin(usernameInput.trim().toLowerCase(), workspaceConfig);
    if (!account) return null;
    try {
      window.sessionStorage.setItem(demoSessionKey, account.email);
    } catch {
      // The preview session remains available until this tab is closed.
    }
    setSignedInUsername(account.email);
    setTenantIndex(account.tenantIndex);
    setModules([...tenants[account.tenantIndex]!.modules]);
    setIsAuthenticated(true);
    return defaultPathForModules();
  };

  const logOut = () => {
    try {
      window.sessionStorage.removeItem(demoSessionKey);
    } catch {
      // The preview can still return to the sign-in screen when browser storage is disabled.
    }
    setIsAuthenticated(false);
    setSignedInUsername("");
    navigate("/login");
  };

  useEffect(() => {
    let storedConfiguration: string | null = null;
    let storedUsername: string | null = null;
    try {
      storedConfiguration = window.localStorage.getItem(demoTenantConfigStorageKey);
      storedUsername = window.sessionStorage.getItem(demoSessionKey);
    } catch {
      // The preview can still run when browser storage is disabled.
    }
    const configuration = parseWorkspaceConfiguration(storedConfiguration);
    setWorkspaceConfig(configuration);
    const username = storedUsername === "signed-in" ? "admin" : storedUsername?.toLowerCase();
    const account = username ? findDemoLogin(username, configuration) : null;
    if (account) {
      setSignedInUsername(account.email);
      setTenantIndex(account.tenantIndex);
      setModules([...tenants[account.tenantIndex]!.modules]);
      setIsAuthenticated(true);
    } else {
      try {
        window.sessionStorage.removeItem(demoSessionKey);
      } catch {
        // The preview can still run when browser storage is disabled.
      }
    }
    setWorkspaceConfigReady(true);
    setAuthReady(true);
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
    if (isAuthenticated && path === "/login" && currentUser)
      router.replace(defaultPathForModules());
    else if (!isAuthenticated && !isStarterPath) router.replace("/login");
  }, [authReady, currentUser, isAuthenticated, isStarterPath, modules, path, router]);

  const updateRecords = (transform: (current: DemoRecord[]) => DemoRecord[]) => {
    setRecordsByTenant((current) => ({
      ...current,
      [tenantIndex]: transform(current[tenantIndex] ?? []),
    }));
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
    if (rows.length > 0 && rows.every((row) => row.kind === "E-Waybill")) {
      const field = (record: DemoRecord, label: string) =>
        record.invoiceDetails
          ?.flatMap((section) => section.fields)
          .find((item) => item.label === label)?.value ?? "";
      const csv = [
        ["E-Waybill no.", "Tax invoice", "Customer", "Copies", "Notes", "Saved by", "Created"],
        ...rows.map((row) => [
          row.id,
          field(row, "Linked tax invoice"),
          row.name,
          field(row, "Attached copies"),
          field(row, "Notes"),
          row.owner,
          row.createdAt,
        ]),
      ]
        .map((line) => line.map(escape).join(","))
        .join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "crms-demo-e-waybills.csv";
      anchor.click();
      URL.revokeObjectURL(url);
      notify("Demo E-Waybills exported as CSV");
      return;
    }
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
        "Assigned to",
        "Status",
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
            row.owner,
            row.status,
          ]
            .map(escape)
            .join(",");
        }),
      ].join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "crms-demo-leads.csv";
      anchor.click();
      URL.revokeObjectURL(url);
      notify("Demo leads exported as CSV");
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

  const handleCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const firstName = String(data.get("firstName") ?? "").trim();
    const lastName = String(data.get("lastName") ?? "").trim();
    const name =
      selectedKind === "Lead"
        ? `${firstName} ${lastName}`.trim()
        : String(data.get("name") ?? "").trim();
    if (!name) return;
    const leadDetails =
      selectedKind === "Lead"
        ? {
            firstName,
            lastName,
            email: String(data.get("email") ?? "").trim(),
            phone: String(data.get("phone") ?? "").trim(),
            purpose: String(data.get("purpose") ?? "").trim(),
            requestFor: String(data.get("requestFor") ?? "").trim(),
            organization: String(data.get("organization") ?? "").trim(),
            address: String(data.get("address") ?? "").trim(),
            createdAt: new Date().toISOString(),
            whatsappStatus: "Not sent",
            countryIso: String(data.get("countryIso") ?? "IN")
              .trim()
              .toUpperCase(),
            origin: String(data.get("origin") ?? "Manual entry"),
          }
        : undefined;
    const record: DemoRecord = {
      id: `${selectedKind === "Lead" ? "LD" : selectedKind.slice(0, 2).toUpperCase()}-${String(Date.now()).slice(-6)}`,
      name: leadDetails?.organization || name,
      detail: leadDetails
        ? [leadDetails.purpose, leadDetails.requestFor].filter(Boolean).join(" · ") || "New inquiry"
        : String(data.get("detail") ?? "Demo workspace record"),
      status: selectedKind === "Lead" ? "Pending" : "Draft",
      owner: currentUser?.name ?? "Workspace user",
      ...(currentUser ? { ownerId: currentUser.id } : {}),
      amount: Number(data.get("amount") ?? 0) || 0,
      updated: "Just now",
      kind: selectedKind,
      createdAt: new Date().toISOString(),
      ...(data.get("leadId") ? { leadId: String(data.get("leadId")) } : {}),
      ...(leadDetails ? { leadDetails } : {}),
    };
    updateRecords((current) => [record, ...current]);
    setDialog(null);
    setSearch("");
    if (selectedKind === "Lead") setFilter("All statuses");
    notify(`${selectedKind} added to this demo view`);
  };

  const handleUpdateLead = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedRecord) return;
    const data = new FormData(event.currentTarget);
    const lead = selectedRecord.leadDetails;
    const firstName = String(data.get("firstName") ?? "").trim();
    const lastName = String(data.get("lastName") ?? "").trim();
    const leadDetails = {
      firstName,
      lastName,
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      purpose: String(data.get("purpose") ?? "").trim(),
      requestFor: String(data.get("requestFor") ?? "").trim(),
      organization: String(data.get("organization") ?? "").trim(),
      address: String(data.get("address") ?? "").trim(),
      createdAt: lead?.createdAt ?? new Date().toISOString(),
      whatsappStatus: lead?.whatsappStatus ?? "Not sent",
      countryIso: String(data.get("countryIso") ?? "IN")
        .trim()
        .toUpperCase(),
      origin: String(data.get("origin") ?? "Manual entry"),
    };
    const updated: DemoRecord = {
      ...selectedRecord,
      name: leadDetails.organization || `${firstName} ${lastName}`.trim(),
      detail:
        [leadDetails.purpose, leadDetails.requestFor].filter(Boolean).join(" · ") || "Lead inquiry",
      owner: selectedRecord.owner,
      updated: "Just now",
      leadDetails,
    };
    updateRecords((current) =>
      current.map((record) => (record.id === updated.id ? updated : record)),
    );
    setDialog(null);
    notify("Lead updated in this demo view");
  };

  const changeRecordStatus = (record: DemoRecord, status: string) => {
    if (record.kind === "Tax invoice") return;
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
    updateRecords((current) =>
      current.map((item) =>
        item.id === record.id && item.kind === "Lead"
          ? {
              ...item,
              deleted,
              status:
                !deleted && ["Archived", "Deleted"].includes(item.status) ? "Pending" : item.status,
              updated: "Just now",
            }
          : item,
      ),
    );
    setPage(0);
    setFilter("All statuses");
    notify(deleted ? "Lead moved to Recycle bin" : "Lead restored");
  };

  if ((!authReady && !isStarterPath) || (path === "/login" && !workspaceConfigReady)) {
    return (
      <main className="auth-check-screen" role="status">
        Checking demo access…
      </main>
    );
  }

  if (isStarterPath || (authReady && !isAuthenticated)) {
    return (
      <EntryExperience
        path={!isAuthenticated && !isStarterPath ? "/login" : path}
        step={onboardingStep}
        setStep={setOnboardingStep}
        done={onboardingDone}
        setDone={setOnboardingDone}
        draft={onboardingDraft}
        setDraft={setOnboardingDraft}
        onNavigate={navigate}
        onAuthenticate={authenticateDemoUser}
      />
    );
  }

  if (
    !hasModuleAccessForRoute(path, activeModule, effectiveModules) ||
    (() => {
      const group = groups.find((item) => item.items.some((entry) => entry.path === path));
      const feature = group?.items.find((item) => item.path === path);
      return Boolean(group && feature && !hasFeatureAccess(group.id, path, feature.moduleId));
    })() ||
    (role === "Employee" && isSettings && path !== "/settings/profile") ||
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
  const isGlobalSearch = path === "/global-search";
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
              <small>{tenant.plan} plan · Demo</small>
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
                        ? group.items.filter((item) => item.path === "/settings/profile")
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
                            {items.map((item) => (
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
                            ))}
                          </div>
                        )}
                      </section>
                    );
                  })}
              </div>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-help">
              <span className="help-dot">?</span>
              <span>
                <strong>Need a hand?</strong>
                <small>Open the help center</small>
              </span>
              <button
                aria-label="Open help center"
                onClick={() => notify("Help center preview is not connected")}
              >
                ↗
              </button>
            </div>
            <div className="sidebar-footnote">Preview only · demo records reset on refresh</div>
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
                  : groups.find((group) => group.id === activeGroup)?.label}
              </span>
              <i>/</i>
              <strong>
                {isDashboard ? "Overview" : isSettingsRoot ? "Settings" : titleFor(path)}
              </strong>
            </div>
            <div className="topbar-actions">
              <button type="button" className="workspace-tour-help" onClick={() => setTourReplay((value) => value + 1)}>Take a tour</button>
              {effectiveModules.includes("reports") && (
                <div className="global-search-wrap">
                  <label className="global-search" onClick={() => setSearchOpen(true)}>
                    <span aria-hidden="true">⌕</span>
                    <input
                      ref={searchInputRef}
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setSearchOpen(true);
                      }}
                      onFocus={() => setSearchOpen(true)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          setSearchOpen(false);
                          setSearch("");
                        }
                      }}
                      placeholder="Search workspace"
                      aria-label="Search workspace"
                    />
                    <kbd>⌘ K</kbd>
                  </label>
                  {searchOpen && search.trim() && (
                    <div className="search-results" role="listbox" aria-label="Search results">
                      {searchableRecords.length ? (
                        searchableRecords.map((record) => (
                          <button key={record.id} onClick={() => openRecord(record)}>
                            <span className="search-result-icon">{record.kind.slice(0, 1)}</span>
                            <span>
                              <strong>{record.name}</strong>
                              <small>
                                {record.id} · {record.kind}
                              </small>
                            </span>
                          </button>
                        ))
                      ) : (
                        <p>No matching demo records.</p>
                      )}
                    </div>
                  )}
                </div>
              )}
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
            <div className="preview-banner">
              <span className="preview-indicator" /> <strong>DEMO WORKSPACE</strong>
              <span>
                Demo records reset on refresh; user access and appearance settings sync across this
                browser&apos;s tabs.
              </span>
              <button onClick={() => navigate("/onboarding")}>
                View setup preview <span aria-hidden="true">→</span>
              </button>
            </div>
            {path === "/settings/profile" ? (
              <ProfilePage
                user={currentUser}
                modules={effectiveModules}
                availableModules={assignableModules}
              />
            ) : isAdmin ? (
              <AdminPage
                section={path.split("/").at(-1) ?? "users"}
                members={workspaceMembers}
                availableModules={assignableModules}
                stamps={stampsByTenant[tenantIndex] ?? []}
                setStamps={(update) =>
                  setStampsByTenant((current) => ({
                    ...current,
                    [tenantIndex]:
                      typeof update === "function" ? update(current[tenantIndex] ?? []) : update,
                  }))
                }
                openCreateUser={() => setDialog("create-user")}
              />
            ) : path === "/sales-documents/quotations" ? (
              quotationFormOpen ? (
                <QuotationForm
                  leads={activeRecords.filter((item) => item.kind === "Lead")}
                  stamps={stampsByTenant[tenantIndex] ?? []}
                  currency={tenantConfiguration.currency}
                  onCancel={() => setQuotationFormOpen(false)}
                  onSave={(record) => {
                    if (records.some((item) => item.id === record.id)) {
                      notify("A record with that quotation number already exists");
                      return;
                    }
                    updateRecords((current) => [
                      {
                        ...record,
                        owner: currentUser?.name ?? "Workspace user",
                        ...(currentUser ? { ownerId: currentUser.id } : {}),
                      },
                      ...current,
                    ]);
                    setQuotationFormOpen(false);
                    notify("Quotation draft saved in this demo view");
                  }}
                />
              ) : (
                <QuotationsList
                  records={activeRecords}
                  onCreate={() => setQuotationFormOpen(true)}
                  onOpen={openRecord}
                />
              )
            ) : proformaFormOpen && path === "/sales-documents/proforma-invoices" ? (
              <QuotationForm
                proforma
                leads={activeRecords.filter((item) => item.kind === "Lead")}
                quotations={activeRecords.filter((item) => item.kind === "Quotation")}
                stamps={stampsByTenant[tenantIndex] ?? []}
                currency={tenantConfiguration.currency}
                onCancel={() => setProformaFormOpen(false)}
                onSave={(record) => {
                  if (records.some((item) => item.id === record.id)) {
                    notify("A record with that invoice number already exists");
                    return;
                  }
                  updateRecords((current) => [
                    {
                      ...record,
                      owner: currentUser?.name ?? "Workspace user",
                      ...(currentUser ? { ownerId: currentUser.id } : {}),
                    },
                    ...current,
                  ]);
                  setProformaFormOpen(false);
                  notify("Proforma invoice draft saved in this demo view");
                }}
              />
            ) : (invoiceFormOpen && path === "/sales-documents/tax-invoices") ||
              path === "/sales-documents/tax-invoices/generate" ? (
              <TaxInvoiceForm
                stamps={stampsByTenant[tenantIndex] ?? []}
                leads={activeRecords.filter((item) => item.kind === "Lead")}
                sources={activeRecords.filter((item) =>
                  ["Quotation", "Proforma invoice"].includes(item.kind),
                )}
                onCancel={() => {
                  setInvoiceFormOpen(false);
                  if (path.endsWith("/generate")) navigate("/sales-documents/tax-invoices");
                }}
                onSave={(record) => {
                  if (records.some((item) => item.id === record.id)) {
                    notify("A record with that invoice number already exists");
                    return;
                  }
                  updateRecords((current) => [record, ...current]);
                  setInvoiceFormOpen(false);
                  if (path.endsWith("/generate")) navigate("/sales-documents/tax-invoices");
                  notify("Tax invoice draft added to this demo view");
                }}
              />
            ) : path === "/operations/delivery-challans" ? (
              <DeliveryChallanPage
                invoices={activeRecords.filter((record) => record.kind === "Tax invoice")}
                records={activeRecords}
                companyName={appearance.workspaceDisplayName}
                owner={currentUser?.name ?? "Workspace user"}
                stamps={stampsByTenant[tenantIndex] ?? []}
                onSave={(record) => {
                  if (
                    records.some(
                      (item) =>
                        item.kind === "Delivery challan" &&
                        item.id.trim().toLowerCase() === record.id.trim().toLowerCase(),
                    )
                  ) {
                    notify("A challan with that number already exists");
                    return false;
                  }
                  updateRecords((current) => [record, ...current]);
                  notify("Challan saved in this demo workspace");
                  return true;
                }}
              />
            ) : path === "/operations/e-invoice/generate" ? (
              <EInvoiceForm
                documentKind="E-Invoice"
                invoices={activeRecords.filter(
                  (record) => record.kind === "Tax invoice" && record.status === "Issued",
                )}
                owner={currentUser?.name ?? "Workspace user"}
                {...(currentUser ? { ownerId: currentUser.id } : {})}
                onCancel={() => navigate("/operations/e-invoice")}
                onSave={(record) => {
                  if (records.some((item) => item.id === record.id)) {
                    notify("An E-Invoice record with that ID already exists");
                    return;
                  }
                  updateRecords((current) => [record, ...current]);
                  navigate("/operations/e-invoice");
                  notify("E-Invoice record saved in this demo view");
                }}
              />
            ) : path === "/operations/e-waybill/generate" ? (
              <EInvoiceForm
                documentKind="E-Waybill"
                invoices={activeRecords.filter(
                  (record) => record.kind === "Tax invoice" && record.status === "Issued",
                )}
                owner={currentUser?.name ?? "Workspace user"}
                {...(currentUser ? { ownerId: currentUser.id } : {})}
                onCancel={() => navigate("/operations/e-waybill")}
                onSave={(record) => {
                  if (records.some((item) => item.id === record.id)) {
                    notify("An E-Waybill record with that ID already exists");
                    return;
                  }
                  updateRecords((current) => [record, ...current]);
                  navigate("/operations/e-waybill");
                  notify("E-Waybill record saved in this demo view");
                }}
              />
            ) : isDashboard ? (
              <Dashboard
                records={activeRecords}
                userName={currentUser?.name ?? "Workspace user"}
                userId={currentUser?.id ?? ""}
                isAdmin={role === "Company admin"}
                canLeads={effectiveModules.includes("leads")}
                canReports={effectiveModules.includes("reports")}
                canFinance={effectiveModules.includes("finance")}
                onOpen={openRecord}
                onCreate={openCreate}
                navigate={navigate}
              />
            ) : path === "/lead-journey" ? (
              <>
                <PageHeading
                  eyebrow="LEADS"
                  title="Leads journey"
                  description="Follow the linked records and activity for each lead."
                />
                <LinkedRecordChain
                  records={activeRecords}
                  onOpen={openRecord}
                  onArchive={(lead) =>
                    updateRecords((current) =>
                      current.map((item) =>
                        item.id === lead.id
                          ? { ...item, journeyArchivedAt: new Date().toISOString() }
                          : item,
                      ),
                    )
                  }
                />
              </>
            ) : isGlobalSearch ? (
              <GlobalSearchPage records={activeRecords} onOpen={openRecord} />
            ) : isSettings || isSettingsRoot ? (
              <SettingsPage
                setting={setting}
                modules={modules}
                setModules={setModules}
                tenant={tenant}
                organization={organization}
                setOrganization={setOrganization}
                onSaveOrganization={saveOrganization}
                tenantKey={tenantConfigIdValue}
                appearance={appearance}
                appearanceAssetUrls={appearanceAssetUrls}
                onApplyAppearance={applyTenantAppearance}
                onResetAppearance={resetTenantAppearance}
                currency={tenantConfiguration.currency}
                setCurrency={updateTenantCurrency}
                orderTrackingWorkflow={tenantConfiguration.orderTrackingWorkflow}
                orderTrackingTemplate={tenantConfiguration.orderTrackingTemplate}
                moduleAccessManagedByPlatform={Boolean(tenantModuleAssignment)}
                canConfigureOrderTrackingWorkflow={
                  role === "Company admin" && tenant.modules.includes("operations")
                }
                onSaveOrderTrackingWorkflow={saveOrderTrackingWorkflow}
                saved={savedSettings}
                setSaved={setSavedSettings}
                notify={notify}
              />
            ) : path === "/reports/leads" || path === "/reports/sales" ? (
              <AnalysisReport key={`${path}:${tenantConfiguration.currency}`} type={path.endsWith("leads") ? "leads" : "sales"} records={activeRecords} currency={tenantConfiguration.currency} onExport={exportCsv} onOpen={openRecord} />
            ) : path === "/reports/payments" ? (
              <PaymentReport workspaceReport={<ReportPage definition={pageDefinition} records={activeRecords} onExport={() => exportCsv(activeRecords.filter((record) => record.kind === "Payment"))} />} />
            ) : path === "/reports/customers" ? (
              <CustomerReport workspaceReport={<ReportPage definition={pageDefinition} records={activeRecords} onExport={() => exportCsv(activeRecords.filter((record) => record.kind === "Account"))} />} />
            ) : path === "/reports/geography" ? (
              <GeographicReport key={tenantConfigIdValue} records={activeRecords} currency={tenantConfiguration.currency} onExport={exportCsv} onOpen={openRecord} workspaceReport={<ReportPage definition={pageDefinition} records={activeRecords} onExport={() => exportCsv(activeRecords.filter((record) => record.kind === "Account"))} />} />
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
                invoices={activeRecords.filter(
                  (record) => record.kind === "Tax invoice" && record.status === "Issued",
                )}
                currency={tenantConfiguration.currency}
                onCancel={() => setCreditNoteFormOpen(false)}
                onSave={(record) => {
                  updateRecords((current) => [record, ...current]);
                  setCreditNoteFormOpen(false);
                  notify("Credit note draft saved in this demo view");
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
              />
            ) : path === "/sales-documents/introductions" ? (
              <SalesOutreachPage
                onFormChange={setOutreachFormOpen}
                records={activeRecords}
                leads={activeRecords.filter((record) => record.kind === "Lead")}
                currency={tenantConfiguration.currency}
                isAdmin={role === "Company admin"}
                settings={tenantConfiguration.salesOutreach}
                onUpdateSettings={updateSalesOutreachSettings}
                onSave={(record) => {
                  const existing = records.find((current) => current.id === record.id);
                  if (
                    existing &&
                    (existing.kind !== "Introduction" ||
                      !["Draft", "Email draft opened"].includes(existing.status))
                  ) {
                    notify("That outreach number already exists. Change it before saving.");
                    return false;
                  }
                  updateRecords((current) => [
                    record,
                    ...current.filter((item) => item.id !== record.id),
                  ]);
                  notify(
                    existing
                      ? "Sales outreach draft updated."
                      : "Sales outreach saved in this demo workspace.",
                  );
                  return true;
                }}
                onOpen={openRecord}
                notify={notify}
              />
            ) : path === "/operations/order-tracking" ? (
              <OrderTrackingPage
                onCreateTourChange={setOrderFormOpen}
                records={activeRecords}
                invoices={activeRecords.filter(
                  (record) => record.kind === "Tax invoice" && record.status === "Issued",
                )}
                users={workspaceMembers.map(({ id, name }) => ({ id, name }))}
                currentUser={currentUser?.name ?? "Workspace user"}
                isAdmin={role === "Company admin"}
                currency={tenantConfiguration.currency}
                workflowStages={tenantConfiguration.orderTrackingWorkflow}
                workflowTemplate={tenantConfiguration.orderTrackingTemplate}
                workflowVersion={tenantConfiguration.orderTrackingWorkflowVersion}
                onSaveWorkflow={saveOrderTrackingWorkflow}
                onCreate={(record) => {
                  if (
                    records.some(
                      (item) =>
                        item.id.trim().toLowerCase() === record.id.trim().toLowerCase() ||
                        (record.orderTracking?.invoiceId &&
                          (item.orderTracking?.invoiceId === record.orderTracking.invoiceId ||
                            (item.kind === "Order" &&
                              item.detail.includes(record.orderTracking.invoiceId)))),
                    )
                  ) {
                    notify("This invoice already has an order tracking record.");
                    return false;
                  }
                  updateRecords((current) => [record, ...current]);
                  notify("Order tracking record created in this demo workspace.");
                  return true;
                }}
                onUpdate={(record) => {
                  updateRecords((current) =>
                    current.map((item) => (item.id === record.id ? record : item)),
                  );
                }}
                onOpenInvoice={openRecord}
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
            record={dialog === "edit" ? (selectedRecord ?? undefined) : undefined}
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
        {dialog === "detail" && selectedRecord && (
          <RecordDialog
            record={records.find((item) => item.id === selectedRecord.id) ?? selectedRecord}
            onClose={() => setDialog(null)}
            onStatusChange={changeRecordStatus}
            onIssueInvoice={issueDemoInvoice}
            onFollowUpChange={(record, followUp) =>
              updateRecords((current) =>
                current.map((item) => (item.id === record.id ? { ...item, followUp } : item)),
              )
            }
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

function GlobalSearchPage({
  records,
  onOpen,
}: {
  records: DemoRecord[];
  onOpen: (record: DemoRecord) => void;
}) {
  const money = useMoneyFormatters();
  const formatMoney = money.format;
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [searchedNumber, setSearchedNumber] = useState<string | null>(null);
  const invoice = records.find(
    (record) =>
      record.kind === "Tax invoice" &&
      record.id.toLowerCase() === (searchedNumber ?? "").toLowerCase(),
  );
  const relatedRecords = invoice
    ? (taxInvoiceRelatedRecordIds[invoice.id] ?? [])
        .map((id) => records.find((record) => record.id === id))
        .filter((record): record is DemoRecord => record !== undefined)
    : [];
  const relatedGroups = [
    { label: "Sales documents", kinds: ["Quotation", "Proforma invoice"] },
    { label: "Matched lead", kinds: ["Lead"] },
    { label: "Delivery & tracking", kinds: ["Delivery challan", "Order"] },
    { label: "E-Invoice", kinds: ["E-Invoice"] },
  ]
    .map((group) => ({
      ...group,
      records: relatedRecords.filter((record) => group.kinds.includes(record.kind)),
    }))
    .filter((group) => group.records.length > 0);

  return (
    <>
      <PageHeading
        eyebrow="INSIGHTS"
        title="Global search"
        description="Find the records connected to a tax invoice."
      />
      <section className="panel invoice-search-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">SEARCH RECORDS</p>
            <h2>Search by tax invoice</h2>
          </div>
        </div>
        <form
          className="invoice-search-form"
          onSubmit={(event) => {
            event.preventDefault();
            const value = invoiceNumber.trim();
            if (value) setSearchedNumber(value);
          }}
        >
          <div className="invoice-search-field">
            <label htmlFor="tax-invoice-number">Tax invoice number</label>
            <input
              id="tax-invoice-number"
              name="invoiceNumber"
              autoComplete="off"
              required
              pattern={".*\\S.*"}
              title="Enter a tax invoice number"
              placeholder="e.g. TI-0314"
              value={invoiceNumber}
              onChange={(event) => {
                setInvoiceNumber(event.target.value);
                setSearchedNumber(null);
              }}
            />
          </div>
          <Button className="primary-button" type="submit">
            Search
          </Button>
        </form>
        <p className="invoice-search-hint">
          Searches the invoice, linked quotation and proforma, lead, delivery challan, order
          tracking, and E-Invoice.
        </p>
      </section>

      {searchedNumber === null ? (
        <section className="panel" aria-live="polite">
          <EmptyState
            title="No search yet"
            text="Enter a tax invoice number above to see its related records."
          />
        </section>
      ) : invoice ? (
        <section className="invoice-search-results" aria-live="polite">
          <div className="panel invoice-match-panel">
            <div>
              <p className="eyebrow">TAX INVOICE</p>
              <h2>{invoice.id}</h2>
              <p>{invoice.name}</p>
            </div>
            <span className="invoice-status">{invoice.status}</span>
            <strong>{formatMoney(invoice.amount)}</strong>
          </div>
          <div className="invoice-related-heading">
            <h2>Related records</h2>
            <span>{relatedRecords.length}</span>
          </div>
          <div className="invoice-related-grid">
            {relatedGroups.map((group) => (
              <section className="panel invoice-related-panel" key={group.label}>
                <div className="panel-heading">
                  <h3>{group.label}</h3>
                  <span>{group.records.length}</span>
                </div>
                <div className="invoice-related-list">
                  {group.records.map((record) => (
                    <button
                      className="invoice-related-record"
                      key={record.id}
                      onClick={() => onOpen(record)}
                    >
                      <span>
                        <strong>{record.name}</strong>
                        <small>
                          {record.id} · {record.kind} · {record.status}
                        </small>
                      </span>
                      <span aria-hidden="true">›</span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </section>
      ) : (
        <section className="panel" aria-live="polite">
          <EmptyState
            title="No matching tax invoice"
            text={`No tax invoice was found for ${searchedNumber}. Check the number and try again.`}
          />
        </section>
      )}
    </>
  );
}

function Dashboard({
  records,
  userName,
  userId,
  isAdmin,
  canLeads,
  canReports,
  canFinance,
  onOpen,
  onCreate,
  navigate,
}: {
  records: DemoRecord[];
  userName: string;
  userId: string;
  isAdmin: boolean;
  canLeads: boolean;
  canReports: boolean;
  canFinance: boolean;
  onOpen: (record: DemoRecord) => void;
  onCreate: (kind?: string) => void;
  navigate: (path: string) => void;
}) {
  const money = useMoneyFormatters();
  const [teamFollowUpsOpen, setTeamFollowUpsOpen] = useState(false);
  const [datePreset, setDatePreset] = useState<"all" | "7" | "30" | "90" | "custom">("all");
  const [customFromDate, setCustomFromDate] = useState("");
  const [customToDate, setCustomToDate] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [minimumAmount, setMinimumAmount] = useState("");
  const [maximumAmount, setMaximumAmount] = useState("");
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const teamButtonRef = useRef<HTMLButtonElement>(null);
  const formatMoney = money.format;
  const leads = records.filter((record) => record.kind === "Lead" && !record.deleted);
  const fromDate =
    datePreset === "custom"
      ? customFromDate
      : datePreset === "all"
        ? ""
        : localDateDaysAgo(Number(datePreset) - 1);
  const toDate = datePreset === "custom" ? customToDate : "";
  const filteredLeads = filterDashboardLeads(leads, {
    fromDate,
    toDate,
    owner: ownerFilter,
    status: statusFilter,
    source: sourceFilter,
    minAmount: minimumAmount === "" ? null : Number(minimumAmount),
    maxAmount: maximumAmount === "" ? null : Number(maximumAmount),
  });
  const activeLeads = filteredLeads.filter(
    (record) => !["Converted", "Rejected", "Disqualified", "Deleted"].includes(record.status),
  );
  const pipelineTotal = activeLeads.reduce((sum, lead) => sum + lead.amount, 0);
  const convertedLeads = filteredLeads.filter((lead) => lead.status === "Converted");
  const conversionRate = filteredLeads.length
    ? Math.round((convertedLeads.length / filteredLeads.length) * 100)
    : 0;
  const today = localToday();
  const followUpLeads = filteredLeads
    .filter((lead) => lead.followUp && leadOwnerId(lead) === userId)
    .sort((a, b) => a.followUp!.date.localeCompare(b.followUp!.date));
  const teamFollowUps = isAdmin
    ? filteredLeads
        .filter((lead) => lead.followUp && leadOwnerId(lead) !== userId)
        .sort((a, b) => a.followUp!.date.localeCompare(b.followUp!.date))
    : [];
  const followUps = followUpLeads.slice(0, 4);
  const owners = Array.from(new Set(leads.map((lead) => lead.owner))).sort();
  const statuses = Array.from(new Set(leads.map((lead) => lead.status))).sort();
  const sources = Array.from(
    new Set(
      leads
        .map((lead) => lead.leadDetails?.origin)
        .filter((source): source is string => Boolean(source)),
    ),
  ).sort();
  const hasActiveFilters = Boolean(
    datePreset !== "all" ||
      ownerFilter ||
      statusFilter ||
      sourceFilter ||
      minimumAmount ||
      maximumAmount,
  );
  const advancedFilterCount = [
    ownerFilter,
    statusFilter,
    sourceFilter,
    minimumAmount,
    maximumAmount,
  ].filter(Boolean).length;
  const payments = records.filter((record) => record.kind === "Payment");
  const received = payments
    .filter((payment) => payment.status === "Received")
    .reduce((sum, payment) => sum + payment.amount, 0);
  return (
    <>
      <PageHeading
        eyebrow={`${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} · Good morning`}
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
      {canLeads && (
        <section className="panel dashboard-filters" aria-label="Dashboard filters">
          <div className="dashboard-filter-toolbar">
            <div className="dashboard-filter-heading">
              <span className="dashboard-filter-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7h16M7 12h10M10 17h4" />
                </svg>
              </span>
              <div>
                <p className="dashboard-filter-title">Filters</p>
                <p className="dashboard-filter-summary" aria-live="polite">
                  {filteredLeads.length} of {leads.length} leads
                </p>
              </div>
            </div>
            <div className="dashboard-filter-controls">
              <label className="field dashboard-filter-field">
                <span>Created date</span>
                <select
                  value={datePreset}
                  onChange={(event) => setDatePreset(event.target.value as typeof datePreset)}
                >
                  <option value="all">All time</option>
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="90">Last 90 days</option>
                  <option value="custom">Custom range</option>
                </select>
              </label>
              {datePreset === "custom" && (
                <>
                  <label className="field dashboard-filter-field">
                    <span>From</span>
                    <input
                      type="date"
                      value={customFromDate}
                      max={customToDate || undefined}
                      onChange={(event) => setCustomFromDate(event.target.value)}
                    />
                  </label>
                  <label className="field dashboard-filter-field">
                    <span>To</span>
                    <input
                      type="date"
                      value={customToDate}
                      min={customFromDate || undefined}
                      onChange={(event) => setCustomToDate(event.target.value)}
                    />
                  </label>
                </>
              )}
              <button
                type="button"
                className="dashboard-filter-toggle"
                aria-expanded={advancedFiltersOpen}
                aria-controls="dashboard-advanced-options"
                onClick={() => setAdvancedFiltersOpen((open) => !open)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M4 7h10m4 0h2M4 17h2m4 0h10" />
                  <circle cx="16" cy="7" r="2" />
                  <circle cx="8" cy="17" r="2" />
                </svg>
                {advancedFiltersOpen ? "Hide advanced" : "Advanced"}
                {advancedFilterCount > 0 && (
                  <span className="dashboard-filter-count" aria-label={`${advancedFilterCount} active advanced filters`}>
                    {advancedFilterCount}
                  </span>
                )}
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  className="dashboard-filter-clear"
                  onClick={() => {
                    setDatePreset("all");
                    setCustomFromDate("");
                    setCustomToDate("");
                    setOwnerFilter("");
                    setStatusFilter("");
                    setSourceFilter("");
                    setMinimumAmount("");
                    setMaximumAmount("");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>
          <div
            className="dashboard-advanced-grid"
            id="dashboard-advanced-options"
            hidden={!advancedFiltersOpen}
          >
            <label className="field dashboard-filter-field">
              <span>Owner</span>
              <select value={ownerFilter} onChange={(event) => setOwnerFilter(event.target.value)}>
                <option value="">All owners</option>
                {owners.map((owner) => (
                  <option key={owner} value={owner}>
                    {owner}
                  </option>
                ))}
              </select>
            </label>
            <label className="field dashboard-filter-field">
              <span>Lead stage / status</span>
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="">All stages and statuses</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>
            <label className="field dashboard-filter-field">
              <span>Lead source</span>
              <select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}>
                <option value="">All sources</option>
                {sources.map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>
            </label>
            <label className="field dashboard-filter-field">
              <span>Minimum lead value</span>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={minimumAmount}
                onChange={(event) => setMinimumAmount(event.target.value)}
              />
            </label>
            <label className="field dashboard-filter-field">
              <span>Maximum lead value</span>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={maximumAmount}
                onChange={(event) => setMaximumAmount(event.target.value)}
              />
            </label>
          </div>
        </section>
      )}
      {(canLeads || canFinance) && (
        <section className="metric-grid dashboard-metrics" aria-label="Workspace summary">
          {canLeads && (
            <Metric
              label="Total leads"
              value={String(filteredLeads.length)}
              note="Leads matching the selected filters"
            />
          )}
          {canLeads && (
            <Metric
              label="Open opportunities"
              value={String(activeLeads.length)}
              note="Matching leads in the active pipeline"
            />
          )}
          {canLeads && (
            <Metric
              label="Conversion rate"
              value={`${conversionRate}%`}
              note={`${convertedLeads.length} converted leads in this view`}
            />
          )}
          {canLeads && (
            <Metric
              label="Pipeline value"
              value={formatMoney(pipelineTotal)}
              note="Estimated value of matching open leads"
            />
          )}
          {canLeads && (
            <Metric
              label="Scheduled follow-ups"
              value={String(followUpLeads.length)}
              note="Matching open follow-ups assigned to you"
            />
          )}
          {canFinance && (
            <Metric
              label="Payments received"
              value={formatMoney(received)}
              note="Workspace-wide demo total; lead filters do not apply"
            />
          )}
        </section>
      )}
      {canLeads ? (
        <>
          <section className="panel dashboard-trend-panel">
            <PipelineValueChart leads={activeLeads} />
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
                  <strong>
                    {followUpLeads.filter((lead) => lead.followUp!.date < today).length}
                  </strong>
                </div>
                <div>
                  <span>Today</span>
                  <strong>
                    {followUpLeads.filter((lead) => lead.followUp!.date === today).length}
                  </strong>
                </div>
                <div>
                  <span>Upcoming</span>
                  <strong>
                    {followUpLeads.filter((lead) => lead.followUp!.date > today).length}
                  </strong>
                </div>
              </div>
              <div className="action-list">
                {followUps.map((lead) => (
                  <button className="action-row" key={lead.id} onClick={() => onOpen(lead)}>
                    <span className="action-main">
                      <strong>{lead.name}</strong>
                      <small>{lead.followUp!.action}</small>
                    </span>
                    <span className="action-time">
                      {lead.followUp!.date < today
                        ? "Overdue - "
                        : lead.followUp!.date === today
                          ? "Today - "
                          : ""}
                      {lead.followUp!.date}
                    </span>
                    <span className="row-arrow" aria-hidden="true">
                      ›
                    </span>
                  </button>
                ))}
                {!followUps.length && (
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
                {primaryStages.slice(0, 6).map((stage) => {
                  const count = activeLeads.filter((lead) => lead.status === stage).length;
                  const width = (count / Math.max(1, activeLeads.length)) * 100;
                  return (
                    <div className="pipeline-stage" key={stage}>
                      <div>
                        <span>{stage}</span>
                        <strong>
                          {count} {count === 1 ? "lead" : "leads"}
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
                          <small>
                            {lead.followUp!.date < today
                              ? "Overdue · "
                              : lead.followUp!.date === today
                                ? "Today · "
                                : ""}
                            {lead.followUp!.date}
                          </small>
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
            <RecordsTable records={filteredLeads.slice(0, 4)} onOpen={onOpen} compact />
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

function PipelineValueChart({ leads }: { leads: DemoRecord[] }) {
  const money = useMoneyFormatters();
  const [metric, setMetric] = useState<"value" | "count">("value");
  const [selected, setSelected] = useState<string | null>(null);
  const stages = primaryStages.slice(0, 6).map((label) => {
    const matching = leads.filter((lead) => lead.status === label);
    return {
      label,
      count: matching.length,
      value: matching.reduce((total, lead) => total + lead.amount, 0),
    };
  });
  const total =
    metric === "value" ? stages.reduce((sum, stage) => sum + stage.value, 0) : leads.length;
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
  onRemind,
}: {
  path: string;
  currentUserId: string | undefined;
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
}) {
  const { format: formatMoney } = useMoneyFormatters();
  const view = path === "/leads/pipeline" ? "pipeline" : "table";
  const isLeadPage = path.startsWith("/leads") && view === "table";
  const [originFilter, setOriginFilter] = useState("All origins");
  const [dateRange, setDateRange] = useState("All time");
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
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    if (dateRange === "Last 7 days") start.setDate(start.getDate() - 6);
    if (dateRange === "Last 30 days") start.setDate(start.getDate() - 29);
    rows = rows.filter((row) => {
      const createdAt = row.leadDetails?.createdAt;
      if (!createdAt) return false;
      const created = new Date(createdAt);
      return dateRange === "Today"
        ? created >= start && created < new Date(start.getTime() + 24 * 60 * 60 * 1000)
        : created >= start;
    });
  }
  const receivedTotal = rows
    .filter((row) => row.kind === "Payment" && row.status === "Received")
    .reduce((total, row) => total + row.amount, 0);
  const outstandingTotal = rows
    .filter((row) => row.kind === "Payment" && row.status !== "Received")
    .reduce((total, row) => total + row.amount, 0);
  const statuses = Array.from(
    new Set(
      records.filter((record) => record.kind === definition.kind).map((record) => record.status),
    ),
  );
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
      {path === "/leads/follow-ups" ? (
        <section className="panel action-panel" aria-label="Scheduled follow-ups">
          {rows.length ? (
            rows
              .slice()
              .sort((a, b) => a.followUp!.date.localeCompare(b.followUp!.date))
              .map((lead) => (
                <button className="action-row" key={lead.id} onClick={() => onOpen(lead)}>
                  <span className="action-main">
                    <strong>{lead.name}</strong>
                    <small>
                      {lead.followUp!.action} · {lead.owner}
                    </small>
                  </span>
                  <span className="action-time">{lead.followUp!.date}</span>
                  <span className="row-arrow" aria-hidden="true">
                    ›
                  </span>
                </button>
              ))
          ) : (
            <EmptyState title="No scheduled follow-ups" text="Open a lead to schedule an action." />
          )}
        </section>
      ) : view === "pipeline" ? (
        <PipelineBoard rows={rows} onOpen={onOpen} />
      ) : (
        <section className="panel records-panel">
          <div className={`records-toolbar ${isLeadPage ? "lead-records-toolbar" : ""}`}>
            <div className="records-count">
              <strong>{rows.length}</strong> {isLeadPage ? "leads" : "records"} <span>·</span>{" "}
              Updated just now
            </div>
            {isLeadPage ? (
              <LeadFilters
                records={records}
                rows={rows}
                statuses={statuses}
                search={search}
                setSearch={setSearch}
                filter={filter}
                setFilter={setFilter}
                originFilter={originFilter}
                setOriginFilter={setOriginFilter}
                dateRange={dateRange}
                setDateRange={setDateRange}
                ownerFilter={ownerFilter}
                setOwnerFilter={setOwnerFilter}
                pageSize={leadPageSize}
                setPageSize={setLeadPageSize}
                onExport={onExport}
                onCreate={onCreate}
                onReset={() => {
                  setSearch("");
                  setFilter("All statuses");
                  setOriginFilter("All origins");
                  setDateRange("All time");
                  setOwnerFilter("All users");
                  setPage(0);
                }}
                setPage={setPage}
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
          {visibleRows.length ? (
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
                  isEWaybillPage={path === "/operations/e-waybill"}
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
              title="No records found"
              text="Try a different search or status filter, or add a demo record."
              action={
                definition.kind !== "Warranty" ? (
                  <Button onClick={() => onCreate(definition.kind)}>
                    ＋ Add {displayRecordKindLower(definition.kind)}
                  </Button>
                ) : undefined
              }
            />
          )}
        </section>
      )}
      <p className="scope-note">
        Showing illustrative records only. Business rules, approvals and document issuance require
        connected services.
      </p>
    </>
  );
}

function LeadFilters({
  records,
  rows,
  statuses,
  search,
  setSearch,
  filter,
  setFilter,
  originFilter,
  setOriginFilter,
  dateRange,
  setDateRange,
  ownerFilter,
  setOwnerFilter,
  pageSize,
  setPageSize,
  onExport,
  onCreate,
  onReset,
  setPage,
}: {
  records: DemoRecord[];
  rows: DemoRecord[];
  statuses: string[];
  search: string;
  setSearch: (value: string) => void;
  filter: string;
  setFilter: (value: string) => void;
  originFilter: string;
  setOriginFilter: (value: string) => void;
  dateRange: string;
  setDateRange: (value: string) => void;
  ownerFilter: string;
  setOwnerFilter: (value: string) => void;
  pageSize: string;
  setPageSize: (value: string) => void;
  onExport: (rows: DemoRecord[]) => void;
  onCreate: (kind?: string) => void;
  onReset: () => void;
  setPage: (value: number) => void;
}) {
  const leadRecords = records.filter((record) => record.kind === "Lead");
  const origins = Array.from(
    new Set(
      leadRecords
        .map((record) => record.leadDetails?.origin)
        .filter((value): value is string => Boolean(value)),
    ),
  );
  const owners = Array.from(new Set(leadRecords.map((record) => record.owner)));
  return (
    <div className="lead-filter-controls">
      <label className="filter-search" data-tour="leads-search">
        <span aria-hidden="true">⌕</span>
        <input
          placeholder="Search name, email, phone..."
          aria-label="Search leads"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(0);
          }}
        />
      </label>
      <label className="lead-filter-select" data-tour="leads-status">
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
      <label className="lead-filter-select" data-tour="leads-origin">
        <span className="sr-only">Filter by origin</span>
        <select
          value={originFilter}
          onChange={(event) => {
            setOriginFilter(event.target.value);
            setPage(0);
          }}
        >
          <option>All origins</option>
          {origins.map((origin) => (
            <option key={origin}>{origin}</option>
          ))}
        </select>
      </label>
      <label className="lead-filter-select" data-tour="leads-date">
        <span className="sr-only">Filter by created date</span>
        <select
          value={dateRange}
          onChange={(event) => {
            setDateRange(event.target.value);
            setPage(0);
          }}
        >
          <option>All time</option>
          <option>Today</option>
          <option>Last 7 days</option>
          <option>Last 30 days</option>
        </select>
      </label>
      <label className="lead-filter-select" data-tour="leads-owner">
        <span className="sr-only">Filter by assigned user</span>
        <select
          value={ownerFilter}
          onChange={(event) => {
            setOwnerFilter(event.target.value);
            setPage(0);
          }}
        >
          <option>All users</option>
          {owners.map((owner) => (
            <option key={owner}>{owner}</option>
          ))}
        </select>
      </label>
      <label className="lead-filter-select lead-page-size" data-tour="leads-page-size">
        <span className="sr-only">Rows per page</span>
        <select
          value={pageSize}
          onChange={(event) => {
            setPageSize(event.target.value);
            setPage(0);
          }}
        >
          {["10", "20", "30", "50", "All"].map((size) => (
            <option key={size} value={size}>
              {size === "All" ? "Show all" : `${size} per page`}
            </option>
          ))}
        </select>
      </label>
      <button className="export-button" data-tour="leads-clear" onClick={onReset}>
        Clear
      </button>
      <button
        className="export-button"
        data-tour="leads-export"
        onClick={() => {
          if (
            window.confirm(`Export ${rows.length} ${rows.length === 1 ? "lead" : "leads"} to CSV?`)
          )
            onExport(rows);
        }}
      >
        ↓ Export
      </button>
      <Button className="primary-button lead-add-button" data-tour="leads-add" onClick={() => onCreate("Lead")}>
        ＋ Add lead
      </Button>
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
              <tr key={record.id}>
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
  isEWaybillPage = false,
}: {
  records: DemoRecord[];
  onOpen: (record: DemoRecord) => void;
  onRemind?: (record: DemoRecord) => void;
  compact?: boolean;
  isEWaybillPage?: boolean;
}) {
  const { format: formatMoney } = useMoneyFormatters();
  const field = (record: DemoRecord, label: string) =>
    record.invoiceDetails?.flatMap((section) => section.fields).find((item) => item.label === label)
      ?.value || "-";

  if (isEWaybillPage)
    return (
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">E-Waybill number</th>
              <th scope="col">Tax invoice</th>
              <th scope="col">Customer</th>
              <th scope="col">Copies</th>
              <th scope="col">Notes</th>
              <th scope="col">Saved by</th>
              <th scope="col">Saved</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.id} onClick={() => onOpen(record)}>
                <td>
                  <button
                    className="record-name"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen(record);
                    }}
                  >
                    <span className="record-symbol">E</span>
                    <span>
                      <strong>{record.id}</strong>
                      <small>{record.detail}</small>
                    </span>
                  </button>
                </td>
                <td>{field(record, "Linked tax invoice")}</td>
                <td>{record.name}</td>
                <td>{field(record, "Attached copies")}</td>
                <td>{field(record, "Notes")}</td>
                <td>{record.owner}</td>
                <td className="date-cell">
                  {record.createdAt
                    ? new Date(record.createdAt).toLocaleDateString()
                    : record.updated}
                </td>
                <td>
                  <button
                    className="row-menu"
                    aria-label={`View E-Waybill ${record.id}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen(record);
                    }}
                  >
                    ...
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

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
            <tr key={record.id} onClick={() => onOpen(record)}>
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
  if (["Active", "Received", "Generated", "Issued", "In warranty", "Converted"].includes(status))
    return "positive";
  if (
    [
      "Pending",
      "Pending review",
      "Ready for review",
      "In transit",
      "Negotiation",
      "Quotation",
    ].includes(status)
  )
    return "attention";
  if (["Draft", "Archived", "Deleted", "Rejected"].includes(status)) return "muted";
  return "neutral";
}

function PipelineBoard({
  rows,
  onOpen,
}: {
  rows: DemoRecord[];
  onOpen: (record: DemoRecord) => void;
}) {
  const { format: formatMoney } = useMoneyFormatters();
  return (
    <div className="pipeline-board">
      {primaryStages.slice(0, 6).map((stage) => {
        const stageRows = rows.filter((row) => row.status === stage);
        return (
          <section className="pipeline-column" key={stage}>
            <header>
              <span>{stage}</span>
              <small>{stageRows.length}</small>
            </header>
            {stageRows.length ? (
              stageRows.map((row) => (
                <button className="pipeline-card" key={row.id} onClick={() => onOpen(row)}>
                  <small>{row.id}</small>
                  <strong>{row.name}</strong>
                  <span>{row.owner}</span>
                  <b>{formatMoney(row.amount)}</b>
                </button>
              ))
            ) : (
              <div className="pipeline-empty">No opportunities</div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function LinkedRecordChain({
  records,
  onOpen,
  onArchive,
}: {
  records: DemoRecord[];
  onOpen: (record: DemoRecord) => void;
  onArchive: (lead: DemoRecord) => void;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [showArchive, setShowArchive] = useState(false);
  const leads = records.filter(
    (record) =>
      record.kind === "Lead" &&
      (showArchive ? !!record.journeyArchivedAt : !record.journeyArchivedAt),
  );
  const lead = leads.find((record) => record.id === selectedId);
  const documents = lead
    ? records
        .filter(
          (record) =>
            record.leadId === lead.id &&
            ["Introduction", "Quotation", "Proforma invoice", "Tax invoice"].includes(record.kind),
        )
        .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""))
    : [];
  const complete = documents.some(
    (item) => item.kind === "Tax invoice" && ["Generated", "Issued"].includes(item.status),
  );
  const stamp = (value?: string) =>
    value ? new Date(value).toLocaleString() : "Date not available";
  return (
    <section className="panel chain-panel">
      <div className="panel-heading">
        <div>
          <h2>Lead journey</h2>
          <p className="dashboard-chart-subtitle">Records linked to one lead by ID</p>
        </div>
        <button
          type="button"
          className="text-action"
          data-tour="journey-archive"
          onClick={() => {
            setShowArchive(!showArchive);
            setSelectedId("");
          }}
        >
          {showArchive ? "Active journeys" : "Archive"}
        </button>
      </div>
      <label className="field" data-tour="journey-select">
        <span>{showArchive ? "Archived lead" : "Select lead"}</span>
        <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
          <option value="">Choose a lead</option>
          {leads.map((item) => (
            <option key={item.id} value={item.id}>
              {item.id} - {item.name}
            </option>
          ))}
        </select>
      </label>
      {lead ? (
        <>
          <div className="journey-summary">
            <div>
              <span>Lead</span>
              <strong>{lead.name}</strong>
              <small>{lead.id}</small>
            </div>
            <div>
              <span>Owner</span>
              <strong>{lead.owner}</strong>
            </div>
            <div>
              <span>Lead status</span>
              <strong>{lead.status}</strong>
            </div>
            <div>
              <span>Linked documents</span>
              <strong>{documents.length}</strong>
            </div>
          </div>
          <h3 className="journey-timeline-title">Journey timeline</h3>
          <p className="dashboard-chart-subtitle">Select an entry to see its details.</p>
          <div className="journey-steps">
            {[lead, ...documents].map((item, index) => (
              <div className="journey-item" key={item.id}>
                {index > 0 && (
                  <span className="journey-connector" aria-hidden="true">
                    <span className="journey-dot" />
                  </span>
                )}
                <button type="button" onClick={() => onOpen(item)}>
                  <strong>
                    {item.kind}
                    {item.status === "Draft" ? " (draft)" : ""}
                  </strong>
                  <span>
                    {item.id} ? {item.status}
                  </span>
                  <small>
                    {stamp(
                      item.kind === "Lead"
                        ? (item.leadDetails?.createdAt ?? item.createdAt)
                        : item.createdAt,
                    )}
                  </small>
                  {item.issuedAt && <small>Issued (demo): {stamp(item.issuedAt)}</small>}
                </button>
              </div>
            ))}
          </div>
          <div className="journey-footer">
            <span>
              {showArchive
                ? `Archived ${stamp(lead.journeyArchivedAt)}`
                : complete
                  ? "Demo tax invoice issued"
                  : "In progress"}
            </span>
            {!showArchive && complete && (
              <Button
                onClick={() => {
                  onArchive(lead);
                  setSelectedId("");
                }}
              >
                Archive journey
              </Button>
            )}
          </div>
        </>
      ) : (
        <p className="settings-note">
          {leads.length
            ? "Select a lead to view its journey."
            : showArchive
              ? "No archived journeys."
              : "No leads available."}
        </p>
      )}
      <p className="settings-note">
        Demo records only. Tax invoice drafts do not complete a journey; records reset on refresh.
      </p>
    </section>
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
  availableModules,
  stamps,
  setStamps,
  openCreateUser,
}: {
  section: string;
  members: WorkspaceMember[];
  availableModules: Array<{ id: string; label: string }>;
  stamps: SignatureStamp[];
  setStamps: Dispatch<SetStateAction<SignatureStamp[]>>;
  openCreateUser: () => void;
}) {
  const [stampLabel, setStampLabel] = useState("");
  const [makeDefault, setMakeDefault] = useState(false);
  const [stampError, setStampError] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const stampFileRef = useRef<HTMLInputElement>(null);
  const sections = [
    {
      key: "users",
      title: "Users",
      description: "Manage workspace users and their module access.",
    },
    { key: "logs", title: "Logs", description: "Review recent activity in this demo workspace." },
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
        {active.key === "users" ? (
          <>
            <div className="settings-inline-action">
              <div>
                <strong>People in this workspace</strong>
                <p>
                  {members.length} demo users · new users sign in with their email and password
                  1234.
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
                      {person.featurePaths
                        ? person.featurePaths
                            .map((featurePath) =>
                              featurePath === "/dashboard"
                                ? "Dashboard"
                                : (groups
                                    .flatMap((group) => group.items)
                                    .find((feature) => feature.path === featurePath)?.label ??
                                  featurePath),
                            )
                            .join(", ") || "Dashboard only"
                        : person.modules
                            .map(
                              (id) =>
                                availableModules.find((module) => module.id === id)?.label ?? id,
                            )
                            .join(", ") || "No modules"}
                    </small>
                  </span>
                  <span className="person-role">{person.role}</span>
                </div>
              ))}
            </div>
          </>
        ) : active.key === "logs" ? (
          <>
            <div className="activity-log-scroll">
              <table className="activity-log-table">
                <caption>Recent workspace activity preview</caption>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">User</th>
                    <th scope="col">Module</th>
                    <th scope="col">Activity</th>
                    <th scope="col">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    {
                      time: "Today, 10:42",
                      user: "Aarav Shah",
                      module: "Leads",
                      activity: "Lead stage updated",
                      details: "Changed the status on a lead record.",
                    },
                    {
                      time: "Yesterday, 16:18",
                      user: "Mira Patel",
                      module: "Customers",
                      activity: "Contact note added",
                      details: "Added a note to a customer contact record.",
                    },
                    {
                      time: "Yesterday, 14:02",
                      user: "Aarav Shah",
                      module: "Sales documents",
                      activity: "Quotation preview opened",
                      details: "Viewed a draft quotation preview.",
                    },
                  ].map((item) => (
                    <tr key={`${item.time}-${item.activity}`}>
                      <td>{item.time}</td>
                      <td>{item.user}</td>
                      <td>{item.module}</td>
                      <td>{item.activity}</td>
                      <td>{item.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="settings-note">
              These rows are sample data; live activity logging is not connected in this preview.
            </p>
          </>
        ) : (
          <SignatureManagement
            stamps={stamps}
            setStamps={setStamps}
            label={stampLabel}
            setLabel={setStampLabel}
            makeDefault={makeDefault}
            setMakeDefault={setMakeDefault}
            error={stampError}
            setError={setStampError}
            isUploading={isUploading}
            setIsUploading={setIsUploading}
            fileRef={stampFileRef}
          />
        )}
      </section>
    </>
  );
}

const invoiceSections = [
  {
    title: "Invoice header",
    fields: ["Invoice number", "Invoice date", "Mode / terms of payment", "Terms of delivery"],
  },
  {
    title: "Reference details",
    fields: [
      "Reference number",
      "Reference date",
      "Proforma invoice reference number",
      "Proforma invoice reference date",
      "Device serial number",
    ],
  },
  {
    title: "Buyer’s order & delivery",
    fields: [
      "Buyer’s order number",
      "Buyer’s order date",
      "Tracking",
      "Tracking number",
      "Dispatched through",
      "Destination",
      "Warranty till",
    ],
  },
  { title: "Document type & currency", fields: ["Document type", "Currency", "Customer country"] },
  {
    title: "Customer details",
    fields: [
      "Customer / organization name",
      "Customer email",
      "Billing address",
      "Shipping address",
      "Billing pincode",
      "Shipping pincode",
      "Customer GSTIN",
      "Contact person",
      "Contact mobile",
      "Place of supply",
      "Subject",
    ],
  },
  {
    title: "Items",
    fields: [
      "Item name",
      "Description",
      "HSN code",
      "Quantity",
      "Unit",
      "Rate",
      "GST %",
      "Discount",
      "Amount",
    ],
  },
  { title: "Notes", fields: ["Notes"] },
  {
    title: "Amount summary",
    fields: [
      "Subtotal",
      "CGST",
      "SGST",
      "IGST",
      "Discount",
      "Adjustment",
      "Grand total",
      "Amount in words",
    ],
  },
  {
    title: "Company information",
    fields: ["Company name", "Company address", "Phone", "Email", "Website", "Company GSTIN"],
  },
  {
    title: "Bank details",
    fields: ["Bank account name", "Banker", "Bank account number", "IFSC", "PAN"],
  },
  { title: "Terms & conditions", fields: ["Term"] },
  { title: "Authorized signatory", fields: ["Signatory name", "Signatory title"] },
];

function TaxInvoiceForm({
  stamps,
  leads,
  sources,
  onCancel,
  onSave,
}: {
  stamps: SignatureStamp[];
  leads: DemoRecord[];
  sources: DemoRecord[];
  onCancel: () => void;
  onSave: (record: DemoRecord) => void;
}) {
  const { code: currencyCode } = useMoneyFormatters();
  const formRef = useRef<HTMLFormElement>(null);
  const [sourceSearch, setSourceSearch] = useState<Record<string, string>>({});
  const [sourceSelection, setSourceSelection] = useState<Record<string, string>>({});
  const [linkedLead, setLinkedLead] = useState("");
  const [loadedSource, setLoadedSource] = useState<DemoRecord | null>(null);
  const [sourceMessage, setSourceMessage] = useState("");
  const [trackingAttachment, setTrackingAttachment] = useState<File | null>(null);
  const [sameBilling, setSameBilling] = useState(false);
  const setField = (name: string, value: string) => {
    const field = formRef.current?.elements.namedItem(name);
    if (
      field instanceof HTMLInputElement ||
      field instanceof HTMLTextAreaElement ||
      field instanceof HTMLSelectElement
    )
      field.value = value;
  };
  const loadSource = (kind: string) => {
    const pool = kind === "Lead" ? leads : sources.filter((item) => item.kind === kind);
    const record = pool.find((item) => item.id === sourceSelection[kind]);
    if (!record) {
      setSourceMessage(`Select a ${kind.toLowerCase()} first.`);
      return;
    }
    setSameBilling(false);
    if (kind === "Lead") {
      setField("Customer details:0:Customer / organization name", record.name);
      setField("Customer details:0:Customer email", record.leadDetails?.email ?? "");
      setField("Customer details:0:Contact mobile", record.leadDetails?.phone ?? "");
      setField("Customer details:0:Billing address", record.leadDetails?.address ?? "");
      setLinkedLead(record.id);
      setLoadedSource(null);
      setField("Reference details:0:Proforma invoice reference number", "");
      setField("Reference details:0:Proforma invoice reference date", "");
    } else {
      const fields: Array<{ name: string; value: string }> = [];
      let itemCount = 0;
      const extraTerms: number[] = [];
      for (const section of record.invoiceDetails ?? [])
        for (const field of section.fields) {
          const sectionName =
            section.section === "Document type and currency"
              ? "Document type & currency"
              : section.section === "Buyer's order and delivery details"
                ? (invoiceSections.find((part) => part.title.startsWith("Buyer"))?.title ??
                  section.section)
                : section.section === "Terms and conditions"
                  ? "Terms & conditions"
                  : section.section;
          const itemMatch = /^Item (\d+): (.+)$/.exec(field.label);
          const termMatch = /^Term (\d+)$/.exec(field.label);
          if (sectionName === "Items" && itemMatch) {
            const index = Number(itemMatch[1]) - 1;
            itemCount = Math.max(itemCount, index + 1);
            fields.push({ name: `Items:${index}:${itemMatch[2]}`, value: field.value });
          } else if (sectionName === "Terms & conditions" && termMatch) {
            const index = Number(termMatch[1]);
            if (index === 1) fields.push({ name: "Terms & conditions:0:Term", value: field.value });
            else {
              extraTerms.push(index);
              fields.push(
                { name: `Terms & conditions:extra:${index}:label`, value: `Term ${index}` },
                { name: `Terms & conditions:extra:${index}:value`, value: field.value },
              );
            }
          } else if (
            invoiceSections.some(
              (part) => part.title === sectionName && part.fields.includes(field.label),
            ) &&
            sectionName !== "Invoice header"
          )
            fields.push({ name: `${sectionName}:0:${field.label}`, value: field.value });
        }
      setItems(Array.from({ length: Math.max(1, itemCount) }, (_, index) => index));
      setExtraFields((current) => ({ ...current, "Terms & conditions": extraTerms }));
      setField("Customer details:0:Customer / organization name", record.name);
      setField(
        "Reference details:0:Proforma invoice reference number",
        kind === "Proforma invoice" ? record.id : "",
      );
      setField(
        "Reference details:0:Proforma invoice reference date",
        kind === "Proforma invoice" ? (record.quotation?.date ?? "") : "",
      );
      setLinkedLead(record.leadId ?? "");
      setLoadedSource(record);
      requestAnimationFrame(() => fields.forEach((field) => setField(field.name, field.value)));
    }
    setSourceMessage(
      `Loaded ${kind.toLowerCase()} ${record.id}. Review the invoice fields before saving.`,
    );
  };
  const [extraFields, setExtraFields] = useState<Record<string, number[]>>({});
  const [items, setItems] = useState([0]);
  const [signature, setSignature] = useState(stamps.find((stamp) => stamp.isDefault)?.id ?? "");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const details = invoiceSections.map((section) => {
      const fields = section.fields.flatMap((label) =>
        (section.title === "Items" ? items : [0]).map((index) => ({
          label: section.title === "Items" ? `Item ${index + 1}: ${label}` : label,
          value: String(data.get(`${section.title}:${index}:${label}`) ?? "").trim(),
        })),
      );
      for (const index of extraFields[section.title] ?? []) {
        const name = String(data.get(`${section.title}:extra:${index}:label`) ?? "").trim();
        const value = String(data.get(`${section.title}:extra:${index}:value`) ?? "").trim();
        if (name || value) fields.push({ label: name || "Additional field", value });
      }
      if (section.title === "Authorized signatory")
        fields.push({
          label: "Signature stamp",
          value: stamps.find((stamp) => stamp.id === signature)?.label ?? "None",
        });
      return { section: section.title, fields: fields.filter((field) => field.value) };
    });
    const get = (section: string, label: string) =>
      String(data.get(`${section}:0:${label}`) ?? "").trim();
    onSave({
      id: get("Invoice header", "Invoice number"),
      name: get("Customer details", "Customer / organization name"),
      detail: "Tax invoice draft",
      kind: "Tax invoice",
      status: "Draft",
      owner: "Workspace user",
      amount: 0,
      updated: "Today",
      invoiceDetails: details,
      ...(data.get("moreDevices") ? { moreDevices: true } : {}),
      createdAt: new Date().toISOString(),
      ...(linkedLead ? { leadId: linkedLead } : {}),
      ...(loadedSource?.kind === "Quotation" ? { quotationId: loadedSource.id } : {}),
      ...(loadedSource?.kind === "Proforma invoice" ? { proformaId: loadedSource.id } : {}),
      ...(trackingAttachment ? { trackingAttachment } : {}),
    });
  };
  return (
    <>
      <PageHeading
        eyebrow="SALES DOCUMENTS"
        title="Create tax invoice"
        description="Enter invoice details and add any extra fields your company needs."
      />
      <form ref={formRef} className="tax-invoice-form" onSubmit={submit}>
        <p className="settings-note">
          Demo draft only. Tax calculations and PDF generation are not connected.
        </p>
        {(["Lead", "Quotation", "Proforma invoice"] as const).map((kind) => {
          const pool = kind === "Lead" ? leads : sources.filter((item) => item.kind === kind);
          const query = (sourceSearch[kind] ?? "").toLowerCase();
          return (
            <section className="panel tax-invoice-section" key={kind}>
              <div className="tax-invoice-section-heading">
                <h2>Fetch from {kind.toLowerCase()}</h2>
              </div>
              <div className="proforma-fetch">
                <label className="field">
                  <span>Search {kind.toLowerCase()}</span>
                  <input
                    value={sourceSearch[kind] ?? ""}
                    onChange={(event) =>
                      setSourceSearch((current) => ({ ...current, [kind]: event.target.value }))
                    }
                    placeholder="Search by number, name, email or phone"
                  />
                </label>
                <label className="field">
                  <span>Select {kind.toLowerCase()}</span>
                  <select
                    value={sourceSelection[kind] ?? ""}
                    onChange={(event) =>
                      setSourceSelection((current) => ({ ...current, [kind]: event.target.value }))
                    }
                  >
                    <option value="">Choose a record</option>
                    {pool
                      .filter((item) =>
                        [item.id, item.name, item.leadDetails?.email, item.leadDetails?.phone]
                          .join(" ")
                          .toLowerCase()
                          .includes(query),
                      )
                      .map((item) => (
                        <option value={item.id} key={item.id}>
                          {item.id} - {item.name}
                        </option>
                      ))}
                  </select>
                </label>
                <Button type="button" onClick={() => loadSource(kind)}>
                  Load {kind.toLowerCase()} data
                </Button>
              </div>
            </section>
          );
        })}
        {sourceMessage && (
          <p role="status" className="settings-note">
            {sourceMessage}
          </p>
        )}
        {invoiceSections.map((section) => (
          <section className="panel tax-invoice-section" key={section.title}>
            <div className="tax-invoice-section-heading">
              <h2>{section.title}</h2>
              <button
                type="button"
                onClick={() =>
                  setExtraFields((current) => ({
                    ...current,
                    [section.title]: [...(current[section.title] ?? []), Date.now()],
                  }))
                }
              >
                + Add field
              </button>
            </div>
            {(section.title === "Items" ? items : [0]).map((index) => (
              <div className="tax-invoice-fields" key={index}>
                {section.title === "Items" && (
                  <strong className="tax-invoice-item-label">
                    Item {index + 1}
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setItems((current) => current.filter((item) => item !== index))
                        }
                      >
                        Remove
                      </button>
                    )}
                  </strong>
                )}
                {section.fields.map((label) => (
                  <label className="field" key={label}>
                    <span>
                      {label}
                      {["Invoice number", "Invoice date", "Customer / organization name"].includes(
                        label,
                      ) && " *"}
                    </span>
                    {label === "Currency" ? (
                      <select
                        name={`${section.title}:${index}:${label}`}
                        defaultValue={currencyCode}
                      >
                        {demoCurrencyOptions.map((option) => (
                          <option key={option.code} value={option.code}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    ) : label === "Document type" ? (
                      <select name={`${section.title}:${index}:${label}`} defaultValue="Domestic">
                        <option>Domestic</option>
                        <option>Export</option>
                      </select>
                    ) : (
                      <input
                        name={`${section.title}:${index}:${label}`}
                        type={
                          label.toLowerCase().includes("date") || label === "Warranty till"
                            ? "date"
                            : "text"
                        }
                        required={[
                          "Invoice number",
                          "Invoice date",
                          "Customer / organization name",
                        ].includes(label)}
                        onChange={(event) => {
                          if (
                            sameBilling &&
                            section.title === "Customer details" &&
                            label.startsWith("Billing ")
                          )
                            setField(
                              `Customer details:0:${label.replace("Billing", "Shipping")}`,
                              event.target.value,
                            );
                        }}
                      />
                    )}
                    {label === "Warranty till" && (
                      <button
                        type="button"
                        onClick={() => {
                          const base = formRef.current?.elements.namedItem(
                            "Invoice header:0:Invoice date",
                          );
                          if (!(base instanceof HTMLInputElement) || !base.value) {
                            setSourceMessage(
                              "Enter the invoice date first to calculate the warranty date.",
                            );
                            return;
                          }
                          const [year, month, day] = base.value.split("-").map(Number);
                          const date = new Date(year!, month! - 1, day!);
                          date.setFullYear(date.getFullYear() + 1);
                          setField(
                            `${section.title}:${index}:${label}`,
                            `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
                          );
                        }}
                      >
                        +1 year from invoice date
                      </button>
                    )}
                  </label>
                ))}
              </div>
            ))}
            {section.title === "Reference details" && (
              <label className="quote-checkbox">
                <input type="checkbox" name="moreDevices" /> More than 5 devices
              </label>
            )}
            {section.title.startsWith("Buyer") && (
              <label className="field">
                <span>Tracking attachment (PDF or image, maximum 10 MB)</span>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (
                      file &&
                      (file.size > 10 * 1024 * 1024 ||
                        !["application/pdf", "image/png", "image/jpeg"].includes(file.type))
                    ) {
                      event.target.value = "";
                      setTrackingAttachment(null);
                      setSourceMessage("Choose a PDF, PNG or JPEG file no larger than 10 MB.");
                      return;
                    }
                    setTrackingAttachment(file ?? null);
                  }}
                />
              </label>
            )}
            {section.title === "Customer details" && (
              <label className="quote-checkbox">
                <input
                  type="checkbox"
                  checked={sameBilling}
                  onChange={(event) => {
                    setSameBilling(event.target.checked);
                    if (event.target.checked) {
                      for (const label of ["address", "pincode"]) {
                        const billing = formRef.current?.elements.namedItem(
                          `Customer details:0:Billing ${label}`,
                        );
                        if (billing instanceof HTMLInputElement)
                          setField(`Customer details:0:Shipping ${label}`, billing.value);
                      }
                    }
                  }}
                />{" "}
                Same as billing address
              </label>
            )}
            {section.title === "Items" && (
              <button
                className="tax-invoice-add"
                type="button"
                onClick={() => setItems((current) => [...current, Math.max(...current) + 1])}
              >
                + Add item
              </button>
            )}
            {(extraFields[section.title] ?? []).map((index) => (
              <div className="tax-invoice-extra" key={index}>
                <label className="field">
                  <span>Field name</span>
                  <input name={`${section.title}:extra:${index}:label`} required />
                </label>
                <label className="field">
                  <span>Value</span>
                  <input name={`${section.title}:extra:${index}:value`} />
                </label>
                <button
                  type="button"
                  aria-label={`Remove additional field in ${section.title}`}
                  onClick={() =>
                    setExtraFields((current) => ({
                      ...current,
                      [section.title]:
                        current[section.title]?.filter((item) => item !== index) ?? [],
                    }))
                  }
                >
                  Remove
                </button>
              </div>
            ))}
            {section.title === "Authorized signatory" && (
              <div className="tax-invoice-signature">
                <label className="field">
                  <span>Signature stamp</span>
                  <select value={signature} onChange={(event) => setSignature(event.target.value)}>
                    <option value="">No signature</option>
                    {stamps.map((stamp) => (
                      <option key={stamp.id} value={stamp.id}>
                        {stamp.label}
                        {stamp.isDefault ? " (default)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {signature && stamps.find((stamp) => stamp.id === signature) && (
                  <img
                    src={stamps.find((stamp) => stamp.id === signature)!.preview}
                    alt="Selected signature preview"
                  />
                )}
                <small>Manage stamps in Admin → Signatures.</small>
              </div>
            )}
          </section>
        ))}
        <div className="tax-invoice-actions">
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" className="primary-button">
            Save demo draft
          </Button>
        </div>
      </form>
    </>
  );
}

function SignatureManagement({
  stamps,
  setStamps,
  label,
  setLabel,
  makeDefault,
  setMakeDefault,
  error,
  setError,
  isUploading,
  setIsUploading,
  fileRef,
}: {
  stamps: SignatureStamp[];
  setStamps: Dispatch<SetStateAction<SignatureStamp[]>>;
  label: string;
  setLabel: (value: string) => void;
  makeDefault: boolean;
  setMakeDefault: (value: boolean) => void;
  error: string;
  setError: (value: string) => void;
  isUploading: boolean;
  setIsUploading: (value: boolean) => void;
  fileRef: RefObject<HTMLInputElement | null>;
}) {
  const uploadStamp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    const isPng = file?.type === "image/png" || file?.name.toLowerCase().endsWith(".png");
    if (!label.trim() || !file || !isPng) {
      setError("Enter a label and choose a PNG file.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("The PNG must be 2 MB or smaller.");
      return;
    }

    setError("");
    setIsUploading(true);
    const reader = new FileReader();
    reader.onload = () => {
      const preview = reader.result;
      if (typeof preview !== "string") {
        setError("This PNG could not be previewed.");
        setIsUploading(false);
        return;
      }
      setStamps((current) => {
        const isDefault = makeDefault || current.length === 0;
        return [
          ...current.map((stamp) => ({ ...stamp, isDefault: isDefault ? false : stamp.isDefault })),
          {
            id: `${Date.now()}-${file.name}`,
            label: label.trim(),
            fileName: file.name,
            preview,
            isDefault,
          },
        ];
      });
      setLabel("");
      setMakeDefault(false);
      if (fileRef.current) fileRef.current.value = "";
      setIsUploading(false);
    };
    reader.onerror = () => {
      setError("This PNG could not be read. Please choose it again.");
      setIsUploading(false);
    };
    reader.readAsDataURL(file);
  };

  const selectDefault = (id: string) =>
    setStamps((current) => current.map((stamp) => ({ ...stamp, isDefault: stamp.id === id })));
  const removeStamp = (id: string) =>
    setStamps((current) => {
      const next = current.filter((stamp) => stamp.id !== id);
      if (current.some((stamp) => stamp.id === id && stamp.isDefault) && next.length) {
        next[0] = { ...next[0]!, isDefault: true };
      }
      return next;
    });

  return (
    <div className="signature-management">
      <header className="signature-heading">
        <span aria-hidden="true">✎</span>
        <h2>PNG signature stamps</h2>
        <span className="signature-count">{stamps.length}</span>
      </header>
      <p className="signature-help">
        Upload transparent PNG stamps for PDFs. For a clear result, use an image close to 327 × 310
        px.
      </p>
      <form className="signature-upload-form" onSubmit={uploadStamp}>
        <label className="signature-field">
          <span>Label</span>
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Enter signature name"
            maxLength={80}
            required
          />
        </label>
        <label className="signature-field">
          <span>PNG file</span>
          <input ref={fileRef} type="file" accept="image/png,.png" required />
          <small>PNG only · up to 2 MB</small>
        </label>
        <label className="signature-default-choice">
          <input
            type="checkbox"
            checked={makeDefault || stamps.length === 0}
            disabled={stamps.length === 0}
            onChange={(event) => setMakeDefault(event.target.checked)}
          />
          Default for new PDFs
        </label>
        <Button
          className="primary-button signature-upload-button"
          type="submit"
          disabled={isUploading}
        >
          <span className="signature-upload-icon" aria-hidden="true">
            ↑
          </span>
          {isUploading ? "Adding…" : "Upload signature"}
        </Button>
        {error && (
          <p className="signature-error" role="alert">
            {error}
          </p>
        )}
      </form>
      <div className="signature-table-scroll">
        <table className="signature-table">
          <thead>
            <tr>
              <th scope="col">Preview</th>
              <th scope="col">Label</th>
              <th scope="col">File</th>
              <th scope="col">Default</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {stamps.length ? (
              stamps.map((stamp) => (
                <tr key={stamp.id}>
                  <td>
                    <div className="signature-image-preview">
                      <img src={stamp.preview} alt={`${stamp.label} signature preview`} />
                    </div>
                  </td>
                  <td>{stamp.label}</td>
                  <td>
                    <code>{stamp.fileName}</code>
                  </td>
                  <td>
                    {stamp.isDefault ? (
                      <span className="signature-default-badge">Default</span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <div className="signature-actions">
                      <Button
                        className="signature-action"
                        type="button"
                        aria-label={`Set ${stamp.label} as default`}
                        title="Set as default"
                        disabled={stamp.isDefault}
                        onClick={() => selectDefault(stamp.id)}
                      >
                        ★
                      </Button>
                      <Button
                        className="signature-action signature-delete-action"
                        type="button"
                        aria-label={`Delete ${stamp.label}`}
                        title="Delete signature"
                        onClick={() => removeStamp(stamp.id)}
                      >
                        ×
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="signature-empty" colSpan={5}>
                  No signature stamps uploaded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="signature-demo-note">
        Preview only · stamps reset when you leave Admin or refresh; server storage is not
        connected.
      </p>
    </div>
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
  tenantKey,
  appearance,
  appearanceAssetUrls,
  onApplyAppearance,
  onResetAppearance,
  currency,
  setCurrency,
  orderTrackingWorkflow,
  orderTrackingTemplate,
  moduleAccessManagedByPlatform,
  canConfigureOrderTrackingWorkflow,
  onSaveOrderTrackingWorkflow,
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
  onSaveOrganization: () => boolean;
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
  orderTrackingWorkflow: DemoOrderTrackingStageDefinition[];
  orderTrackingTemplate: OrderTrackingWorkflowTemplate;
  moduleAccessManagedByPlatform: boolean;
  canConfigureOrderTrackingWorkflow: boolean;
  onSaveOrderTrackingWorkflow: (
    workflow: DemoOrderTrackingStageDefinition[],
    template: OrderTrackingWorkflowTemplate,
  ) => void;
  saved: Record<string, string>;
  setSaved: (saved: Record<string, string>) => void;
  notify: (message: string) => void;
}) {
  const [workflowDraft, setWorkflowDraft] = useState(orderTrackingWorkflow);
  const [workflowTemplateDraft, setWorkflowTemplateDraft] = useState(orderTrackingTemplate);
  useEffect(() => {
    setWorkflowDraft(orderTrackingWorkflow);
    setWorkflowTemplateDraft(orderTrackingTemplate);
  }, [orderTrackingTemplate, orderTrackingWorkflow]);
  const save = () => {
    if (setting.key === "organization" && !onSaveOrganization()) {
      notify("Enter a company name.");
      return;
    }
    if (setting.key === "workflows") {
      const names = workflowDraft.map((stage) => stage.name.trim().toLowerCase());
      if (
        !workflowDraft.some((stage) => stage.enabled && stage.required) ||
        workflowDraft.some((stage) => !stage.name.trim()) ||
        new Set(names).size !== names.length ||
        workflowDraft.some(
          (stage) =>
            stage.defaultExpectedHours !== null &&
            (!Number.isFinite(stage.defaultExpectedHours) || stage.defaultExpectedHours <= 0),
        )
      ) {
        notify(
          "Use unique stage names, at least one enabled required stage, and positive hours or no SLA.",
        );
        return;
      }
      if (!canConfigureOrderTrackingWorkflow) {
        notify("Order Tracking workflow settings are not available for this workspace.");
        return;
      }
      onSaveOrderTrackingWorkflow(workflowDraft, workflowTemplateDraft);
    }
    setSaved({
      ...saved,
      [setting.key]: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
    notify(setting.key === "organization" ? "Organization settings saved in this browser" : "Saved in this preview until you refresh");
  };
  const enabled = (id: string) => modules.includes(id);
  const toggleModule = (id: string) =>
    !moduleAccessManagedByPlatform &&
    tenant.modules.includes(id) &&
    setModules(enabled(id) ? modules.filter((item) => item !== id) : [...modules, id]);
  const updateWorkflowStage = (id: string, updates: Partial<DemoOrderTrackingStageDefinition>) =>
    setWorkflowDraft((current) =>
      current.map((stage) => (stage.id === id ? { ...stage, ...updates } : stage)),
    );
  const moveWorkflowStage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= workflowDraft.length) return;
    const reordered = [...workflowDraft];
    [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
    setWorkflowDraft(reordered.map((stage, order) => ({ ...stage, sequence: order + 1 })));
  };
  const addWorkflowStage = () => {
    if (workflowDraft.length >= 20) return;
    setWorkflowTemplateDraft("custom");
    setWorkflowDraft((current) => [
      ...current,
      {
        id: "optional-" + window.crypto.randomUUID(),
        name: "New stage",
        sequence: current.length + 1,
        defaultExpectedHours: null,
        enabled: true,
        required: false,
      },
    ]);
  };
  const chooseWorkflowTemplate = (template: OrderTrackingWorkflowTemplate) => {
    if (
      JSON.stringify(workflowDraft) !== JSON.stringify(orderTrackingWorkflow) &&
      !window.confirm("Replace the unsaved workflow changes with this template?")
    )
      return;
    const names = orderTrackingWorkflowTemplates[template].stages.length
      ? orderTrackingWorkflowTemplates[template].stages
      : ["New stage"];
    setWorkflowTemplateDraft(template);
    setWorkflowDraft(
      names.map((name, index) => ({
        id:
          workflowDraft[index]?.id ??
          `${template}-${index + 1}-${name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")}`,
        name,
        sequence: index + 1,
        defaultExpectedHours: null,
        enabled: true,
        required: true,
      })),
    );
  };
  const removeWorkflowStage = (id: string) => {
    if (
      workflowDraft.length <= 1 ||
      !window.confirm(
        "Remove this stage from the new workflow version? Existing orders keep their saved stages.",
      )
    )
      return;
    setWorkflowDraft((current) =>
      current
        .filter((stage) => stage.id !== id)
        .map((stage, index) => ({ ...stage, sequence: index + 1 })),
    );
    setWorkflowTemplateDraft("custom");
  };
  return (
    <>
      <PageHeading
        eyebrow="COMPANY SETTINGS"
        title={setting.title}
        description={setting.description}
      >
        {setting.key === "appearance" ? (
          <span className="saved-label">Applied in this browser</span>
        ) : setting.key !== "users" && setting.key !== "modules" ? (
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
                Saved organization details update this workspace and other open tabs. The subdomain
                is a preview; domain provisioning is not connected.
              </div>
              <div className="settings-note full-span">
                Currency changes update amount formatting across the workspace and sync to its other
                open tabs. Existing demo amounts are relabeled; they are not converted.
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
                .filter((group) => !["admin", "global-search", "settings"].includes(group.id))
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
              <div className="workflow-preview">
                <h3>Lead stages</h3>
                <div className="stage-tags">
                  {primaryStages.map((stage) => (
                    <span key={stage}>{stage}</span>
                  ))}
                </div>
                <Button onClick={() => notify("Workflow editor preview only")}>＋ Add stage</Button>
              </div>
              <div className="workflow-preview order-workflow-editor">
                <div className="order-workflow-heading">
                  <div>
                    <h3>Order Tracking Configuration</h3>
                    <p>
                      Customize your company's fulfillment stages. Changes apply to new orders;
                      existing orders keep their saved stages.
                    </p>
                  </div>
                </div>
                <label className="field order-workflow-template">
                  <span>Workflow template</span>
                  <select
                    value={workflowTemplateDraft}
                    disabled={!canConfigureOrderTrackingWorkflow}
                    onChange={(event) =>
                      chooseWorkflowTemplate(event.target.value as OrderTrackingWorkflowTemplate)
                    }
                  >
                    {Object.entries(orderTrackingWorkflowTemplates).map(([key, template]) => (
                      <option value={key} key={key}>
                        {template.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="order-workflow-stage-list">
                  <div className="order-workflow-heading">
                    <h4>Workflow stages</h4>
                    <Button
                      className="order-workflow-action-button is-primary"
                      onClick={addWorkflowStage}
                      disabled={!canConfigureOrderTrackingWorkflow || workflowDraft.length >= 20}
                    >
                      + Add stage
                    </Button>
                  </div>
                  {workflowDraft.map((stage, index) => (
                    <div className="order-workflow-stage-row" key={stage.id}>
                      <span className="order-workflow-sequence">{index + 1}</span>
                      <label className="field">
                        <span>Stage name</span>
                        <input
                          value={stage.name}
                          maxLength={80}
                          disabled={!canConfigureOrderTrackingWorkflow}
                          onChange={(event) =>
                            updateWorkflowStage(stage.id, { name: event.target.value })
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Default expected hours</span>
                        <input
                          type="number"
                          min="0.1"
                          max="8760"
                          step="0.5"
                          placeholder="No SLA"
                          value={stage.defaultExpectedHours ?? ""}
                          disabled={!canConfigureOrderTrackingWorkflow}
                          onChange={(event) =>
                            updateWorkflowStage(stage.id, {
                              defaultExpectedHours: event.target.value.trim()
                                ? Number(event.target.value)
                                : null,
                            })
                          }
                        />
                      </label>
                      <label className="order-workflow-enabled">
                        <input
                          type="checkbox"
                          checked={stage.required}
                          disabled={!canConfigureOrderTrackingWorkflow}
                          onChange={(event) =>
                            updateWorkflowStage(stage.id, {
                              required: event.target.checked,
                              enabled: stage.enabled || event.target.checked,
                            })
                          }
                        />
                        <span>Required</span>
                      </label>
                      <label className="order-workflow-enabled">
                        <input
                          type="checkbox"
                          checked={stage.enabled}
                          disabled={!canConfigureOrderTrackingWorkflow || stage.required}
                          onChange={(event) =>
                            updateWorkflowStage(stage.id, { enabled: event.target.checked })
                          }
                        />
                        <span>Active</span>
                      </label>
                      <div className="order-workflow-order-actions">
                        <Button
                          className="order-workflow-action-button is-icon"
                          aria-label={`Move ${stage.name} up`}
                          disabled={!canConfigureOrderTrackingWorkflow || index === 0}
                          onClick={() => moveWorkflowStage(index, -1)}
                        >
                          ↑
                        </Button>
                        <Button
                          className="order-workflow-action-button is-icon"
                          aria-label={`Move ${stage.name} down`}
                          disabled={
                            !canConfigureOrderTrackingWorkflow || index === workflowDraft.length - 1
                          }
                          onClick={() => moveWorkflowStage(index, 1)}
                        >
                          ↓
                        </Button>
                        <Button
                          className="order-workflow-action-button is-danger"
                          aria-label={`Delete ${stage.name}`}
                          disabled={!canConfigureOrderTrackingWorkflow || workflowDraft.length <= 1}
                          onClick={() => removeWorkflowStage(stage.id)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="order-workflow-footer">
                  <Button
                    className="order-workflow-action-button"
                    onClick={() => {
                      setWorkflowDraft(orderTrackingWorkflow);
                      setWorkflowTemplateDraft(orderTrackingTemplate);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    className="order-workflow-action-button"
                    onClick={() => chooseWorkflowTemplate("general-business")}
                    disabled={!canConfigureOrderTrackingWorkflow}
                  >
                    Restore Template Defaults
                  </Button>
                </div>
                <p className="settings-note">
                  Workflow editing is demo-only. Changes are stored in this browser and affect new
                  orders; plan entitlement checks and API authorization are not connected.
                  {!canConfigureOrderTrackingWorkflow &&
                    " This workspace does not have the Operations module enabled."}
                </p>
              </div>
            </>
          )}
          {setting.key === "templates" && (
            <div className="template-list">
              {["Quotation template", "Sales outreach", "Payment receipt", "Follow-up email"].map(
                (template) => (
                  <div key={template}>
                    <span className="template-icon">▤</span>
                    <span>
                      <strong>{template}</strong>
                      <small>Sample template · preview only</small>
                    </span>
                    <Button onClick={() => notify(`${template} preview opened`)}>Preview</Button>
                  </div>
                ),
              )}
            </div>
          )}
          {setting.key === "billing" && (
            <>
              <div className="billing-card">
                <span className="plan-mark">{tenant.plan.slice(0, 1)}</span>
                <div>
                  <small>DEMO SUBSCRIPTION</small>
                  <strong>{tenant.plan} plan</strong>
                  <span>Plan and seat details are illustrative</span>
                </div>
                <Button onClick={() => notify("Billing portal is not connected")}>
                  Manage plan
                </Button>
              </div>
              <div className="audit-list">
                <h3>Recent activity</h3>
                {[
                  "Aarav updated a lead stage",
                  "Mira added a contact note",
                  "A quotation preview was opened",
                ].map((item, index) => (
                  <div key={item}>
                    <span>{index + 1}</span>
                    <p>
                      {item}
                      <small>{index === 0 ? "Today, 10:42" : "Yesterday"}</small>
                    </p>
                  </div>
                ))}
              </div>
              <p className="settings-note">
                No billing changes are processed here. Activity is fictional and not an audit log.
              </p>
            </>
          )}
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
  record,
  onClose,
  onSubmit,
}: {
  kind: string;
  leads: DemoRecord[];
  record?: DemoRecord | undefined;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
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
        <p className="eyebrow">DEMO RECORD</p>
        <h2 id="create-title">{record ? "Edit lead" : `Add ${displayRecordKindLower(kind)}`}</h2>
        <p className="modal-description">
          {record
            ? "Update this lead in the demo workspace. Refreshing resets the preview."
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
                  <option>Manual entry</option>
                  <option>Website</option>
                  <option>Referral</option>
                  <option>Event</option>
                  <option>Partner</option>
                </select>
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
            </>
          )}
          {["Introduction", "Quotation", "Proforma invoice"].includes(kind) && (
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
          {kind !== "Lead" &&
            ["Quotation", "Tax invoice", "Payment", "Credit note"].includes(kind) && (
              <label className="field">
                <span>Illustrative amount</span>
                <input name="amount" type="number" min="0" step="1" placeholder="0" />
              </label>
            )}
          <div className="modal-footer">
            <Button type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button className="primary-button" type="submit">
              {record ? "Save changes" : `Add demo ${displayRecordKindLower(kind)}`}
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
              Your company administrator manages your account and module access in this demo
              workspace.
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
  onCreateUser: (draft: NewWorkspaceUser) => string | null;
}) {
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>(["/dashboard"]);
  const [error, setError] = useState("");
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
          Choose the individual pages this user can open in the demo workspace.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const message = onCreateUser({
              name: String(data.get("name") ?? ""),
              email: String(data.get("email") ?? ""),
              modules: [],
              featurePaths: selectedFeatures,
            });
            if (message) setError(message);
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
            Demo sign-in: this email address and password 1234. No email is sent.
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
            <Button className="primary-button" type="submit">
              Create user
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
function RecordDialog({
  record,
  onClose,
  onStatusChange,
  onIssueInvoice,
  onFollowUpChange,
}: {
  record: DemoRecord;
  onClose: () => void;
  onStatusChange: (record: DemoRecord, status: string) => void;
  onIssueInvoice: (record: DemoRecord) => void;
  onFollowUpChange: (record: DemoRecord, followUp: DemoRecord["followUp"]) => void;
}) {
  const { format: formatMoney } = useMoneyFormatters();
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
          ) : record.kind === "E-Waybill" ? null : (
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
              <dt>Issued (demo)</dt>
              <dd>{new Date(record.issuedAt).toLocaleString()}</dd>
            </div>
          )}
          <div>
            <dt>Owner</dt>
            <dd>{record.owner}</dd>
          </div>
          <div>
            <dt>Illustrative value</dt>
            <dd>{formatMoney(record.amount)}</dd>
          </div>
          <div>
            <dt>Last updated</dt>
            <dd>{record.updated}</dd>
          </div>
          <div>
            <dt>Workspace</dt>
            <dd>Current demo tenant</dd>
          </div>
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
        {record.invoiceDetails?.map((section) => (
          <section className="invoice-detail-section" key={section.section}>
            <h3>{section.section}</h3>
            <dl className="detail-fields">
              {section.fields.map((field, index) => (
                <div key={`${field.label}-${index}`}>
                  <dt>{field.label}</dt>
                  <dd>{field.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {record.kind === "E-Waybill" && !!record.eWaybillFiles?.length && (
          <section className="invoice-detail-section">
            <h3>Uploaded copies</h3>
            <ul className="einvoice-file-list">
              {record.eWaybillFiles.map((file, index) => (
                <li key={`${file.name}-${file.size}-${index}`}>
                  <span>{file.name}</span>
                  <small>{(file.size / (1024 * 1024)).toFixed(2)} MB</small>
                  <button
                    type="button"
                    onClick={() => {
                      const url = URL.createObjectURL(file);
                      window.open(url, "_blank", "noopener,noreferrer");
                      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
                    }}
                  >
                    Open
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="timeline">
          <h3>Activity timeline</h3>
          {[
            "Record created in demo workspace",
            `Status: ${record.status}`,
            "Commercial history is illustrative",
          ].map((item, index) => (
            <div key={item}>
              <span className="timeline-dot" />
              <p>
                {item}
                <small>{index === 0 ? "24 Nov 2026 · 09:30" : "Today · 10:42"}</small>
              </p>
            </div>
          ))}
        </section>
        <div className="detail-disclaimer">
          This record is fictional. Changes reset when you refresh the page.
        </div>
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
}: {
  path: string;
  step: number;
  setStep: (step: number) => void;
  done: string[];
  setDone: (done: string[]) => void;
  draft: OnboardingDraft;
  setDraft: (draft: OnboardingDraft) => void;
  onNavigate: (path: string) => void;
  onAuthenticate: (username: string) => string | null;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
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
            <p className="eyebrow">DEMO ACCESS</p>
            <h1>Sign in to your workspace</h1>
            <p>Use the demo credentials to explore the tenant workspace.</p>
          </div>
          <p className="login-demo-credentials" id="demo-credentials">
            Admin: <code>admin</code> / <code>1234</code> · Employee: <code>employee</code> /{" "}
            <code>1234</code>. Created users sign in with their email and <code>1234</code>.
          </p>
          <form
            className="login-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const username = String(data.get("username") ?? "")
                .trim()
                .toLowerCase();
              if (data.get("password") === demoPassword) {
                const destination = onAuthenticate(username);
                if (destination) {
                  setLoginError("");
                  onNavigate(destination);
                  return;
                }
              }
              setLoginError(
                "The username or password is incorrect. Check the demo credentials above.",
              );
            }}
          >
            <label className="field">
              <span>Username</span>
              <input
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                name="username"
                placeholder="Enter username"
                aria-invalid={Boolean(loginError)}
                aria-describedby={loginError ? "demo-credentials login-error" : "demo-credentials"}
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
                  aria-describedby={
                    loginError ? "demo-credentials login-error" : "demo-credentials"
                  }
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
            <Button className="primary-button full-button" type="submit">
              Sign in to demo workspace
            </Button>
          </form>
          <p className="sign-in-demo-note">
            DEMO ONLY · Sign-in is simulated; no account service is connected.
          </p>
        </div>
      </section>
    </main>
  );
}
