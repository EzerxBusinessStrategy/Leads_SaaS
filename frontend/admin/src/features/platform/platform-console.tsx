"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  companies,
  companyTabs,
  navigation,
  plans,
  sections,
  type PlatformRow,
  type PlatformSection,
} from "./data";
import {
  createTenantTemporaryPassword,
  tenantMobileNumberError,
  tenantTemporaryPasswordError,
  tenantWorkspaceSlug,
  type TenantPreviewDraft,
} from "./tenant-preview";
import { isTenantCode, isTenantId, parsePlatformTenantList, tenantDirectoryRow } from "./tenant-directory";
import { parsePlatformProvisioningList, provisioningDirectoryRow } from "./provisioning-directory";
import { parsePlatformIdentityList, identityDirectoryRow } from "./identity-directory";
import { parsePlatformUsageList, usageDirectoryRow } from "./usage-directory";
import { healthDirectoryRow, parsePlatformHealthList } from "./health-directory";
import {
  backupDirectoryRow,
  formatBackupInstant,
  formatBackupInstantParts,
  parsePlatformBackupReport,
  type PlatformBackupPolicy,
  type PlatformBackupSummary,
} from "./backup-directory";
import { CompanyEntitlementsEditor } from "./company-entitlements";
import { CompanyUsagePanel } from "./company-usage";
import { CompanyBillingHistory } from "./company-billing";
import { CompanySupportHistory } from "./company-support";
import { CompanyAuditHistory } from "./company-audit";
import { AccountSecurity } from "./account-security";
import {
  liveTenantDefaultAssignment,
  parseTenantModuleAccess,
  saveTenantModuleAssignment,
  tenantWorkspaceModules,
  type TenantModuleAccessAssignment,
  type TenantWorkspaceModule,
} from "@crms/utils";
import { moduleCatalogRows } from "./module-catalog";
import { parsePlatformPlanList, planDirectoryRow, type PlatformPlan } from "./plan-directory";
import {
  invoiceDirectoryRow,
  parsePlatformInvoiceDetail,
  parsePlatformInvoiceList,
} from "./invoice-directory";
import {
  parsePlatformPaymentDetail,
  parsePlatformPaymentList,
  paymentDirectoryRow,
} from "./payment-directory";
import { TenantBillingLookup } from "./tenant-billing-lookup";
import { TenantUsageLookup } from "./tenant-usage-lookup";
import type { TenantBillingLookupOption } from "./tenant-lookup";
import { loadPlatformBranding, usePlatformBranding } from "./platform-branding";
import { PlatformSettingsWorkspace } from "./platform-settings-workspace";
import { InvoiceRowActions, InvoiceViewerDialog, useInvoiceActions } from "./invoice-actions";
import {
  parsePlatformSubscriptionList,
  subscriptionDirectoryRow,
} from "./subscription-directory";
import {
  parsePlatformTicketList,
  ticketDirectoryRow,
  type PlatformSupportTicket,
  type TicketTenantOption,
} from "./ticket-directory";
import { TicketCreateDialog, TicketKpis, TicketLiveDetail } from "./ticket-workspace";
import {
  announcementDirectoryRow,
  parsePlatformAnnouncementList,
  type AnnouncementTenantOption,
  type PlatformAnnouncement,
} from "./announcement-directory";
import { auditDirectoryRow, parsePlatformAuditDirectoryList } from "./audit-directory";
import {
  AnnouncementComposeDialog,
  AnnouncementKpis,
  AnnouncementLiveDetail,
} from "./announcement-workspace";
import {
  administratorDirectoryRow,
  parseAdministratorRoles,
  parseAdministratorViewer,
  parsePlatformAdministratorList,
  type AdministratorRoleCard,
  type AdministratorViewer,
  type PlatformAdministrator,
} from "./administrator-directory";
import {
  AdministratorInviteDialog,
  AdministratorKpis,
  AdministratorLiveDetail,
  AdministratorRoleCatalog,
} from "./administrator-workspace";
import {
  DeletePlanDialog,
  PlanEditorDialog,
  TenantPlanAssignments,
} from "./plan-catalog-panel";
import {
  filterRows,
  filterPresets,
  filterSchemas,
  type FilterCondition,
  groupsForPreset,
  flattenConditions,
  mapFilterGroups,
  parseFilterGroups,
  pruneEmptyGroups,
  quickOptions,
  safeGroups,
  type FilterGroup,
  type FilterSchema,
} from "./filtering";

type Props = { slug: string[] };
type IconName = string;
type UrlFilterGroup = {
  join: FilterGroup["join"];
  conditions: Pick<FilterCondition, "field" | "operator" | "value" | "valueTo">[];
  groups?: UrlFilterGroup[];
};

const planMatrixCapabilities = [
  "Leads & accounts",
  "Activities",
  "Basic reports",
  "Quotations",
  "Tax invoices",
  "Collections",
  "Custom workflows",
  "Approvals",
  "Analytics",
  "API access",
  "Dedicated deployment",
];
const planMatrixDefaults: Record<string, string[]> = Object.fromEntries(
  plans.map((plan) => [
    plan.id,
    planMatrixCapabilities.slice(
      0,
      { Starter: 3, Growth: 6, Business: 9, Enterprise: 11 }[plan.name] ?? 0,
    ),
  ]),
);
const planEntitlementStorageKey = "crms-admin-plan-entitlements-v1";

function useDialogFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const getFocusable = () => [
      ...root.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
      ),
    ];
    const focusable = getFocusable();
    (focusable[0] ?? root).focus();
    const trapTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const current = getFocusable();
      if (!current.length) {
        event.preventDefault();
        root.focus();
      } else if (event.shiftKey && document.activeElement === current[0]) {
        event.preventDefault();
        current.at(-1)?.focus();
      } else if (!event.shiftKey && document.activeElement === current.at(-1)) {
        event.preventDefault();
        current[0]?.focus();
      }
    };
    root.addEventListener("keydown", trapTab);
    return () => {
      root.removeEventListener("keydown", trapTab);
      previous?.focus();
    };
  }, []);
  return ref;
}

function Icon({
  name,
  size = 18,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    ...(className ? { className } : {}),
  };
  const paths: Record<string, React.ReactNode> = {
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    chart: (
      <>
        <path d="M3 3v18h18" />
        <path d="m7 14 4-4 4 3 6-7" />
      </>
    ),
    building: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M9 21v-5h6v5M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01" />
      </>
    ),
    workflow: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
        <path d="M10 6.5h4a2 2 0 0 1 2 2V14M14 17.5h-4a2 2 0 0 1-2-2V10" />
      </>
    ),
    globe: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
      </>
    ),
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    layers: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
      </>
    ),
    file: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6M8 13h8M8 17h8" />
      </>
    ),
    flag: (
      <>
        <path d="M4 22V4M4 4c7-4 9 4 16 0v11c-7 4-9-4-16 0" />
      </>
    ),
    refresh: (
      <>
        <path d="M21 12a9 9 0 1 1-2.6-6.3" />
        <path d="M21 3v6h-6" />
      </>
    ),
    receipt: (
      <>
        <path d="M4 3h16v18l-3-2-3 2-3-2-3 2-4-2V3Z" />
        <path d="M8 8h8M8 12h8M8 16h4" />
      </>
    ),
    card: (
      <>
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20M7 15h3" />
      </>
    ),
    meter: (
      <>
        <path d="M3 19a9 9 0 1 1 18 0" />
        <path d="m12 14 4-4M5 19h14" />
      </>
    ),
    pulse: (
      <>
        <path d="M3 12h4l3-8 4 16 3-8h4" />
      </>
    ),
    database: (
      <>
        <ellipse cx="12" cy="5" rx="8" ry="3" />
        <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
      </>
    ),
    queue: (
      <>
        <path d="M4 5h16M4 12h16M4 19h16" />
        <circle cx="7" cy="5" r="1" fill="currentColor" />
        <circle cx="7" cy="12" r="1" fill="currentColor" />
        <circle cx="7" cy="19" r="1" fill="currentColor" />
      </>
    ),
    warning: (
      <>
        <path d="m10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.4 0Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),
    shield: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    message: (
      <>
        <path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5Z" />
        <path d="M8 11h8M8 15h5" />
      </>
    ),
    key: (
      <>
        <circle cx="8" cy="15" r="5" />
        <path d="m11.5 11.5 9-9M17 6l2 2M14 9l2 2" />
      </>
    ),
    megaphone: (
      <>
        <path d="m3 11 18-5v12L3 13v-2Z" />
        <path d="M11 15.2 13 21H8l-2-7M21 9v6" />
      </>
    ),
    list: (
      <>
        <path d="M9 6h12M9 12h12M9 18h12" />
        <path d="M4 6h.01M4 12h.01M4 18h.01" />
      </>
    ),
    plug: (
      <>
        <path d="M12 22v-5M9 8V2M15 8V2M7 8h10v4a5 5 0 0 1-10 0V8Z" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.6.9L16 20.7h-2.8l-.3-1.8a8 8 0 0 1-1.8-.7l-1.5.9-2-2 1-1.5a8 8 0 0 1-.6-1.8l-1.8-.4v-2.8l1.8-.3c.1-.6.4-1.2.7-1.8l-.9-1.5 2-2 1.5 1a8 8 0 0 1 1.8-.6l.4-1.8h2.8l.3 1.8c.6.1 1.2.4 1.8.7l1.5-.9 2 2-1 1.5c.3.5.5 1.1.6 1.8l1.8.4v2.8l-1.8.3a8 8 0 0 1-.7 1.8Z" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
      </>
    ),
    help: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.8 9a2.3 2.3 0 1 1 3.7 1.8c-.9.7-1.5 1-1.5 2.2M12 17h.01" />
      </>
    ),
    chevron: <path d="m9 18 6-6-6-6" />,
    menu: (
      <>
        <path d="M4 6h16M4 12h16M4 18h16" />
      </>
    ),
    close: (
      <>
        <path d="m18 6-12 12M6 6l12 12" />
      </>
    ),
    moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />,
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
    arrow: (
      <>
        <path d="M7 17 17 7M7 7h10v10" />
      </>
    ),
    dots: (
      <>
        <circle cx="5" cy="12" r="1" fill="currentColor" />
        <circle cx="12" cy="12" r="1" fill="currentColor" />
        <circle cx="19" cy="12" r="1" fill="currentColor" />
      </>
    ),
    download: (
      <>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </>
    ),
    plus: (
      <>
        <path d="M12 5v14M5 12h14" />
      </>
    ),
  };
  return <svg {...common}>{paths[name] ?? paths.grid}</svg>;
}

const statusTone = (value: string) => {
  const normalized = value.toLowerCase();
  if (normalized === "connected" || normalized === "healthy") return "good";
  if (normalized === "down" || normalized === "severe") return "bad";
  if (normalized === "degraded" || normalized === "warning" || normalized === "not connected")
    return "warn";
  if (
    /active|paid|verified|succeeded|completed|published|resolved|within limit|enabled/.test(
      normalized,
    )
  )
    return "good";
  if (/trial|pending|waiting|running|grace|monitoring|draft|near|pilot|paused/.test(normalized))
    return "warn";
  if (/unavailable|future|planned|preview/.test(normalized)) return "neutral";
  if (/failed|suspend|overdue|exceeded|major|investigating|mismatch/.test(normalized)) return "bad";
  if (/blocked|not verified|changed since backup|limited/.test(normalized)) return "warn";
  if (normalized === "ready") return "good";
  return "neutral";
};

function Badge({ children }: { children: React.ReactNode }) {
  const label = String(children ?? "—");
  return (
    <span className={`badge badge-${statusTone(label)}`}>
      <i />
      {label}
    </span>
  );
}

function Stat({
  label,
  value,
  note,
  trend,
  href,
}: {
  label: string;
  value: string;
  note: string;
  trend?: string;
  href?: string | undefined;
}) {
  const content = (
    <>
      <div className="stat-label">{label}</div>
      <div className="stat-row">
        <strong>{value}</strong>
        {trend && <span className="stat-trend">{trend}</span>}
      </div>
      <div className="stat-note">{note}</div>
    </>
  );
  return href ? (
    <Link className="stat stat-link" href={href}>
      {content}
    </Link>
  ) : (
    <div className="stat">{content}</div>
  );
}

export function PlatformConsole({ slug }: Props) {
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [authError, setAuthError] = useState("");
  const [signals, setSignals] = useState<PlatformSignals>(emptySignals);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [searchDraft, setSearchDraft] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawer, setDrawer] = useState<PlatformRow | null>(null);
  const [actionOpen, setActionOpen] = useState(false);
  const [actionTitle, setActionTitle] = useState("Preview platform action");
  const [toast, setToast] = useState("");
  const [activeTab, setActiveTab] = useState("Overview");

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    fetch("/api/platform-auth/me", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        if (!response.ok) throw new Error("Authentication service is unavailable.");
        const account: { email?: string; mustChangePassword?: boolean } = await response.json();
        if (!cancelled) {
          setAdminEmail(account.email ?? "");
          setIsAuthenticated(true);
          setAuthReady(true);
          if (account.mustChangePassword && slug[0] !== "account") {
            router.replace("/super-admin/account");
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthError("Authentication service is unavailable. Please try again.");
          setAuthReady(true);
        }
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    const load = () => {
      fetch("/api/platform/status", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error("Status unavailable.");
          const body = (await response.json()) as PlatformSignals;
          if (!cancelled && body && Array.isArray(body.services)) setSignals(body);
        })
        .catch(() => {
          if (!cancelled) setSignals(unreachableSignals());
        });
    };
    load();
    const timer = window.setInterval(load, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isAuthenticated]);

  useEffect(() => {
    setCollapsed(localStorage.getItem("crms-admin-collapsed") === "true");
    setTheme(localStorage.getItem("crms-admin-theme") === "dark" ? "dark" : "light");
    const savedGroup = localStorage.getItem("crms-admin-open-group");
    setOpenGroup(
      savedGroup === null
        ? "Overview"
        : navigation.some((group) => group.label === savedGroup)
          ? savedGroup
          : null,
    );
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (
        event.key === "/" &&
        !(event.target instanceof HTMLInputElement) &&
        !(event.target instanceof HTMLTextAreaElement)
      ) {
        event.preventDefault();
        document.querySelector<HTMLInputElement>(".table-search input")?.focus();
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setDrawer(null);
        setActionOpen(false);
        setMobileNav(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    setActiveTab("Overview");
    setDrawer(null);
  }, [slug.join("/")]);
  useEffect(() => {
    if (toast) {
      const timer = window.setTimeout(() => setToast(""), 3000);
      return () => window.clearTimeout(timer);
    }
  }, [toast]);

  const current = slug[0] ?? "dashboard";
  const detailId = slug[1];
  const section = sections[current];
  const changeTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    localStorage.setItem("crms-admin-theme", next);
  };
  const changeCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem("crms-admin-collapsed", String(next));
  };
  const toggleGroup = (label: string) => {
    const next = openGroup === label ? null : label;
    setOpenGroup(next);
    localStorage.setItem("crms-admin-open-group", next ?? "");
  };
  const openAction = (title: string) => {
    setActionTitle(title);
    setActionOpen(true);
  };
  const signOut = () => {
    void fetch("/api/platform-auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
      .then((response) => {
        if (!response.ok) throw new Error("Sign-out failed.");
        setIsAuthenticated(false); router.replace("/login"); router.refresh();
      })
      .catch(() => setToast("Could not complete sign-out. Please try again."));
  };

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchDraft.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchDraft]);

  const suggestions = useMemo(
    () => searchPortal(debouncedSearch, signals.tenants ?? []),
    [debouncedSearch, signals.tenants],
  );
  const searchPending = searchDraft.trim() !== debouncedSearch;

  if (!authReady || !isAuthenticated) {
    return (
      <main className="admin-auth-check" role="status">
        {authError ? (
          <>
            <p>{authError}</p>
            <a href="/login">Sign in</a>
          </>
        ) : (
          "Checking access…"
        )}
      </main>
    );
  }

  if (
    detailId &&
    ["companies", "plans", "subscriptions", "billing", "tickets", "payments", "announcements", "administrators"].includes(
      current,
    )
  ) {
    return (
      <PlatformSignalsContext.Provider value={signals}>
      <div className={`admin-frame theme-${theme}`}>
        <Shell
          {...{
            collapsed,
            mobileNav,
            setMobileNav,
            changeCollapsed,
            changeTheme,
            theme,
            openGroup,
            toggleGroup,
            current,
            searchDraft,
            setSearchDraft,
            suggestions,
            searchPending,
            searchOpen,
            setSearchOpen,
            openAction,
            setDrawer,
            onSignOut: signOut,
            adminEmail,
          }}
        >
          <DetailView
            {...{ current, detailId, activeTab, setActiveTab, openAction, setDrawer, toast }}
          />
        </Shell>
        {drawer && (
          <RecordDrawer
            row={drawer}
            onClose={() => setDrawer(null)}
            onProvisioningUpdated={() => {
              setToast("Provisioning job refreshed.");
              window.dispatchEvent(new Event("crms-admin-refresh-provisioning"));
            }}
          />
        )}
        {actionOpen && (
          <ActionDialog
            title={actionTitle}
            onClose={() => setActionOpen(false)}
            onSave={() => {
              setActionOpen(false);
              setToast("Preview acknowledged. No platform state changed and no request was sent.");
            }}
          />
        )}
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </div>
      </PlatformSignalsContext.Provider>
    );
  }

  return (
    <PlatformSignalsContext.Provider value={signals}>
    <div className={`admin-frame theme-${theme}`}>
      <Shell
        {...{
          collapsed,
          mobileNav,
          setMobileNav,
          changeCollapsed,
          changeTheme,
          theme,
          openGroup,
          toggleGroup,
          current,
          searchDraft,
          setSearchDraft,
          suggestions,
          searchPending,
          searchOpen,
          setSearchOpen,
          openAction,
          setDrawer,
          onSignOut: signOut,
          adminEmail,
        }}
      >
        {current === "dashboard" ? (
          <Dashboard />
        ) : current === "analytics" ? (
          <Analytics />
        ) : current === "account" ? (
          <AccountSecurity />
        ) : section ? (
          <SectionPage
            key={current}
            section={section}
            slug={slug}
            setDrawer={setDrawer}
            openAction={openAction}
            setToast={setToast}
          />
        ) : (
          <NotFound />
        )}
      </Shell>
      {drawer && (
        <RecordDrawer
          row={drawer}
          onClose={() => setDrawer(null)}
          onProvisioningUpdated={() => {
            setToast("Provisioning job refreshed.");
            window.dispatchEvent(new Event("crms-admin-refresh-provisioning"));
          }}
        />
      )}
      {actionOpen && (
        <ActionDialog
          title={actionTitle}
          onClose={() => setActionOpen(false)}
          onSave={() => {
            setActionOpen(false);
            setToast("Preview acknowledged. No platform state changed and no request was sent.");
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
    </PlatformSignalsContext.Provider>
  );
}

type ShellProps = {
  children: React.ReactNode;
  collapsed: boolean;
  mobileNav: boolean;
  setMobileNav: (value: boolean) => void;
  changeCollapsed: () => void;
  changeTheme: () => void;
  theme: string;
  openGroup: string | null;
  toggleGroup: (label: string) => void;
  current: string;
  searchDraft: string;
  setSearchDraft: (value: string) => void;
  suggestions: PortalSuggestion[];
  searchPending: boolean;
  searchOpen: boolean;
  setSearchOpen: (value: boolean) => void;
  openAction: (title: string) => void;
  setDrawer: (row: PlatformRow | null) => void;
  onSignOut: () => void;
  adminEmail: string;
};

function Shell({
  children,
  collapsed,
  mobileNav,
  setMobileNav,
  changeCollapsed,
  changeTheme,
  theme,
  openGroup,
  toggleGroup,
  current,
  searchDraft,
  setSearchDraft,
  suggestions,
  searchPending,
  searchOpen,
  setSearchOpen,
  openAction: _openAction,
  onSignOut,
  adminEmail,
}: ShellProps) {
  void _openAction;
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const signals = useContext(PlatformSignalsContext);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const branding = usePlatformBranding();
  const statusLabel = signals.tone === "green" ? "All services healthy" : signals.tone === "red" ? "A service is down" : "Some services need attention";

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    void loadPlatformBranding();
  }, []);

  useEffect(() => {
    document.title = `${branding.productName} Platform Admin`;
    if (!branding.faviconDataUrl) return;
    const icon = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (icon) icon.href = branding.faviconDataUrl;
  }, [branding.productName, branding.faviconDataUrl]);

  return (
    <>
      <aside
        className={`sidebar ${collapsed ? "is-collapsed" : ""} ${mobileNav ? "mobile-open" : ""}`}
      >
        <div className="brand">
          <span className="brand-mark" style={{ color: branding.accentColor }}>
            {branding.logoDataUrl ? (
              <img src={branding.logoDataUrl} alt="" />
            ) : (
              branding.productName.charAt(0).toUpperCase()
            )}
          </span>
          {!collapsed && (
            <div>
              <strong title={branding.productName}>{branding.productName}</strong>
              <small>PLATFORM CONTROL</small>
            </div>
          )}
          <button
            className="mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobileNav(false)}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="console-label">
          {!collapsed && (
            <>
              <span className="status-point" /> Super Admin Console
            </>
          )}
        </div>
        <nav className="side-nav" aria-label="Platform navigation">
          {navigation.map((group) => (
            <div className="nav-group" key={group.label}>
              {!collapsed && (
                <button
                  className="nav-group-title"
                  onClick={() => toggleGroup(group.label)}
                  aria-expanded={openGroup === group.label}
                >
                  {group.label}
                  <span>{openGroup === group.label ? "−" : "+"}</span>
                </button>
              )}
              {(collapsed || openGroup === group.label) &&
                group.items.map((item) => (
                  <Link
                    key={item.slug}
                    className={`nav-link ${current === item.slug ? "active" : ""}`}
                    href={`/super-admin/${item.slug}`}
                    title={collapsed ? item.label : undefined}
                    onClick={() => setMobileNav(false)}
                  >
                    <Icon name={item.icon} />
                    {!collapsed && <span>{item.label}</span>}
                  </Link>
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className="collapse-control"
            onClick={changeCollapsed}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          >
            <Icon name="menu" />
            {!collapsed && <span>Collapse navigation</span>}
          </button>
        </div>
      </aside>
      {mobileNav && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileNav(false)}
        />
      )}
      <div className={`app-column ${collapsed ? "wide-column" : ""}`}>
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMobileNav(true)}
            >
              <Icon name="menu" />
            </button>
            <button
              className="icon-button desktop-menu"
              aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
              onClick={changeCollapsed}
            >
              <Icon name="menu" />
            </button>
          </div>
          <div className="topbar-tools">
            <div className="global-search">
              <Icon name="search" />
              <input
                ref={searchInputRef}
                aria-label="Search the platform"
                aria-expanded={searchOpen && searchDraft.trim().length > 0}
                aria-controls="platform-search-suggestions"
                placeholder="Search the full portal"
                value={searchDraft}
                onChange={(event) => {
                  setSearchDraft(event.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setSearchOpen(false);
                    event.currentTarget.blur();
                  }
                  if (event.key === "Enter" && suggestions[0]) {
                    window.location.assign(suggestions[0].href);
                  }
                }}
              />
              <kbd>⌘ K</kbd>
              {searchOpen && searchDraft.trim() && (
                <div className="search-suggestions" id="platform-search-suggestions" role="listbox">
                  {searchPending ? (
                    <p>Searching…</p>
                  ) : suggestions.length ? (
                    suggestions.map((item) => (
                      <Link key={`${item.section}-${item.title}-${item.detail}`} href={item.href} role="option" onClick={() => setSearchOpen(false)}>
                        <strong>{item.title}</strong>
                        <small>{item.detail}</small>
                        <em>{item.section}</em>
                      </Link>
                    ))
                  ) : (
                    <p>No matching portal features or tenants.</p>
                  )}
                </div>
              )}
            </div>
            <div className="topbar-popover-anchor">
              <button
                type="button"
                className={`health-chip is-${signals.tone}`}
                aria-expanded={statusOpen}
                aria-controls="platform-status-panel"
                onClick={() => {
                  setStatusOpen((open) => !open);
                  setNotificationsOpen(false);
                  setProfileMenuOpen(false);
                }}
              >
              <i /> Platform status
              </button>
              {statusOpen && (
                <div className="topbar-popover" id="platform-status-panel" role="dialog" aria-label="Platform status">
                  <strong>{statusLabel}</strong>
                  <ul>
                    {signals.services.map((service) => (
                      <li key={service.name}>
                        <span className={`status-point is-${service.state}`} />
                        <span>
                          <b>{service.name}</b>
                          <small>{serviceLabel(service.state)} · {service.detail}</small>
            </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="topbar-popover-anchor">
            <button
                type="button"
              className="icon-button notification-button"
              aria-label="Notifications"
                aria-expanded={notificationsOpen}
                aria-controls="platform-notifications-panel"
                onClick={() => {
                  setNotificationsOpen((open) => !open);
                  setStatusOpen(false);
                  setProfileMenuOpen(false);
                }}
            >
              <Icon name="bell" />
                {signals.notifications.length > 0 && <span className="notification-dot" />}
            </button>
              {notificationsOpen && (
                <div className="topbar-popover" id="platform-notifications-panel" role="dialog" aria-label="Notifications">
                  <strong>Notifications</strong>
                  {signals.notifications.length ? (
                    <ul>
                      {signals.notifications.map((item) => (
                        <li key={item.id}>
                          <span>
                            <b>{item.title}</b>
                            <small>{item.detail}</small>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No tenant activity yet.</p>
                  )}
                </div>
              )}
            </div>
            <button
              className="icon-button theme-button"
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
              onClick={changeTheme}
            >
              <Icon name={theme === "light" ? "moon" : "sun"} />
            </button>
            <div className="profile-menu-wrap">
              <button
                className="profile-button"
                aria-expanded={profileMenuOpen}
                aria-controls="admin-profile-menu"
                onClick={() => setProfileMenuOpen((open) => !open)}
              >
                <span className="avatar avatar-small">{adminEmail.charAt(0).toUpperCase() || "A"}</span>
                <span className="profile-name">{adminEmail}</span>
                <Icon name="chevron" size={13} />
              </button>
              {profileMenuOpen && (
                <div className="profile-menu" id="admin-profile-menu">
                  <p>
                    Signed in as <strong>{adminEmail}</strong>
                  </p>
                  <Link href="/super-admin/account" onClick={() => setProfileMenuOpen(false)}>Account security</Link>
                  <button
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onSignOut();
                    }}
                    type="button"
                  >
                    Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <div className="content-scroller">
          {children}
        </div>
      </div>
    </>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
  action,
  actionIcon = "plus",
  actionLoading = false,
  onAction,
}: {
  eyebrow: string;
  title: string;
  description?: string | undefined;
  action?: string | undefined;
  actionIcon?: IconName;
  actionLoading?: boolean;
  onAction?: ((title: string) => void) | undefined;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && (
        <button
          className="primary-button"
          type="button"
          disabled={actionLoading}
          aria-busy={actionLoading}
          onClick={() => {
            if (actionLoading) return;
            onAction?.(action);
          }}
        >
          <Icon
            name={actionLoading ? "refresh" : actionIcon}
            size={16}
            {...(actionLoading ? { className: "button-icon-spin" } : {})}
          />
          {actionLoading ? "Refreshing…" : action}
        </button>
      )}
    </div>
  );
}

type PlatformServiceStatus = {
  name: string;
  state: "connected" | "not_connected" | "down";
  detail: string;
  id?: string;
  endpoint?: string;
  severity?: "healthy" | "warning" | "severe";
  status?: "Healthy" | "Degraded" | "Down";
  latencyMs?: number | null;
  checkedAt?: string;
  issue?: string;
};
type PlatformNotification = { id: string; title: string; detail: string; at: string };
type PlatformSignals = {
  services: PlatformServiceStatus[];
  tone: "green" | "orange" | "red";
  notifications: PlatformNotification[];
  tenants?: Array<{
    id: string;
    tenantCode?: string | null;
    subscriptionCode?: string | null;
    name: string;
    slug: string;
    planName: string;
    status: string;
    adminName: string;
    adminEmail: string;
  }>;
};

const emptySignals: PlatformSignals = {
  services: [],
  tone: "orange",
  notifications: [],
  tenants: [],
};

const PlatformSignalsContext = createContext<PlatformSignals>(emptySignals);

function unreachableSignals(): PlatformSignals {
  return {
    tone: "red",
    notifications: [],
    tenants: [],
    services: ["PostgreSQL", "Object storage", "Email delivery", "Billing provider"].map((name) => ({
      name,
      state: "down",
      detail: "Status could not be loaded.",
    })),
  };
}

type DashboardTenant = {
  id: string;
  name: string;
  slug: string;
  status: string;
  planName: string;
  ownerName: string;
  ownerEmail: string;
  adminName: string;
  adminEmail: string;
  createdAt: string;
  renewalAt: string | null;
};

type DashboardReport = {
  metrics: {
    registeredCompanies: number;
    activeCompanies: number;
    activeSubscriptions: number;
    monthlyRecurringRevenueMinor: number;
    arrRunRateMinor: number;
  };
  lifecycle: Array<{ status: string; count: number }>;
  recentlyRegistered: DashboardTenant[];
  upcomingRenewals: DashboardTenant[];
  actions: Array<{ label: string; count: number }>;
  availablePlans: string[];
  planCounts?: Array<{ name: string; count: number }>;
  planRevenue?: Array<{ name: string; count: number; amountMinor: number }>;
  revenueSeries?: Array<{ label: string; amountMinor: number }>;
  acquisitionSeries?: Array<{ label: string; count: number }>;
  renewalsDue?: number;
  rates?: { activePercent: number; trialPercent: number };
  health: { database: "connected"; tenantCount: number };
};

function Dashboard() {
  const signals = useContext(PlatformSignalsContext);
  const [period, setPeriod] = useState("All time");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [plan, setPlan] = useState("All plans");
  const [lifecycle, setLifecycle] = useState("All statuses");
  const [interval, setInterval] = useState("All intervals");
  const [cohort, setCohort] = useState("All subscriptions");
  const [report, setReport] = useState<DashboardReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const invalidDates = period === "Custom" && Boolean(from) && Boolean(to) && from > to;
  const money = (amount: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount / 100);

  useEffect(() => {
    if (invalidDates) return;
    const controller = new AbortController();
    const params = new URLSearchParams();
    const range = period === "Custom" ? { from, to } : registrationRange(period);
    if (range.from) params.set("from", range.from);
    if (range.to) params.set("to", range.to);
    if (plan !== "All plans") params.set("plan", plan);
    if (lifecycle !== "All statuses") params.set("lifecycle", lifecycle.toLowerCase());
    if (interval === "Monthly") params.set("interval", "monthly");
    if (interval === "Annual") params.set("interval", "annual");
    if (cohort === "Trial") params.set("cohort", "trial");
    if (cohort === "Non-trial") params.set("cohort", "non-trial");
    setLoading(true);
    fetch(`/api/platform/dashboard?${params.toString()}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json()) as DashboardReport & { message?: string };
        if (!response.ok) throw new Error(body.message ?? "Unable to load platform data.");
        setReport(body);
        setError("");
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setReport(null);
        setError(reason instanceof Error ? reason.message : "Unable to load platform data.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [cohort, from, interval, invalidDates, lifecycle, period, plan, to]);

  const metrics = report
    ? [
        { label: "Registered companies", value: String(report.metrics.registeredCompanies), note: "Companies stored for this filter" },
        { label: "Active companies", value: String(report.metrics.activeCompanies), note: "Status is active" },
        { label: "Active subscriptions", value: String(report.metrics.activeSubscriptions), note: "Active tenants only" },
        { label: "Monthly recurring revenue", value: money(report.metrics.monthlyRecurringRevenueMinor), note: "Sum of active tenants' monthly plan amounts" },
        { label: "ARR run rate", value: money(report.metrics.arrRunRateMinor), note: "Monthly recurring revenue × 12" },
      ]
    : [];

  return (
    <main className="page-content dashboard-content">
      <PageHeading
        eyebrow="OVERVIEW / PLATFORM OPERATIONS"
        title="Platform dashboard"
        description="Company and tenant administrator records saved from Super Admin."
      />
      <div className="toolbar dashboard-filters" role="group" aria-label="Dashboard filters">
        <label>
          <span className="filter-label">Registration period</span>
          <select value={period} onChange={(event) => setPeriod(event.target.value)}>
            {["All time", "Today", "Last 7 days", "Last 30 days", "Last 90 days", "This year", "Custom"].map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        {period === "Custom" && <div className="dashboard-custom-dates">
          <label><span className="filter-label">From</span><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
          <label><span className="filter-label">To</span><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
        </div>}
        <label>
          <span className="filter-label">Plan</span>
          <select aria-label="Plan" value={plan} onChange={(event) => setPlan(event.target.value)}>
            <option>All plans</option>
            {(report?.availablePlans ?? []).map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>
          <span className="filter-label">Company lifecycle</span>
          <select value={lifecycle} onChange={(event) => setLifecycle(event.target.value)}>
            {[
              { label: "All statuses", value: "All statuses" },
              { label: "Active", value: "Active" },
              { label: "Trial", value: "Trial" },
              { label: "Setting up", value: "Provisioning" },
              { label: "Past due", value: "Grace" },
              { label: "Suspended", value: "Suspended" },
            ].map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label>
          <span className="filter-label">Billing interval</span>
          <select value={interval} onChange={(event) => setInterval(event.target.value)}>
            {["All intervals", "Monthly", "Annual"].map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>
          <span className="filter-label">Subscription cohort</span>
          <select value={cohort} onChange={(event) => setCohort(event.target.value)}>
            {["All subscriptions", "Trial", "Non-trial"].map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <button className="secondary-button" type="button" onClick={() => { setPeriod("All time"); setFrom(""); setTo(""); setPlan("All plans"); setLifecycle("All statuses"); setInterval("All intervals"); setCohort("All subscriptions"); }}>Clear filters</button>
        {invalidDates && <span className="filter-error" role="alert">Start date must not be after end date.</span>}
        <span className="filter-label">{loading ? "Loading platform records…" : "Registration dates use IST."}</span>
      </div>
      {error && <p className="filter-error" role="alert">{error}</p>}
      <section className="stats-grid" aria-label="Platform key metrics">
        {(metrics.length ? metrics : [
          { label: "Registered companies", value: "—", note: loading ? "Loading records" : "No platform data" },
          { label: "Active companies", value: "—", note: loading ? "Loading records" : "No platform data" },
          { label: "Active subscriptions", value: "—", note: loading ? "Loading records" : "No platform data" },
          { label: "Monthly recurring revenue", value: "—", note: loading ? "Loading records" : "No platform data" },
          { label: "ARR run rate", value: "—", note: loading ? "Loading records" : "No platform data" },
        ]).map((item) => (
          <Stat key={item.label} label={item.label} value={item.value} note={item.note} />
        ))}
      </section>
      <div className="secondary-kpi-strip">
        <div>
          <span>Active rate</span>
          <strong>{report ? `${report.rates?.activePercent ?? 0}%` : "—"}</strong>
          <small>Active tenants divided by registered companies</small>
        </div>
        <div>
          <span>Trial share</span>
          <strong>{report ? `${report.rates?.trialPercent ?? 0}%` : "—"}</strong>
          <small>Trial tenants divided by registered companies</small>
        </div>
      </div>
      <div className="dashboard-grid primary-panels">
        <RevenueChart
          title="Subscription revenue"
          note="Active tenants' monthly amount, added from each registration month"
          series={report?.revenueSeries ?? []}
          fallback={report?.metrics.monthlyRecurringRevenueMinor ?? 0}
        />
        <section className="panel action-panel">
          <div className="panel-heading">
            <div>
              <h3>Action center</h3>
              <p>{report ? `${report.actions.length} items need platform attention` : "Loading platform actions"}</p>
            </div>
            <span className="count-badge">{report?.actions.length ?? 0}</span>
          </div>
          <div className="action-list">
            {(report?.actions.length ? report.actions : [{ label: "No open actions", count: 0 }]).map((item, index) => (
              <div className="action-item" key={item.label}>
                <span className={`action-icon action-${index % 5}`}>
                  <Icon name={index === 0 ? "warning" : "workflow"} size={16} />
                </span>
                <span className="action-copy">
                  <strong>{item.label}</strong>
                  <small>{item.count ? `${item.count} matching companies` : "Nothing is waiting in this filter"}</small>
                </span>
                <span className="action-count">{item.count || "—"}</span>
              </div>
            ))}
          </div>
          <Link className="text-link" href="/super-admin/companies">
            Open company directory <Icon name="arrow" size={14} />
          </Link>
          </section>
      </div>
      <div className="dashboard-grid secondary-panels">
        <section className="panel distribution-panel">
          <div className="panel-heading">
            <div>
              <h3>Company lifecycle</h3>
              <p>Current registered tenant state</p>
            </div>
            <Link href="/super-admin/companies" className="quiet-link">
              View directory <Icon name="arrow" size={13} />
            </Link>
          </div>
          <LifecycleBar lifecycle={report?.lifecycle ?? []} />
          <div className="plan-split">
            {["Starter", "Growth", "Business", "Enterprise"].map((name) => (
              <div key={name}>
                <span>{name}</span>
                <b>{report?.planCounts?.find((item) => item.name === name)?.count ?? 0}</b>
                <small>companies</small>
              </div>
            ))}
          </div>
        </section>
        <section className="panel health-panel">
          <div className="panel-heading">
            <div>
              <h3>Service availability</h3>
              <p>Live service checks</p>
            </div>
            <Link href="/super-admin/health" className="quiet-link">
              Open health <Icon name="arrow" size={13} />
            </Link>
          </div>
          <div className="health-list">
            {(signals.services.length
              ? [
                  ...signals.services.filter((service) => service.state !== "connected"),
                  ...signals.services.filter((service) => service.state === "connected"),
                ].slice(0, 8)
              : [
                  { name: "PostgreSQL", state: "not_connected" as const, detail: "Checking the database." },
                  { name: "Object storage", state: "not_connected" as const, detail: "Checking storage." },
                  { name: "Email delivery", state: "not_connected" as const, detail: "Checking email." },
                  { name: "Billing provider", state: "not_connected" as const, detail: "Checking billing." },
                ]
            ).map((service) => (
              <div className="health-row" key={service.name}>
                <span className="health-symbol">
                  <Icon name={service.name === "PostgreSQL" ? "database" : "pulse"} size={15} />
                </span>
                <span>{service.name}</span>
                <Badge>{serviceLabel(service.state)}</Badge>
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="dashboard-grid lower-panels">
        <section className="panel table-panel">
          <div className="panel-heading">
            <div>
              <h3>Recently registered</h3>
              <p>Company metadata and onboarding lifecycle</p>
            </div>
            <Link href="/super-admin/companies" className="quiet-link">
              All companies <Icon name="arrow" size={13} />
            </Link>
          </div>
          <div className="compact-table-wrap">
            <table className="compact-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Plan</th>
                  <th>Lifecycle</th>
                  <th>Registered</th>
                </tr>
              </thead>
              <tbody>
                {report?.recentlyRegistered.length ? report.recentlyRegistered.slice(0, 4).map((company) => (
                  <tr key={company.id}>
                    <td>
                      <span className="company-cell">
                        <span className="company-avatar">{company.name.slice(0, 1)}</span>
                        <span>
                          <strong>{company.name}</strong>
                          <small>{company.adminEmail}</small>
                        </span>
                      </span>
                    </td>
                    <td>{company.planName}</td>
                    <td><Badge>{statusLabel(company.status)}</Badge></td>
                    <td>{formatDashboardDate(company.createdAt)}</td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={4}>No companies match these filters.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
        <section className="panel renewal-panel">
          <div className="panel-heading">
            <div>
              <h3>Upcoming renewals</h3>
              <p>Next 30 days · stored renewal dates</p>
            </div>
            <Link href="/super-admin/subscriptions" className="quiet-link">
              View subscriptions <Icon name="arrow" size={13} />
            </Link>
          </div>
          {report?.upcomingRenewals.length ? report.upcomingRenewals.slice(0, 3).map((item) => {
            const renewal = item.renewalAt ? new Date(item.renewalAt) : null;
            return (
              <div className="renewal-row" key={item.id}>
                <div className="renewal-date">
                  <b>{renewal ? formatIstPart(renewal, "day") : "—"}</b>
                  <small>{renewal ? formatIstPart(renewal, "month") : ""}</small>
                </div>
                <div className="renewal-copy">
                  <strong>{item.name}</strong>
                  <small>{item.planName} · {item.adminName}</small>
                </div>
                <Badge>{statusLabel(item.status)}</Badge>
              </div>
            );
          }) : (
            <div className="renewal-row">
              <div className="renewal-copy">
                <strong>No renewals scheduled</strong>
                <small>The next 30 days have no stored renewal dates.</small>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function RevenueChart({
  title,
  note,
  series,
  fallback,
}: {
  title: string;
  note: string;
  series: Array<{ label: string; amountMinor: number }>;
  fallback: number;
}) {
  const pointsSource = series.length
    ? series
    : ["", "", "", "", "", ""].map(() => ({ label: "", amountMinor: fallback }));
  const amounts = pointsSource.map((point) => point.amountMinor);
  const top = Math.max(...amounts, 100);
  const yFor = (amount: number) => 90 - (amount / top) * 75;
  const step = amounts.length > 1 ? 156 / (amounts.length - 1) : 0;
  const points = amounts.map((amount, index) => `${index * step},${yFor(amount)}`).join(" ");
  const ticks = [top, top * 0.75, top * 0.5, top * 0.25, 0];
  const moneyTick = (amount: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount / 100);
  return (
    <section className="panel chart-panel">
      <div className="panel-heading">
        <div>
          <h3>{title}</h3>
          <p>{note}</p>
        </div>
      </div>
      <div className="chart-wrap">
        <div className="chart-y">
          {ticks.map((tick) => <span key={tick}>{moneyTick(tick)}</span>)}
        </div>
        <svg viewBox="0 0 156 100" preserveAspectRatio="none" role="img" aria-label={`${title} from stored subscription amounts`}>
          <defs>
            <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--blue)" stopOpacity=".2" />
              <stop offset="100%" stopColor="var(--blue)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`M ${points.replaceAll(" ", " L ")} L 156 100 L 0 100 Z`} fill="url(#area)" />
          <polyline points={points} fill="none" stroke="var(--blue)" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
          <line x1="0" y1="20" x2="156" y2="20" className="grid-line" />
          <line x1="0" y1="50" x2="156" y2="50" className="grid-line" />
          <line x1="0" y1="80" x2="156" y2="80" className="grid-line" />
        </svg>
      </div>
      <div className="chart-x">
        {pointsSource.map((point, index) => <span key={`${point.label}-${index}`}>{point.label}</span>)}
      </div>
      <div className="chart-legend">
        <span><i className="legend-dot blue" /> Subscription revenue</span>
        <span className="muted">Stored amounts · INR</span>
      </div>
    </section>
  );
}

function LifecycleBar({ lifecycle }: { lifecycle: Array<{ status: string; count: number }> }) {
  const count = (status: string) => lifecycle.find((item) => item.status === status)?.count ?? 0;
  const segments = [
    { label: "Active", count: count("active"), className: "green" },
    { label: "Trial", count: count("trial"), className: "blue" },
    { label: "Setting up", count: count("provisioning"), className: "amber" },
    { label: "Past due", count: count("grace"), className: "violet" },
    { label: "Suspended", count: count("suspended"), className: "red" },
  ];
  const total = Math.max(segments.reduce((sum, segment) => sum + segment.count, 0), 1);
  return (
    <>
      <div className="lifecycle-bar" aria-hidden="true">
        {segments.map((segment) => (
          <span key={segment.label} style={{ width: `${(segment.count / total) * 100}%` }} />
        ))}
      </div>
      <div className="distribution-legend">
        {segments.map((segment) => (
          <span key={segment.label}>
            <i className={`dot ${segment.className}`} />
            {segment.label} <b>{segment.count}</b>
          </span>
        ))}
      </div>
    </>
  );
}

const platformTimeZone = "Asia/Kolkata";

function formatDashboardDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: platformTimeZone }).format(date);
}

function formatIstPart(date: Date, part: "day" | "month") {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: platformTimeZone,
    ...(part === "day" ? { day: "numeric" } : { month: "short" }),
  }).format(date);
}

function statusLabel(status: string) {
  return status.slice(0, 1).toUpperCase() + status.slice(1);
}

function serviceLabel(state: "connected" | "not_connected" | "down") {
  if (state === "connected") return "Healthy";
  if (state === "down") return "Down";
  return "Degraded";
}

function registrationRange(period: string) {
  const today = istDate(0);
  if (period === "Today") return { from: today, to: today };
  if (period === "Last 7 days") return { from: istDate(-6), to: today };
  if (period === "Last 30 days") return { from: istDate(-29), to: today };
  if (period === "Last 90 days") return { from: istDate(-89), to: today };
  if (period === "This year") return { from: `${today.slice(0, 4)}-01-01`, to: today };
  return { from: "", to: "" };
}

function istDate(offsetDays: number) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: platformTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [year, month, day] = today.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) return today;
  return new Date(Date.UTC(year, month - 1, day + offsetDays)).toISOString().slice(0, 10);
}

function Analytics() {
  const [period, setPeriod] = useState("All time");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [plan, setPlan] = useState("All plans");
  const [lifecycle, setLifecycle] = useState("All statuses");
  const [interval, setInterval] = useState("All intervals");
  const [cohort, setCohort] = useState("All cohorts");
  const [report, setReport] = useState<DashboardReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const invalidDates = period === "Custom" && Boolean(from) && Boolean(to) && from > to;
  const money = (amount: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount / 100);

  useEffect(() => {
    if (invalidDates) return;
    const controller = new AbortController();
    const params = new URLSearchParams();
    const range = period === "Custom" ? { from, to } : registrationRange(period);
    if (range.from) params.set("from", range.from);
    if (range.to) params.set("to", range.to);
    if (plan !== "All plans") params.set("plan", plan);
    if (lifecycle !== "All statuses") params.set("lifecycle", lifecycle.toLowerCase());
    if (interval === "Monthly") params.set("interval", "monthly");
    if (interval === "Annual") params.set("interval", "annual");
    if (cohort === "Trial") params.set("cohort", "trial");
    if (cohort === "Non-trial") params.set("cohort", "non-trial");
    setLoading(true);
    fetch(`/api/platform/dashboard?${params.toString()}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json()) as DashboardReport & { message?: string };
        if (!response.ok) throw new Error(body.message ?? "Unable to load analytics.");
        setReport(body);
        setError("");
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setReport(null);
        setError(reason instanceof Error ? reason.message : "Unable to load analytics.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [cohort, from, interval, invalidDates, lifecycle, period, plan, to]);

  const plans = report?.planRevenue ?? [
    { name: "Starter", count: 0, amountMinor: 0 },
    { name: "Growth", count: 0, amountMinor: 0 },
    { name: "Business", count: 0, amountMinor: 0 },
    { name: "Enterprise", count: 0, amountMinor: 0 },
  ];
  const maxPlanAmount = Math.max(...plans.map((item) => item.amountMinor), 1);
  const exportSummary = () => {
    if (!report) return;
    const lines = [
      ["Metric", "Value"],
      ["New company registrations", String(report.metrics.registeredCompanies)],
      ["Active subscriptions", String(report.metrics.activeSubscriptions)],
      ["Monthly recurring revenue (paise)", String(report.metrics.monthlyRecurringRevenueMinor)],
      ["Renewals due in 30 days", String(report.renewalsDue ?? 0)],
      ["Plan", "Companies", "Active monthly amount (paise)"],
      ...plans.map((item) => [item.name, String(item.count), String(item.amountMinor)]),
    ];
    const csv = lines.map((line) => line.map((value) => `"${value.replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "platform-analytics.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="page-content">
      <PageHeading
        eyebrow="OVERVIEW / BUSINESS INTELLIGENCE"
        title="Platform analytics"
        description="Registration, subscription, and plan figures calculated from stored tenants."
      />
      <div className="toolbar analytics-filters" role="group" aria-label="Analytics filters">
        <label>
          <span className="filter-label">Registration period</span>
          <select aria-label="Registration period" value={period} onChange={(event) => setPeriod(event.target.value)}>
            {["All time", "Today", "Last 7 days", "Last 30 days", "Last 90 days", "This year", "Custom"].map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        {period === "Custom" && (
          <div className="dashboard-custom-dates">
            <label>
              <span className="filter-label">From</span>
              <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label>
              <span className="filter-label">To</span>
              <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </label>
      </div>
        )}
        <label>
          <span className="filter-label">Plan</span>
          <select aria-label="Plan" value={plan} onChange={(event) => setPlan(event.target.value)}>
            <option>All plans</option>
            {(report?.availablePlans ?? []).map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>
          <span className="filter-label">Lifecycle</span>
          <select aria-label="Lifecycle" value={lifecycle} onChange={(event) => setLifecycle(event.target.value)}>
            {[
              { label: "All lifecycles", value: "All statuses" },
              { label: "Active", value: "Active" },
              { label: "Trial", value: "Trial" },
              { label: "Setting up", value: "Provisioning" },
              { label: "Past due", value: "Grace" },
              { label: "Suspended", value: "Suspended" },
            ].map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label>
          <span className="filter-label">Billing interval</span>
          <select aria-label="Billing interval" value={interval} onChange={(event) => setInterval(event.target.value)}>
            {["All intervals", "Monthly", "Annual"].map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>
          <span className="filter-label">Cohort</span>
          <select aria-label="Cohort" value={cohort} onChange={(event) => setCohort(event.target.value)}>
            {["All cohorts", "Trial", "Non-trial"].map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <div className="analytics-filter-actions">
          <button className="secondary-button" type="button" onClick={() => { setPeriod("All time"); setFrom(""); setTo(""); setPlan("All plans"); setLifecycle("All statuses"); setInterval("All intervals"); setCohort("All cohorts"); }}>Clear filters</button>
          <button className="secondary-button" type="button" disabled={!report} onClick={exportSummary}><Icon name="download" size={15} /> Export summary</button>
        </div>
      </div>
      {invalidDates && <p className="filter-error" role="alert">Start date must not be after end date.</p>}
      {error && <p className="filter-error" role="alert">{error}</p>}
      <p className="muted-note">{loading ? "Loading tenant analytics…" : "Figures are calculated from stored tenants using IST dates. Trial changes and cancellations are not recorded, so those rates stay at zero."}</p>
      <section className="stats-grid analytics-stats" aria-label="Platform analytics metrics">
        <Stat label="New company registrations" value={report ? String(report.metrics.registeredCompanies) : "—"} note="Tenants created in the selected period" />
        <Stat label="Active subscriptions" value={report ? String(report.metrics.activeSubscriptions) : "—"} note="Tenants whose status is active" />
        <Stat label="Monthly recurring revenue" value={report ? money(report.metrics.monthlyRecurringRevenueMinor) : "—"} note="Sum of active tenants' monthly plan amounts" />
        <Stat label="Trial conversion" value={report ? "0" : "—"} note="No trial-to-active changes are stored" />
        <Stat label="Monthly churn" value={report ? "0" : "—"} note="No cancellation events are stored" />
        <Stat label="Renewal performance" value={report ? String(report.renewalsDue ?? 0) : "—"} note="Renewals dated in the next 30 days" />
      </section>
      <div className="dashboard-grid analytics-panels">
        <RevenueChart
          title="Subscription revenue trend"
          note="Active monthly amount added from each registration month"
          series={report?.revenueSeries ?? []}
          fallback={report?.metrics.monthlyRecurringRevenueMinor ?? 0}
        />
        <CountChart
          title="Company acquisition"
          note="New tenants registered in each month"
          series={report?.acquisitionSeries ?? []}
        />
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Adoption by subscription plan</h3>
              <p>Stored tenants on each plan</p>
            </div>
          </div>
          <div className="plan-split">
            {plans.map((item) => (
              <div key={item.name}>
                <span>{item.name}</span>
                <b>{item.count}</b>
                <small>companies</small>
              </div>
            ))}
          </div>
          </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Revenue by plan</h3>
              <p>Active monthly amount stored for each plan</p>
            </div>
          </div>
          {plans.map((item) => (
            <div className="usage-track-row" key={item.name}>
              <span>{item.name}</span>
              <div className="usage-track"><i style={{ width: `${(item.amountMinor / maxPlanAmount) * 100}%` }} /></div>
              <b>{money(item.amountMinor)}</b>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}

function CountChart({ title, note, series }: { title: string; note: string; series: Array<{ label: string; count: number }> }) {
  const counts = series.length ? series : [{ label: "", count: 0 }];
  const top = Math.max(...counts.map((item) => item.count), 1);
  const step = counts.length > 1 ? 156 / (counts.length - 1) : 0;
  const points = counts.map((item, index) => `${index * step},${90 - (item.count / top) * 75}`).join(" ");
  return (
    <section className="panel chart-panel">
      <div className="panel-heading">
        <div>
          <h3>{title}</h3>
          <p>{note}</p>
        </div>
      </div>
      <div className="chart-wrap">
        <div className="chart-y">
          {[top, Math.round(top * 0.75), Math.round(top * 0.5), Math.round(top * 0.25), 0].map((tick) => <span key={tick}>{tick}</span>)}
        </div>
        <svg viewBox="0 0 156 100" preserveAspectRatio="none" role="img" aria-label={title}>
          <polyline points={points} fill="none" stroke="var(--blue)" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
          <line x1="0" y1="20" x2="156" y2="20" className="grid-line" />
          <line x1="0" y1="50" x2="156" y2="50" className="grid-line" />
          <line x1="0" y1="80" x2="156" y2="80" className="grid-line" />
        </svg>
      </div>
      <div className="chart-x">
        {counts.map((item, index) => <span key={`${item.label}-${index}`}>{item.label}</span>)}
      </div>
    </section>
  );
}

type SectionProps = {
  section: PlatformSection;
  slug: string[];
  setDrawer: (row: PlatformRow | null) => void;
  openAction: (title: string) => void;
  setToast: (message: string) => void;
};
type TableSort = { key: string; ascending: boolean };
type SectionViewState = {
  query: string;
  quick: Record<string, string>;
  groups: FilterGroup[];
  sort: TableSort[];
  visible: string[];
  pageSize: number;
};
type SavedSectionView = { name: string; state: SectionViewState };

function readSectionUrl(schema: FilterSchema, section: PlatformSection) {
  const params = new URLSearchParams(window.location.search);
  const quick: Record<string, string> = {};
  try {
    const values: unknown = JSON.parse(params.get("qf") ?? "{}");
    if (values && typeof values === "object" && !Array.isArray(values)) {
      for (const key of schema.quickFields) {
        const field = schema.fields.find((item) => item.key === key && item.safeInUrl);
        const value = (values as Record<string, unknown>)[key];
        if (field && typeof value === "string" && quickOptions(section.rows, field).includes(value))
          quick[key] = value;
      }
    }
  } catch (error) {
    void error;
  }
  const sort = (params.get("sort") ?? "")
    .split(",")
    .slice(0, 3)
    .flatMap((item): TableSort[] => {
      const [key, direction] = item.split(":");
      const field = schema.fields.find((candidate) => candidate.key === key && candidate.safeInUrl);
      return typeof key === "string" &&
        field &&
        section.columns.some((column) => column.key === key) &&
        (direction === "asc" || direction === "desc")
        ? [{ key, ascending: direction === "asc" }]
        : [];
    });
  const allowedColumns = new Set(section.columns.map((column) => column.key));
  const visible = (params.get("cols") ?? "").split(",").filter((key) => allowedColumns.has(key));
  const size = Number(params.get("size"));
  const pageValue = Number(params.get("page"));
  return {
    query: schema.queryInUrl === false ? "" : (params.get("q") ?? "").slice(0, 100),
    quick,
    groups: parseFilterGroups(params.get("filters"), schema),
    sort,
    visible,
    pageSize: [5, 10, 25, 50].includes(size) ? size : 5,
    page: Number.isInteger(pageValue) && pageValue >= 1 && pageValue <= 1000 ? pageValue : 1,
  };
}

function writeSectionUrl(
  state: SectionViewState & { page: number },
  schema: FilterSchema,
  section: PlatformSection,
  push: boolean,
) {
  const params = new URLSearchParams();
  if (schema.queryInUrl !== false && state.query.trim())
    params.set("q", state.query.trim().slice(0, 100));
  const quick = Object.fromEntries(
    Object.entries(state.quick).filter(
      ([key, value]) =>
        schema.quickFields.includes(key) &&
        schema.fields.some((field) => field.key === key && field.safeInUrl) &&
        value,
    ),
  );
  if (Object.keys(quick).length) params.set("qf", JSON.stringify(quick));
  const groups = safeGroups(state.groups, schema);
  const serializeGroup = (group: FilterGroup): UrlFilterGroup => ({
    join: group.join,
    conditions: group.conditions.map((condition) => ({
      field: condition.field,
      operator: condition.operator,
      value: condition.value,
      ...(condition.valueTo ? { valueTo: condition.valueTo } : {}),
    })),
    ...(group.groups?.length ? { groups: group.groups.map(serializeGroup) } : {}),
  });
  if (groups.length) params.set("filters", JSON.stringify(groups.map(serializeGroup)));
  const sort = state.sort
    .filter((rule) => schema.fields.some((field) => field.key === rule.key && field.safeInUrl))
    .filter((rule) => section.columns.some((column) => column.key === rule.key))
    .slice(0, 3)
    .map((rule) => rule.key + ":" + (rule.ascending ? "asc" : "desc"));
  if (sort.length) params.set("sort", sort.join(","));
  if (state.visible.length) params.set("cols", state.visible.join(","));
  if (state.pageSize !== 5) params.set("size", String(state.pageSize));
  if (state.page > 1) params.set("page", String(state.page));
  const next = window.location.pathname + (params.size ? "?" + params.toString() : "");
  window.history[push ? "pushState" : "replaceState"](
    { ...window.history.state, platformFilters: true },
    "",
    next,
  );
}

function sortRecords(rows: PlatformRow[], sort: TableSort[], schema: FilterSchema) {
  if (!sort.length) return rows;
  return rows.slice().sort((left, right) => {
    for (const rule of sort) {
      const field = schema.fields.find((item) => item.key === rule.key);
      const a = left[rule.key] ?? "";
      const b = right[rule.key] ?? "";
      const result =
        field?.kind === "number"
          ? (Number(a.replace(/[^\d.-]/g, "").split(/[ /]/)[0]) || 0) -
            (Number(b.replace(/[^\d.-]/g, "").split(/[ /]/)[0]) || 0)
          : field?.kind === "date"
            ? (Date.parse(a) || 0) - (Date.parse(b) || 0)
            : a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
      if (result) return result * (rule.ascending ? 1 : -1);
    }
    return left.id.localeCompare(right.id, undefined, { numeric: true });
  });
}

function csvCell(value: string) {
  const safe = /^[\t\r ]*[=+\-@]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function SectionPage({
  section: baseSection,
  slug,
  setDrawer,
  openAction,
  setToast,
}: SectionProps) {
  const isSettings = slug[0] === "settings";
  const isCompanies = slug[0] === "companies";
  const isUsage = slug[0] === "usage";
  const isProvisioning = slug[0] === "provisioning";
  const isIdentities = slug[0] === "identities";
  const isModules = slug[0] === "modules";
  const isPlans = slug[0] === "plans";
  const isSubscriptions = slug[0] === "subscriptions";
  const isBilling = slug[0] === "billing";
  const isPayments = slug[0] === "payments";
  const isHealth = slug[0] === "health";
  const isBackups = slug[0] === "backups";
  const isTickets = slug[0] === "tickets";
  const isAnnouncements = slug[0] === "announcements";
  const isAdministrators = slug[0] === "administrators";
  const isAudit = slug[0] === "audit";
  const hideRowSelection = isModules || isPlans;
  const isLiveTable =
    isCompanies ||
    isUsage ||
    isProvisioning ||
    isIdentities ||
    isPlans ||
    isSubscriptions ||
    isBilling ||
    isPayments ||
    isHealth ||
    isBackups ||
    isTickets ||
    isAnnouncements ||
    isAdministrators ||
    isAudit;
  const invoiceActions = useInvoiceActions(setToast);
  const [directoryRows, setDirectoryRows] = useState<PlatformRow[]>([]);
  const [directoryState, setDirectoryState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [directoryError, setDirectoryError] = useState("");
  const [tenantDialogOpen, setTenantDialogOpen] = useState(false);
  const [planDialog, setPlanDialog] = useState<"create" | "edit" | null>(null);
  const [planDeleteRow, setPlanDeleteRow] = useState<PlatformRow | null>(null);
  const [editingPlan, setEditingPlan] = useState<PlatformRow | null>(null);
  const [planCatalog, setPlanCatalog] = useState<PlatformPlan[]>([]);
  const [planTenants, setPlanTenants] = useState<
    Array<{ id: string; name: string; slug: string; plan: string }>
  >([]);
  const [modulesTenantId, setModulesTenantId] = useState("");
  const [modulesAssignment, setModulesAssignment] = useState<TenantModuleAccessAssignment | null>(
    null,
  );
  const [modulesAccessLoading, setModulesAccessLoading] = useState(false);
  const [billingTenants, setBillingTenants] = useState<TenantBillingLookupOption[]>([]);
  const [selectedBillingTenantId, setSelectedBillingTenantId] = useState("");
  const [backupSummary, setBackupSummary] = useState<PlatformBackupSummary | null>(null);
  const [backupPolicy, setBackupPolicy] = useState<PlatformBackupPolicy>({
    schedule: "Daily 02:00 IST",
    retentionDays: 30,
    rpoHours: 24,
    rtoHours: 4,
  });
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreRequestId, setRestoreRequestId] = useState<string | null>(null);
  const [restoreConfirmation, setRestoreConfirmation] = useState("");
  const [ticketRecords, setTicketRecords] = useState<PlatformSupportTicket[]>([]);
  const [ticketTenants, setTicketTenants] = useState<TicketTenantOption[]>([]);
  const [ticketDialogOpen, setTicketDialogOpen] = useState(false);
  const [announcementRecords, setAnnouncementRecords] = useState<PlatformAnnouncement[]>([]);
  const [announcementTenants, setAnnouncementTenants] = useState<AnnouncementTenantOption[]>([]);
  const [announcementPlans, setAnnouncementPlans] = useState<PlatformPlan[]>([]);
  const [announcementDialogOpen, setAnnouncementDialogOpen] = useState(false);
  const [administratorRecords, setAdministratorRecords] = useState<PlatformAdministrator[]>([]);
  const [administratorRoles, setAdministratorRoles] = useState<AdministratorRoleCard[]>([]);
  const [administratorViewer, setAdministratorViewer] = useState<AdministratorViewer>({
    id: null,
    role: null,
    canWrite: false,
    canManageAdministrators: false,
  });
  const [administratorDialogOpen, setAdministratorDialogOpen] = useState(false);
  const router = useRouter();
  const usesLiveDirectory =
    isCompanies ||
    isUsage ||
    isProvisioning ||
    isIdentities ||
    isModules ||
    isPlans ||
    isSubscriptions ||
    isBilling ||
    isPayments ||
    isHealth ||
    isBackups ||
    isTickets ||
    isAnnouncements ||
    isAdministrators ||
    isAudit;
  const section = useMemo(
    () =>
      isCompanies ||
            isUsage ||
            isProvisioning ||
            isIdentities ||
            isPlans ||
            isSubscriptions ||
            isBilling ||
            isPayments ||
            isHealth ||
            isBackups ||
            isTickets ||
            isAnnouncements ||
            isAdministrators ||
            isAudit
          ? {
              ...baseSection,
              rows:
                (isBilling || isPayments || isUsage) && selectedBillingTenantId
                  ? directoryRows.filter((row) => row.companyId === selectedBillingTenantId)
                  : directoryRows,
            }
          : isModules
            ? {
                ...baseSection,
                rows:
                  modulesTenantId && !modulesAccessLoading
                    ? moduleCatalogRows(modulesAssignment)
                    : [],
              }
          : baseSection,
    [
      baseSection,
      directoryRows,
      isCompanies,
      isIdentities,
      isModules,
      isBilling,
      isHealth,
      isBackups,
      isTickets,
      isAnnouncements,
      isAdministrators,
      isAudit,
      isPayments,
      isPlans,
      isProvisioning,
      isSubscriptions,
      isUsage,
      modulesAccessLoading,
      modulesAssignment,
      modulesTenantId,
      selectedBillingTenantId,
    ],
  );
  const schema = filterSchemas[slug[0] ?? ""] ?? { fields: [], quickFields: [], searchFields: [] };
  const columnKeys = useMemo(
    () => baseSection.columns.map((column) => column.key),
    [baseSection.columns],
  );
  const [tableQuery, setTableQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [quickFilters, setQuickFilters] = useState<Record<string, string>>({});
  const [groups, setGroups] = useState<FilterGroup[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [sort, setSort] = useState<TableSort[]>([]);
  const [visible, setVisible] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [columnOpen, setColumnOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const [savedViews, setSavedViews] = useState<SavedSectionView[]>([]);
  const [selectedView, setSelectedView] = useState("");
  const [selectedPreset, setSelectedPreset] = useState("");
  const [defaultView, setDefaultView] = useState("");
  const searchTimer = useRef<number | null>(null);
  const storageKey = "crms-admin-filter-views:" + slug[0];
  const currentState = useRef<SectionViewState & { page: number }>({
    query: "",
    quick: {},
    groups: [],
    sort: [],
    visible: [],
    pageSize: 5,
    page: 1,
  });

  const loadDirectory = async (showLoading = true) => {
    if (showLoading) {
      setDirectoryState("loading");
      setDirectoryError("");
    }
    try {
      if (isAudit) {
        const response = await fetch("/api/platform/audit", { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        if (!response.ok) {
          const message =
            body && typeof body === "object" && "message" in body && typeof body.message === "string"
              ? body.message
              : "Audit logs are unavailable.";
          throw new Error(message);
        }
        const events = parsePlatformAuditDirectoryList(body);
        if (!events) throw new Error("Audit logs are unavailable.");
        setDirectoryRows(events.map(auditDirectoryRow));
        setDirectoryState("ready");
        return;
      }
      if (isAdministrators) {
        const response = await fetch("/api/platform/administrators", { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        if (!response.ok) {
          const message =
            body && typeof body === "object" && "message" in body && typeof body.message === "string"
              ? body.message
              : "Administrators are unavailable.";
          throw new Error(message);
        }
        const administrators = parsePlatformAdministratorList(body);
        if (!administrators) throw new Error("Administrators are unavailable.");
        setAdministratorRecords(administrators);
        setAdministratorRoles(parseAdministratorRoles(body));
        setAdministratorViewer(parseAdministratorViewer(body));
        setDirectoryRows(administrators.map(administratorDirectoryRow));
        setDirectoryState("ready");
        return;
      }
      if (isAnnouncements) {
        const [announcementsResponse, tenantsResponse, plansResponse] = await Promise.all([
          fetch("/api/platform/announcements", { cache: "no-store" }),
          fetch("/api/platform/tenants", { cache: "no-store" }),
          fetch("/api/platform/plans", { cache: "no-store" }),
        ]);
        if (
          announcementsResponse.status === 401 ||
          tenantsResponse.status === 401 ||
          plansResponse.status === 401
        ) {
          window.location.replace("/login");
          return;
        }
        const announcementsBody: unknown = await announcementsResponse.json();
        const tenantsBody: unknown = await tenantsResponse.json();
        const plansBody: unknown = await plansResponse.json();
        if (!announcementsResponse.ok) {
          const message =
            announcementsBody &&
            typeof announcementsBody === "object" &&
            "message" in announcementsBody &&
            typeof announcementsBody.message === "string"
              ? announcementsBody.message
              : "Announcements are unavailable.";
          throw new Error(message);
        }
        const announcements = parsePlatformAnnouncementList(announcementsBody);
        if (!announcements) throw new Error("Announcements are unavailable.");
        setAnnouncementRecords(announcements);
        setDirectoryRows(announcements.map(announcementDirectoryRow));
        if (tenantsResponse.ok) {
          setAnnouncementTenants(
            parsePlatformTenantList(tenantsBody).map((tenant) => ({
              id: tenant.id,
              name: tenant.name,
              slug: tenant.slug,
              tenantCode: tenant.tenantCode,
            })),
          );
        } else {
          setAnnouncementTenants([]);
        }
        setAnnouncementPlans(plansResponse.ok ? parsePlatformPlanList(plansBody) : []);
        setDirectoryState("ready");
        return;
      }
      if (isTickets) {
        const [ticketsResponse, tenantsResponse] = await Promise.all([
          fetch("/api/platform/tickets", { cache: "no-store" }),
          fetch("/api/platform/tenants", { cache: "no-store" }),
        ]);
        if (ticketsResponse.status === 401 || tenantsResponse.status === 401) {
          window.location.replace("/login");
          return;
        }
        const ticketsBody: unknown = await ticketsResponse.json();
        const tenantsBody: unknown = await tenantsResponse.json();
        if (!ticketsResponse.ok) {
          const message =
            ticketsBody &&
            typeof ticketsBody === "object" &&
            "message" in ticketsBody &&
            typeof ticketsBody.message === "string"
              ? ticketsBody.message
              : "Support tickets are unavailable.";
          throw new Error(message);
        }
        const tickets = parsePlatformTicketList(ticketsBody);
        if (!tickets) throw new Error("Support tickets are unavailable.");
        setTicketRecords(tickets);
        setDirectoryRows(tickets.map(ticketDirectoryRow));
        if (tenantsResponse.ok) {
          setTicketTenants(
            parsePlatformTenantList(tenantsBody).map((tenant) => ({
              id: tenant.id,
              name: tenant.name,
              slug: tenant.slug,
              tenantCode: tenant.tenantCode,
              adminName: tenant.adminName,
              adminEmail: tenant.adminEmail,
            })),
          );
        } else {
          setTicketTenants([]);
        }
        setDirectoryState("ready");
        return;
      }
      if (isBackups) {
        const response = await fetch("/api/platform/backups", { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        if (!response.ok) {
          const message =
            body && typeof body === "object" && "message" in body && typeof body.message === "string"
              ? body.message
              : "Backup and recovery records are unavailable.";
          throw new Error(message);
        }
        const report = parsePlatformBackupReport(body);
        setBackupSummary(report.summary);
        setBackupPolicy(report.policy);
        setDirectoryRows(report.records.map(backupDirectoryRow));
        setDirectoryState("ready");
        return;
      }
      if (isHealth) {
        const response = await fetch("/api/platform/status", { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        if (!response.ok) {
          const message =
            body && typeof body === "object" && "message" in body && typeof body.message === "string"
              ? body.message
              : "Platform health is unavailable.";
          throw new Error(message);
        }
        setDirectoryRows(parsePlatformHealthList(body).map(healthDirectoryRow));
        setDirectoryState("ready");
        return;
      }
      if (isPlans) {
        const [plansResponse, tenantsResponse] = await Promise.all([
          fetch("/api/platform/plans", { cache: "no-store" }),
          fetch("/api/platform/tenants", { cache: "no-store" }),
        ]);
        if (plansResponse.status === 401 || tenantsResponse.status === 401) {
          window.location.replace("/login");
          return;
        }
        const plansBody: unknown = await plansResponse.json();
        const tenantsBody: unknown = await tenantsResponse.json();
        if (!plansResponse.ok) {
          const message =
            plansBody &&
            typeof plansBody === "object" &&
            "message" in plansBody &&
            typeof plansBody.message === "string"
              ? plansBody.message
              : "Platform plans are unavailable.";
          throw new Error(message);
        }
        const plans = parsePlatformPlanList(plansBody);
        setPlanCatalog(plans);
        setDirectoryRows(plans.map(planDirectoryRow));
        if (tenantsResponse.ok) {
          setPlanTenants(
            parsePlatformTenantList(tenantsBody).map((tenant) => ({
              id: tenant.id,
              name: tenant.name,
              slug: tenant.slug,
              plan: tenant.planName,
            })),
          );
        } else {
          setPlanTenants([]);
        }
        setDirectoryState("ready");
        return;
      }
      const endpoint = isUsage
        ? "/api/platform/usage"
        : isProvisioning
          ? "/api/platform/provisioning"
          : isIdentities
            ? "/api/platform/identities"
            : isSubscriptions
              ? "/api/platform/subscriptions"
              : isBilling
                ? "/api/platform/invoices"
                : isPayments
                  ? "/api/platform/payments"
                  : "/api/platform/tenants";
      const [response, tenantsResponse] = await Promise.all([
        fetch(endpoint, { cache: "no-store" }),
        isBilling || isPayments || isUsage
          ? fetch("/api/platform/tenants", { cache: "no-store" })
          : Promise.resolve(null),
      ]);
      if (response.status === 401 || tenantsResponse?.status === 401) {
        window.location.replace("/login");
        return;
      }
      const body: unknown = await response.json();
      if (isBilling || isPayments || isUsage) {
        if (tenantsResponse?.ok) {
          const tenantsBody: unknown = await tenantsResponse.json();
          setBillingTenants(
            parsePlatformTenantList(tenantsBody).map((tenant) => ({
              id: tenant.id,
              name: tenant.name,
              slug: tenant.slug,
              tenantCode: tenant.tenantCode,
              subscriptionCode: tenant.subscriptionCode,
              plan: tenant.planName,
            })),
          );
        } else {
          setBillingTenants([]);
        }
      }
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "message" in body && typeof body.message === "string"
            ? body.message
            : isUsage
              ? "Tenant usage is unavailable."
              : isProvisioning
                ? "Provisioning jobs are unavailable."
                : isIdentities
                  ? "Identity directory is unavailable."
                  : isSubscriptions
                    ? "Subscription records are unavailable."
                    : isBilling
                      ? "Invoice records are unavailable."
                      : isPayments
                        ? "Payment records are unavailable."
                        : "Company records are unavailable.";
        throw new Error(message);
      }
      setDirectoryRows(
        isUsage
          ? parsePlatformUsageList(body).map(usageDirectoryRow)
          : isProvisioning
            ? parsePlatformProvisioningList(body).map(provisioningDirectoryRow)
            : isIdentities
              ? parsePlatformIdentityList(body).map(identityDirectoryRow)
              : isSubscriptions
                ? parsePlatformSubscriptionList(body).map(subscriptionDirectoryRow)
                : isBilling
                  ? parsePlatformInvoiceList(body).map(invoiceDirectoryRow)
                  : isPayments
                    ? parsePlatformPaymentList(body).map(paymentDirectoryRow)
                    : parsePlatformTenantList(body).map(tenantDirectoryRow),
      );
      setDirectoryState("ready");
    } catch (error) {
      if (!showLoading) return;
      setDirectoryRows([]);
      setPlanCatalog([]);
      setPlanTenants([]);
      setBillingTenants([]);
      setBackupSummary(null);
      setTicketRecords([]);
      setTicketTenants([]);
      setAnnouncementRecords([]);
      setAnnouncementTenants([]);
      setAnnouncementPlans([]);
      setAdministratorRecords([]);
      setAdministratorRoles([]);
      setAdministratorViewer({ id: null, role: null, canWrite: false, canManageAdministrators: false });
      setDirectoryState("error");
      setDirectoryError(
        error instanceof Error
          ? error.message
          : isAudit
            ? "Audit logs are unavailable."
            : isAdministrators
            ? "Administrators are unavailable."
            : isAnnouncements
            ? "Announcements are unavailable."
            : isTickets
            ? "Support tickets are unavailable."
            : isBackups
            ? "Backup and recovery records are unavailable."
            : isHealth
            ? "Platform health is unavailable."
            : isUsage
            ? "Tenant usage is unavailable."
            : isProvisioning
              ? "Provisioning jobs are unavailable."
              : isIdentities
                ? "Identity directory is unavailable."
                : isPlans
                  ? "Platform plans are unavailable."
                  : isSubscriptions
                    ? "Subscription records are unavailable."
                    : isBilling
                      ? "Invoice records are unavailable."
                      : isPayments
                        ? "Payment records are unavailable."
                        : "Company records are unavailable.",
      );
    }
  };

  useEffect(() => {
    if (!usesLiveDirectory) return;
    void loadDirectory();
  }, [usesLiveDirectory, isHealth, isBackups, isTickets, isAnnouncements, isAdministrators, isAudit, isUsage, isProvisioning, isIdentities, isPlans, isSubscriptions, isBilling, isPayments]);

  useEffect(() => {
    if (!isAudit || directoryState !== "ready") return;
    const timer = window.setInterval(() => {
      void loadDirectory(false);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [isAudit, directoryState]);

  useEffect(() => {
    if (!isUsage || directoryState !== "ready") return;
    const timer = window.setInterval(() => {
      void loadDirectory(false);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [isUsage, directoryState]);

  useEffect(() => {
    if ((!isHealth && !isBackups) || directoryState !== "ready") return;
    const timer = window.setInterval(() => {
      void loadDirectory(false);
    }, 30000);
    return () => window.clearInterval(timer);
  }, [isHealth, isBackups, directoryState]);

  useEffect(() => {
    if (!usesLiveDirectory || isModules || directoryState !== "ready") return;
    const liveSection = { ...baseSection, rows: directoryRows };
    const parsed = readSectionUrl(schema, liveSection);
    setQuickFilters((current) => {
      const hasApplied = Object.values(current).some(Boolean);
      if (!hasApplied && Object.keys(parsed.quick).length) return parsed.quick;
      return Object.fromEntries(
        Object.entries(current).filter(([key, value]) => {
          if (!value) return true;
          const field = schema.fields.find((item) => item.key === key);
          return Boolean(field && quickOptions(directoryRows, field).includes(value));
        }),
      );
    });
  }, [usesLiveDirectory, isModules, directoryState, directoryRows, baseSection, schema]);

  useEffect(() => {
    if (!isProvisioning) return;
    const onRefresh = () => {
      void loadDirectory();
    };
    window.addEventListener("crms-admin-refresh-provisioning", onRefresh);
    return () => window.removeEventListener("crms-admin-refresh-provisioning", onRefresh);
  }, [isProvisioning]);

  const createPlatformBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const response = await fetch("/api/platform/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "On-demand platform backup" }),
      });
      const body: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "message" in body && typeof body.message === "string"
            ? body.message
            : "The backup could not be created.";
        throw new Error(message);
      }
      setToast("Platform backup created from live records.");
      await loadDirectory(false);
    } catch (error) {
      setToast(error instanceof Error ? error.message : "The backup could not be created.");
    } finally {
      setBackupBusy(false);
    }
  };

  const saveBackupPolicy = async (next: PlatformBackupPolicy) => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const response = await fetch("/api/platform/backups/policy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const body: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "message" in body && typeof body.message === "string"
            ? body.message
            : "Backup policy could not be saved.";
        throw new Error(message);
      }
      setToast("Backup policy saved.");
      await loadDirectory(false);
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Backup policy could not be saved.");
    } finally {
      setBackupBusy(false);
    }
  };

  const runBackupAction = async (id: string, action: "verify" | "download" | "drill" | "restore") => {
    setRowMenuId(null);
    if (action === "download") {
      try {
        const response = await fetch(`/api/platform/backups/${encodeURIComponent(id)}/download`, {
          cache: "no-store",
        });
        if (!response.ok) {
          const body: unknown = await response.json().catch(() => ({}));
          const message =
            body && typeof body === "object" && "message" in body && typeof body.message === "string"
              ? body.message
              : "The backup snapshot could not be downloaded.";
          throw new Error(message);
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${id}.json`;
        link.click();
        URL.revokeObjectURL(url);
        setToast("Backup snapshot downloaded.");
      } catch (error) {
        setToast(error instanceof Error ? error.message : "The backup snapshot could not be downloaded.");
      }
      return;
    }
    if (action === "restore") {
      setRestoreRequestId(id);
      setRestoreConfirmation("");
      return;
    }
    setBackupBusy(true);
    try {
      const response = await fetch(
        `/api/platform/backups/${encodeURIComponent(id)}/${action === "verify" ? "verify" : "restore"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(action === "drill" ? { mode: "drill" } : {}),
        },
      );
      const body: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "message" in body && typeof body.message === "string"
            ? body.message
            : action === "verify"
              ? "Backup verification failed."
              : "The restore drill could not run.";
        throw new Error(message);
      }
      const message =
        body && typeof body === "object" && "message" in body && typeof body.message === "string"
          ? body.message
          : action === "verify"
            ? "Backup verification finished."
            : "Restore drill finished. Production data was not changed.";
      setToast(message);
      await loadDirectory(false);
    } catch (error) {
      setToast(error instanceof Error ? error.message : "The recovery action could not finish.");
    } finally {
      setBackupBusy(false);
    }
  };

  const submitRestoreRequest = async () => {
    if (!restoreRequestId) return;
    setBackupBusy(true);
    try {
      const response = await fetch(`/api/platform/backups/${encodeURIComponent(restoreRequestId)}/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "request", confirmation: restoreConfirmation }),
      });
      const body: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "message" in body && typeof body.message === "string"
            ? body.message
            : "The restore request could not be recorded.";
        throw new Error(message);
      }
      const message =
        body && typeof body === "object" && "message" in body && typeof body.message === "string"
          ? body.message
          : "Production restore is blocked. The request was recorded.";
      setToast(message);
      setRestoreRequestId(null);
      setRestoreConfirmation("");
      await loadDirectory(false);
    } catch (error) {
      setToast(error instanceof Error ? error.message : "The restore request could not be recorded.");
    } finally {
      setBackupBusy(false);
    }
  };

  const activeColumns = visible.length
    ? section.columns.filter((column) => visible.includes(column.key))
    : section.columns;
  currentState.current = {
    query: tableQuery,
    quick: quickFilters,
    groups,
    sort,
    visible,
    pageSize,
    page,
  };

  useEffect(() => {
    const restoreUrl = () => {
      const parsed = readSectionUrl(schema, baseSection);
      setTableQuery(parsed.query);
      setAppliedQuery(parsed.query);
      setQuickFilters(parsed.quick);
      setGroups(parsed.groups);
      setSort(parsed.sort);
      setVisible(parsed.visible);
      setPageSize(parsed.pageSize);
      setPage(parsed.page);
      currentState.current = {
        query: parsed.query,
        quick: parsed.quick,
        groups: parsed.groups,
        sort: parsed.sort,
        visible: parsed.visible,
        pageSize: parsed.pageSize,
        page: parsed.page,
      };
      writeSectionUrl(parsed, schema, baseSection, false);
    };
    restoreUrl();
    const onPopState = () => restoreUrl();
    window.addEventListener("popstate", onPopState);
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(parsed)) {
        const valid = parsed.flatMap((entry): SavedSectionView[] => {
          if (!entry || typeof entry !== "object") return [];
          const view = entry as Partial<SavedSectionView>;
          if (typeof view.name !== "string" || !view.name.trim() || !view.state) return [];
          const state = view.state as SectionViewState;
          const quick = Object.fromEntries(
            Object.entries(state.quick ?? {}).filter(
              ([key, value]) =>
                schema.quickFields.includes(key) &&
                typeof value === "string" &&
                schema.fields.some((field) => field.key === key && field.safeInUrl),
            ),
          );
          return [
            {
              name: view.name.slice(0, 60),
              state: {
                query: schema.queryInUrl === false ? "" : String(state.query ?? "").slice(0, 100),
                quick,
                groups: parseFilterGroups(JSON.stringify(state.groups ?? []), schema),
                sort: Array.isArray(state.sort)
                  ? state.sort
                      .filter(
                        (rule) =>
                          baseSection.columns.some((column) => column.key === rule.key) &&
                          schema.fields.some((field) => field.key === rule.key && field.safeInUrl),
                      )
                      .slice(0, 3)
                  : [],
                visible: Array.isArray(state.visible)
                  ? state.visible.filter((key) => columnKeys.includes(key))
                  : [],
                pageSize: [5, 10, 25, 50].includes(state.pageSize) ? state.pageSize : 5,
              },
            },
          ];
        });
        setSavedViews(valid);
        const storedDefault = localStorage.getItem(storageKey + ":default") ?? "";
        setDefaultView(valid.some((view) => view.name === storedDefault) ? storedDefault : "");
        if (!window.location.search && storedDefault) {
          const view = valid.find((item) => item.name === storedDefault);
          if (view) {
            setSelectedView(view.name);
            setTableQuery(view.state.query);
            setAppliedQuery(view.state.query);
            setQuickFilters(view.state.quick);
            setGroups(view.state.groups);
            setSort(view.state.sort);
            setVisible(view.state.visible);
            setPageSize(view.state.pageSize);
          }
        }
      }
    } catch (error) {
      void error;
    }
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (searchTimer.current) window.clearTimeout(searchTimer.current);
    };
  }, [schema, baseSection, storageKey, columnKeys]);

  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedQuery(tableQuery), 300);
    return () => window.clearTimeout(timer);
  }, [tableQuery]);

  const filtered = useMemo(
    () => filterRows(section.rows, schema, appliedQuery, quickFilters, groups),
    [section.rows, schema, appliedQuery, quickFilters, groups],
  );
  const sorted = useMemo(() => sortRecords(filtered, sort, schema), [filtered, sort, schema]);
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const pageRows = sorted.slice((page - 1) * pageSize, page * pageSize);
  const selectedRows = filtered.filter((row) => selectedIds.includes(row.id));
  const allPageSelected =
    pageRows.length > 0 && pageRows.every((row) => selectedIds.includes(row.id));
  const activeFilterCount =
    (tableQuery.trim() ? 1 : 0) +
    Object.values(quickFilters).filter(Boolean).length +
    flattenConditions(groups).length;
  const tenantAccessOptions = directoryRows.map((tenant) => ({
    id: tenant.id,
    name: tenant.company ?? "",
    slug: tenant.slug ?? "",
    plan: tenant.plan ?? "",
  }));

  useEffect(() => {
    if (page > pageCount) {
      const next = Math.max(1, pageCount);
      setPage(next);
      writeSectionUrl({ ...currentState.current, page: next }, schema, section, false);
    }
  }, [page, pageCount, schema, section]);

  useEffect(() => {
    setSelectedIds((current) => current.filter((id) => filtered.some((row) => row.id === id)));
  }, [filtered]);

  const updateUrl = (next: SectionViewState & { page: number }, push = true) => {
    currentState.current = next;
    writeSectionUrl(next, schema, section, push);
  };
  const addTenant = async (draft: TenantPreviewDraft) => {
    const response = await fetch("/api/platform/tenants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    const body = (await response.json()) as {
      id?: string;
      tenantCode?: string;
      message?: string;
      signInEmail?: string;
      temporaryPassword?: string;
    };
    if (!response.ok) throw new Error(body.message ?? "Unable to save the tenant administrator.");
    const assignedId =
      typeof body.tenantCode === "string" && isTenantCode(body.tenantCode)
        ? body.tenantCode.trim()
        : body.id;
    if (!body.id || !isTenantId(body.id) || !assignedId || !body.signInEmail || !body.temporaryPassword) {
      throw new Error("The tenant was saved, but the assigned tenant ID or temporary password was not returned.");
    }
    setToast("Tenant administrator saved. Share the tenant ID and temporary password once.");
    await loadDirectory();
    return { tenantId: assignedId, signInEmail: body.signInEmail, temporaryPassword: body.temporaryPassword };
  };
  const applyPreset = (id: string) => {
    const preset = (filterPresets[slug[0] ?? ""] ?? []).find((item) => item.id === id);
    if (!preset) return;
    const quick = preset.quick ?? {};
    const nextGroups = groupsForPreset(preset);
    setSelectedPreset("preset:" + id);
    setSelectedView("");
    setTableQuery("");
    setAppliedQuery("");
    setQuickFilters(quick);
    setGroups(nextGroups);
    setSort([]);
    setPage(1);
    setSelectedIds([]);
    updateUrl({ query: "", quick, groups: nextGroups, sort: [], visible, pageSize, page: 1 });
  };
  const changeQuery = (value: string) => {
    setSelectedPreset("");
    setTableQuery(value);
    setPage(1);
    currentState.current = { ...currentState.current, query: value, page: 1 };
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(
      () => writeSectionUrl(currentState.current, schema, section, true),
      350,
    );
  };
  const changeQuick = (key: string, value: string) => {
    setSelectedPreset("");
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    const next = { ...quickFilters, [key]: value };
    if (!value) delete next[key];
    const dependentFields = new Set(
      schema.fields.filter((field) => field.dependsOn === key).map((field) => field.key),
    );
    const nextGroups =
      quickFilters[key] === value
        ? groups
        : mapFilterGroups(groups, (group) => ({
            ...group,
            conditions: group.conditions.map((condition) =>
              dependentFields.has(condition.field)
                ? { ...condition, value: "", valueTo: "" }
                : condition,
            ),
          }));
    setQuickFilters(next);
    setPage(1);
    setGroups(nextGroups);
    updateUrl({ ...currentState.current, quick: next, groups: nextGroups, page: 1 });
  };
  const updateSort = (key: string, shift: boolean) => {
    const current = sort.find((rule) => rule.key === key);
    const next = !shift
      ? current
        ? [{ key, ascending: !current.ascending }]
        : [{ key, ascending: true }]
      : !current
        ? [...sort, { key, ascending: true }].slice(-3)
        : current.ascending
          ? sort.map((rule) => (rule.key === key ? { ...rule, ascending: false } : rule))
          : sort.filter((rule) => rule.key !== key);
    setSort(next);
    setPage(1);
    updateUrl({ ...currentState.current, sort: next, page: 1 });
  };
  const toggleColumn = (key: string) => {
    const now = visible.length ? visible : columnKeys;
    const next = now.includes(key) ? now.filter((value) => value !== key) : [...now, key];
    const valid = next.length ? next : [key];
    setVisible(valid);
    updateUrl({ ...currentState.current, visible: valid }, false);
  };
  const changePageSize = (value: number) => {
    setPageSize(value);
    setPage(1);
    updateUrl({ ...currentState.current, pageSize: value, page: 1 });
  };
  const clearFilters = () => {
    setSelectedPreset("");
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    setTableQuery("");
    setAppliedQuery("");
    setQuickFilters({});
    setGroups([]);
    setPage(1);
    updateUrl({ ...currentState.current, query: "", quick: {}, groups: [], page: 1 });
  };
  const exportRows = (scope: "matching" | "page" | "selected") => {
    const exportData = scope === "page" ? pageRows : scope === "selected" ? selectedRows : sorted;
    const csv = [
      activeColumns.map((column) => csvCell(column.label)).join(","),
      ...exportData.map((row) =>
        activeColumns.map((column) => csvCell(row[column.key] ?? "")).join(","),
      ),
    ].join("\n");
    const link = document.createElement("a");
    const objectUrl = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.href = objectUrl;
    link.download = slug[0] + "-metadata-" + scope + ".csv";
    link.click();
    URL.revokeObjectURL(objectUrl);
  };
  const persistViews = (next: SavedSectionView[], defaultName = defaultView) => {
    setSavedViews(next);
    setDefaultView(defaultName);
    localStorage.setItem(storageKey, JSON.stringify(next));
    localStorage.setItem(storageKey + ":default", defaultName);
  };
  const snapshot = (): SectionViewState => ({
    query: schema.queryInUrl === false ? "" : tableQuery,
    quick: Object.fromEntries(
      Object.entries(quickFilters).filter(([key]) =>
        schema.fields.some((field) => field.key === key && field.safeInUrl),
      ),
    ),
    groups: safeGroups(groups, schema),
    sort: sort.filter((rule) =>
      schema.fields.some((field) => field.key === rule.key && field.safeInUrl),
    ),
    visible,
    pageSize,
  });
  const saveAsView = () => {
    const name = window.prompt("Name this saved view")?.trim().slice(0, 60);
    if (!name) return;
    setSelectedPreset("");
    setSelectedView(name);
    persistViews([...savedViews.filter((view) => view.name !== name), { name, state: snapshot() }]);
  };
  const saveChanges = () =>
    selectedView &&
    persistViews(
      savedViews.map((view) =>
        view.name === selectedView ? { ...view, state: snapshot() } : view,
      ),
    );
  const loadView = (name: string) => {
    setSelectedPreset("");
    setSelectedView(name);
    const view = savedViews.find((item) => item.name === name);
    if (!view) return;
    setTableQuery(view.state.query);
    setAppliedQuery(view.state.query);
    setQuickFilters(view.state.quick);
    setGroups(view.state.groups);
    setSort(view.state.sort);
    setVisible(view.state.visible);
    setPageSize(view.state.pageSize);
    setPage(1);
    updateUrl({ ...view.state, page: 1 });
  };
  const renameView = () => {
    const name = window.prompt("Rename saved view", selectedView)?.trim().slice(0, 60);
    if (!name || !selectedView) return;
    const old = selectedView;
    setSelectedView(name);
    persistViews(
      savedViews.map((view) => (view.name === old ? { ...view, name } : view)),
      defaultView === old ? name : defaultView,
    );
  };
  const duplicateView = () => {
    const view = savedViews.find((item) => item.name === selectedView);
    const name = window
      .prompt("Name the duplicate view", selectedView + " copy")
      ?.trim()
      .slice(0, 60);
    if (!name || !view) return;
    setSelectedView(name);
    persistViews([...savedViews, { ...view, name }]);
  };
  const deleteView = () => {
    if (!selectedView) return;
    const nextDefault = defaultView === selectedView ? "" : defaultView;
    setSelectedView("");
    persistViews(
      savedViews.filter((view) => view.name !== selectedView),
      nextDefault,
    );
  };
  const toggleDefault = () =>
    selectedView && persistViews(savedViews, defaultView === selectedView ? "" : selectedView);
  const removeCondition = (id: string) => {
    const next = pruneEmptyGroups(
      mapFilterGroups(groups, (group) => ({
        ...group,
        conditions: group.conditions.filter((condition) => condition.id !== id),
      })),
    );
    setGroups(next);
    setPage(1);
    updateUrl({ ...currentState.current, groups: next, page: 1 });
  };

  if (isSettings) {
    return (
      <main className="page-content">
        <PageHeading
          eyebrow="ADMINISTRATION"
          title={baseSection.title}
          description={baseSection.description}
        />
        <PlatformSettingsWorkspace setToast={setToast} />
      </main>
    );
  }

  return (
    <main className="page-content">
      <PageHeading
        eyebrow={
          navigation
            .find((group) => group.items.some((item) => item.slug === slug[0]))
            ?.label.toUpperCase() ?? "PLATFORM"
        }
        title={section.title}
        action={section.primaryAction}
        actionLoading={isBackups && backupBusy}
        onAction={
          isCompanies || isSubscriptions
              ? () => setTenantDialogOpen(true)
              : isPlans
                ? () => {
                    setEditingPlan(null);
                    setPlanDialog("create");
                  }
                : isBackups
                  ? () => void createPlatformBackup()
                  : isTickets
                    ? () => setTicketDialogOpen(true)
                    : isAnnouncements
                      ? () => setAnnouncementDialogOpen(true)
                      : isAdministrators
                        ? () => {
                            if (!administratorViewer.canManageAdministrators) {
                              setToast("Only a Super Admin can invite administrators.");
                              return;
                            }
                            setAdministratorDialogOpen(true);
                          }
              : openAction
        }
      />
      {slug[0] === "modules" && (
        <TenantModuleAccessEditor
          tenants={tenantAccessOptions}
          setToast={setToast}
          onAccessChange={({ tenantId, assignment, loading }) => {
            setModulesTenantId(tenantId);
            setModulesAssignment(assignment);
            setModulesAccessLoading(loading);
          }}
        />
      )}
      {isPlans && (
        <TenantPlanAssignments tenants={planTenants} plans={planCatalog} />
      )}
      {isTickets && <TicketKpis tickets={ticketRecords} />}
      {isAnnouncements && <AnnouncementKpis announcements={announcementRecords} />}
      {isAdministrators && (
        <>
          <AdministratorKpis administrators={administratorRecords} />
          <AdministratorRoleCatalog roles={administratorRoles} />
        </>
      )}
      {isBackups && (
        <BackupRecoveryPanel
          summary={backupSummary}
          policy={backupPolicy}
          busy={backupBusy}
          onSavePolicy={(next) => void saveBackupPolicy(next)}
        />
      )}
      {(isBilling || isPayments) && (
        <TenantBillingLookup
          tenants={billingTenants}
          selectedId={selectedBillingTenantId}
          onSelect={(tenantId) => {
            setSelectedBillingTenantId(tenantId);
            setPage(1);
            setSelectedIds([]);
          }}
          section={isBilling ? "billing" : "payments"}
        />
      )}
      {isUsage && (
        <TenantUsageLookup
          tenants={billingTenants}
          selectedId={selectedBillingTenantId}
          onSelect={(tenantId) => {
            setSelectedBillingTenantId(tenantId);
            setPage(1);
            setSelectedIds([]);
          }}
        />
      )}
      <section className="panel data-panel">
        <div className="table-toolbar">
          <div className="table-toolbar-row table-toolbar-filters">
            <label className="table-search">
              <Icon name="search" size={16} />
              <input
                value={tableQuery}
                onChange={(event) => changeQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    if (searchTimer.current) window.clearTimeout(searchTimer.current);
                    updateUrl({ ...currentState.current, query: tableQuery, page: 1 });
                  }
                }}
                placeholder={
                  schema.searchFields.length
                    ? (schema.searchPlaceholder ??
                      "Search " +
                        schema.searchFields
                          .slice(0, 3)
                          .map(
                            (key) =>
                              schema.fields
                                .find((field) => field.key === key)
                                ?.label.toLowerCase() ?? key,
                          )
                          .join(", "))
                    : "Search unavailable"
                }
                aria-label={"Search " + section.title + " fields"}
                disabled={!schema.searchFields.length}
              />
              <kbd>/</kbd>
            </label>
            <div className="table-quick-filters">
            {schema.quickFields.map((key) => {
              const field = schema.fields.find((item) => item.key === key);
              return field ? (
                <select
                  key={key}
                  aria-label={"Quick filter by " + field.label}
                  value={quickFilters[key] ?? ""}
                  onChange={(event) => changeQuick(key, event.target.value)}
                >
                  <option value="">All {field.label.toLowerCase()}</option>
                  {quickOptions(section.rows, field).map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              ) : null;
            })}
            </div>
          </div>
          <div className="table-toolbar-row table-toolbar-meta">
            <div className="table-count">
              <strong>{filtered.length}</strong> matching <span>·</span> {section.rows.length}{" "}
              records
            </div>
            <div className="table-toolbar-actions">
            <div className="saved-view-controls">
              <label className="sr-only" htmlFor={"saved-views-" + slug[0]}>
                Saved views for {section.title}
              </label>
              <select
                id={"saved-views-" + slug[0]}
                value={selectedPreset || selectedView}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value.startsWith("preset:")) applyPreset(value.slice("preset:".length));
                  else loadView(value);
                }}
              >
                <option value="">Saved views & presets</option>
                {(filterPresets[slug[0] ?? ""] ?? []).length > 0 && (
                  <optgroup label="Suggested filters">
                    {(filterPresets[slug[0] ?? ""] ?? []).map((preset) => (
                      <option key={preset.id} value={"preset:" + preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </optgroup>
                )}
                {savedViews.length > 0 && (
                  <optgroup label="Personal saved views">
                    {savedViews.map((view) => (
                      <option key={view.name} value={view.name}>
                        {view.name}
                        {view.name === defaultView ? " · default" : ""}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <button className="secondary-button compact-button" onClick={saveAsView}>
                Save view
              </button>
              {selectedView && (
                <div className="saved-view-menu">
                  <button className="quiet-button" onClick={saveChanges}>
                    Save changes
                  </button>
                  <button className="quiet-button" onClick={renameView}>
                    Rename
                  </button>
                  <button className="quiet-button" onClick={duplicateView}>
                    Duplicate
                  </button>
                  <button className="quiet-button" onClick={toggleDefault}>
                    {defaultView === selectedView ? "Unset default" : "Set default"}
                  </button>
                  <button className="quiet-button danger-text" onClick={deleteView}>
                    Delete
                  </button>
                </div>
              )}
            </div>
              <span className="toolbar-divider" aria-hidden="true" />
            <div className="column-menu-wrap">
              <button
                className="secondary-button compact-button"
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    setColumnOpen(!columnOpen);
                  }}
                aria-expanded={columnOpen}
              >
                <Icon name="settings" size={15} /> Columns
              </button>
              {columnOpen && (
                <div className="column-menu">
                  <strong>Visible columns</strong>
                  {section.columns.map((column) => (
                    <label key={column.key}>
                      <input
                        type="checkbox"
                        checked={activeColumns.some((item) => item.key === column.key)}
                        onChange={() => toggleColumn(column.key)}
                      />
                      {column.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
              <div className="column-menu-wrap">
            <button
                  className="secondary-button compact-button"
                  type="button"
                  onClick={() => {
                    setColumnOpen(false);
                    setExportOpen(!exportOpen);
                  }}
                  aria-expanded={exportOpen}
                >
                  <Icon name="download" size={15} /> Export
            </button>
                {exportOpen && (
                  <div className="column-menu export-menu" role="menu">
                    <strong>Export records</strong>
            <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        exportRows("matching");
                        setExportOpen(false);
                      }}
                    >
                      Export matching ({filtered.length})
            </button>
            <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        exportRows("page");
                        setExportOpen(false);
                      }}
                    >
                      Export this page
                    </button>
                    {!hideRowSelection && (
                      <button
                        type="button"
                        role="menuitem"
              disabled={!selectedRows.length}
                        onClick={() => {
                          exportRows("selected");
                          setExportOpen(false);
                        }}
            >
              Export selected ({selectedRows.length})
            </button>
                    )}
                  </div>
                )}
              </div>
              {isLiveTable && (
                <button
                  className="icon-button"
                  type="button"
                  aria-label={
                    directoryState === "loading" ? "Refreshing records" : "Refresh records"
                  }
                  aria-busy={directoryState === "loading"}
                  disabled={directoryState === "loading"}
                  title="Refresh"
                  onClick={() => void loadDirectory()}
                >
                  <Icon
                    name="refresh"
                    size={15}
                    {...(directoryState === "loading"
                      ? { className: "button-icon-spin" }
                      : {})}
                  />
                </button>
              )}
            </div>
          </div>
        </div>
        {(tableQuery ||
          Object.values(quickFilters).some(Boolean) ||
          flattenConditions(groups).length > 0) && (
          <div className="filter-chip-row" aria-label="Applied filters">
            {tableQuery && (
              <button className="filter-chip" onClick={() => changeQuery("")}>
                Search: {tableQuery}
                <span aria-hidden="true">×</span>
              </button>
            )}
            {Object.entries(quickFilters)
              .filter(([, value]) => value)
              .map(([key, value]) => (
                <button className="filter-chip" key={key} onClick={() => changeQuick(key, "")}>
                  {schema.fields.find((field) => field.key === key)?.label}: {value}
                  <span aria-hidden="true">×</span>
                </button>
              ))}
            {flattenConditions(groups).map((condition) => (
              <button
                className="filter-chip"
                key={condition.id}
                onClick={() => removeCondition(condition.id)}
              >
                {schema.fields.find((field) => field.key === condition.field)?.label}:{" "}
                {condition.operator.replaceAll("_", " ")} {condition.value}
                {condition.valueTo ? " – " + condition.valueTo : ""}
                <span aria-hidden="true">×</span>
              </button>
            ))}
            <button className="quiet-button" onClick={clearFilters}>
              Clear all
            </button>
          </div>
        )}
        {pageRows.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  {!hideRowSelection && (
                  <th className="selection-col">
                    <input
                      type="checkbox"
                      aria-label="Select all rows on this page"
                      checked={allPageSelected}
                      onChange={(event) =>
                        setSelectedIds((current) =>
                          event.target.checked
                            ? [...new Set([...current, ...pageRows.map((row) => row.id)])]
                            : current.filter((id) => !pageRows.some((row) => row.id === id)),
                        )
                      }
                    />
                  </th>
                  )}
                  {activeColumns.map((column) => {
                    const rule = sort.find((item) => item.key === column.key);
                    const index = sort.findIndex((item) => item.key === column.key);
                    return (
                      <th key={column.key}>
                        <button
                          title="Shift-click to add a secondary sort"
                          onClick={(event) => updateSort(column.key, event.shiftKey)}
                        >
                          {column.label}
                          <span>
                            {rule
                              ? (rule.ascending ? "↑" : "↓") + (sort.length > 1 ? index + 1 : "")
                              : "↕"}
                          </span>
                        </button>
                      </th>
                    );
                  })}
                  {!isModules && <th className="action-col">Action</th>}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr
                    key={row.id}
                    onDoubleClick={() => setDrawer(row)}
                  >
                    {!hideRowSelection && (
                    <td className="selection-col">
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.id}`}
                        checked={selectedIds.includes(row.id)}
                        onChange={(event) =>
                          setSelectedIds((current) =>
                            event.target.checked
                              ? [...new Set([...current, row.id])]
                              : current.filter((id) => id !== row.id),
                          )
                        }
                      />
                    </td>
                    )}
                    {activeColumns.map((column, index) => (
                      <td
                        key={column.key}
                        className={
                          isModules && column.key === "description"
                            ? "module-pages-cell"
                            : (isHealth || isBackups) && column.key === "issue"
                              ? "health-issue-cell"
                              : undefined
                        }
                      >
                        {index === 0 ? (
                          <button
                            className="record-link"
                            onClick={() => setDrawer(row)}
                          >
                            {row[column.key] || "—"}
                            <Icon name="arrow" size={12} />
                          </button>
                        ) : isModules && column.key === "description" ? (
                          row.description ? (
                            <ul className="module-page-list">
                              {row.description
                                .split("\n")
                                .map((page) => page.trim())
                                .filter(Boolean)
                                .map((page) => (
                                  <li key={page}>{page}</li>
                                ))}
                            </ul>
                          ) : (
                            <span className="muted">—</span>
                          )
                        ) : column.key.toLowerCase().includes("status") ||
                          [
                            "state",
                            "verification",
                            "availability",
                            "alert",
                            "mfa",
                            "health",
                            "capability",
                            "severity",
                            "recovery",
                            "priority",
                          ].includes(column.key) ? (
                          <Badge>{row[column.key] || "—"}</Badge>
                        ) : (
                          row[column.key] || <span className="muted">—</span>
                        )}
                      </td>
                    ))}
                    {!isModules && (
                      <td className="action-col">
                        {isBilling ? (
                          <div className="invoice-action-cell">
                            <InvoiceRowActions
                              invoiceNumber={row.number ?? row.id}
                              onView={(invoiceNumber) => void invoiceActions.openViewer(invoiceNumber)}
                              onDownload={(invoiceNumber) => void invoiceActions.download(invoiceNumber)}
                              onSend={(invoiceNumber) => void invoiceActions.openViewer(invoiceNumber)}
                            />
                            <RowActionsMenu
                              row={row}
                              open={rowMenuId === row.id}
                              onOpenChange={(next) => {
                                setColumnOpen(false);
                                setExportOpen(false);
                                setRowMenuId(next ? row.id : null);
                              }}
                              onViewDetails={() => {
                                setRowMenuId(null);
                                setDrawer(row);
                              }}
                              setToast={setToast}
                            />
                          </div>
                        ) : (
                        <RowActionsMenu
                          row={row}
                          open={rowMenuId === row.id}
                          onOpenChange={(next) => {
                            setColumnOpen(false);
                            setExportOpen(false);
                            setRowMenuId(next ? row.id : null);
                          }}
                          onViewDetails={() => {
                            setRowMenuId(null);
                            setDrawer(row);
                          }}
                          onRetrySuccess={() => {
                            setRowMenuId(null);
                            setToast("Provisioning job refreshed.");
                            void loadDirectory();
                          }}
                          {...(isPlans
                            ? {
                                onEditPlan: () => {
                                  setRowMenuId(null);
                                  setEditingPlan(row);
                                  setPlanDialog("edit");
                                },
                                onDeletePlan: () => {
                                  setRowMenuId(null);
                                  setPlanDeleteRow(row);
                                },
                              }
                            : {})}
                          {...(isBackups && row.hasArtifact === "yes"
                            ? {
                                onVerifyBackup: () => void runBackupAction(row.id, "verify"),
                                onDownloadBackup: () => void runBackupAction(row.id, "download"),
                                onRestoreDrill: () => void runBackupAction(row.id, "drill"),
                                onRequestRestore: () => void runBackupAction(row.id, "restore"),
                              }
                            : {})}
                          setToast={setToast}
                        />
                        )}
                    </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <span>
              <Icon name="search" size={20} />
            </span>
            <strong>
              {isModules
                ? !modulesTenantId
                  ? "Select a tenant"
                  : modulesAccessLoading
                    ? "Loading module access"
                    : activeFilterCount
                      ? "No matching records"
                      : "No modules granted"
                : isLiveTable &&
                    (directoryState === "loading" || directoryState === "idle")
                  ? isAudit
                    ? "Loading audit logs"
                    : isAdministrators
                    ? "Loading administrators"
                    : isAnnouncements
                    ? "Loading announcements"
                    : isTickets
                    ? "Loading support tickets"
                    : isBackups
                    ? "Loading backup and recovery"
                    : isHealth
                    ? "Loading system health"
                    : isUsage
                    ? "Loading usage"
                    : isProvisioning
                      ? "Loading provisioning jobs"
                      : isIdentities
                        ? "Loading identities"
                        : isPlans
                          ? "Loading plans"
                          : isSubscriptions
                            ? "Loading subscriptions"
                            : isBilling
                              ? "Loading invoices"
                              : isPayments
                                ? "Loading payments"
                                : "Loading companies"
                  : isLiveTable &&
                      directoryState === "error"
                    ? isAudit
                      ? "Audit logs unavailable"
                      : isAdministrators
                      ? "Administrators unavailable"
                      : isAnnouncements
                      ? "Announcements unavailable"
                      : isTickets
                      ? "Support tickets unavailable"
                      : isBackups
                      ? "Backup and recovery unavailable"
                      : isHealth
                      ? "System health unavailable"
                      : isUsage
                      ? "Usage records unavailable"
                      : isProvisioning
                        ? "Provisioning jobs unavailable"
                        : isIdentities
                          ? "Identity directory unavailable"
                          : isPlans
                            ? "Plan catalog unavailable"
                            : isSubscriptions
                              ? "Subscriptions unavailable"
                              : isBilling
                                ? "Invoices unavailable"
                                : isPayments
                                  ? "Payments unavailable"
                                  : "Company records unavailable"
                    : isLiveTable &&
                        !section.rows.length
                      ? isAudit
                        ? "No audit events yet"
                        : isAdministrators
                        ? "No administrators yet"
                        : isAnnouncements
                        ? "No announcements yet"
                        : isTickets
                        ? "No support tickets yet"
                        : isBackups
                        ? "No backup records yet"
                        : isHealth
                        ? "No health checks yet"
                        : isUsage
                        ? "No usage records yet"
                        : isProvisioning
                          ? "No provisioning jobs yet"
                          : isIdentities
                            ? "No identities yet"
                            : isPlans
                              ? "No plans yet"
                              : isSubscriptions
                                ? "No subscriptions yet"
                                : isBilling
                                  ? "No invoices yet"
                                  : isPayments
                                    ? "No payments yet"
                                    : "No companies yet"
                      : !activeFilterCount
                        ? "Live data not connected"
                        : "No matching records"}
            </strong>
            <p>
              {isModules
                ? !modulesTenantId
                  ? "Choose a company above to list the modules and workspace pages granted to that tenant."
                  : modulesAccessLoading
                    ? "Reading module entitlements for the selected company from the platform database."
                    : activeFilterCount
                      ? activeFilterCount +
                        " filter" +
                        (activeFilterCount === 1 ? " is" : "s are") +
                        " applied. Adjust or clear the filters."
                      : "This company has no granted modules to display."
                : isLiveTable &&
                    (directoryState === "loading" || directoryState === "idle")
                  ? isAudit
                    ? "Reading recorded platform events from the platform database."
                    : isAdministrators
                    ? "Reading platform administrators from the platform database."
                    : isAnnouncements
                    ? "Reading platform announcements from the platform database."
                    : isTickets
                    ? "Reading the live support ticket queue from the platform database."
                    : isBackups
                    ? "Reading live recovery scopes, stored backup jobs, and the current retention policy."
                    : isHealth
                    ? "Checking live Super Admin APIs, tenant APIs, the database, Auth, storage, email, and usage jobs."
                    : isUsage
                    ? "Reading metered storage, email, and API totals from the platform database."
                    : isProvisioning
                      ? "Reading company setup jobs from the platform database."
                      : isIdentities
                        ? "Reading tenant administrator login identities from the platform database."
                        : isPlans
                          ? "Reading commercial plans from the platform database."
                          : isSubscriptions
                            ? "Reading company subscription amounts, plans, and renewal dates from the platform database."
                            : isBilling
                              ? "Reading live platform invoices generated from tenant and subscription details."
                              : isPayments
                                ? "Reading live platform settlement records generated from subscription invoices."
                                : "Reading tenant records from the platform database."
                  : isLiveTable &&
                      directoryState === "error"
                    ? directoryError
                    : isLiveTable &&
                        !section.rows.length
                      ? isAudit
                        ? "Recorded events appear here after companies, operators, or platform actions write an audit entry."
                        : isAdministrators
                        ? "Invite a platform administrator to add the first operator. Tenant employees stay in the Identity Directory."
                        : isAnnouncements
                        ? "Compose an announcement to save the first platform notice. Publishing stores the record; email delivery is not connected."
                        : isTickets
                        ? "Create a ticket to record the first company request. Tickets are stored for that company only."
                        : isBackups
                        ? "Recovery scopes appear after the backup API returns live platform reads."
                        : isHealth
                        ? "Health checks appear after the platform status API returns live results."
                        : isUsage
                        ? "Usage appears after companies are created and metering is connected."
                        : isProvisioning
                          ? "Create a tenant to generate registration and administrator setup jobs."
                          : isIdentities
                            ? "Create a tenant to add the first administrator identity to this directory."
                            : isPlans
                              ? "Create a plan to add the first commercial offering to this catalog."
                              : isSubscriptions
                                ? "Create a company to start the first platform subscription."
                                : isBilling
                                  ? "Create a company to generate the first platform subscription invoice."
                                  : isPayments
                                    ? "Create a company to generate the first platform subscription settlement record."
                                    : "Create a tenant to add the first company to this directory."
                      : activeFilterCount
                ? activeFilterCount +
                  " filter" +
                  (activeFilterCount === 1 ? " is" : "s are") +
                  " applied. Adjust or clear the filters."
                : "Records will appear when this section is connected."}
            </p>
            {isLiveTable &&
            directoryState === "error" ? (
              <button className="quiet-button" onClick={() => void loadDirectory()}>
                Try again
              </button>
            ) : activeFilterCount > 0 ? (
              <button className="quiet-button" onClick={clearFilters}>
                Clear all filters
              </button>
            ) : null}
          </div>
        )}
        <div className="table-footer">
          <span>
            Showing {filtered.length ? (page - 1) * pageSize + 1 : 0}–
            {Math.min(page * pageSize, sorted.length)} of {sorted.length}
            <button
              className="quiet-button reset-sort"
              disabled={!sort.length}
              onClick={() => {
                setSort([]);
                updateUrl({ ...currentState.current, sort: [] });
              }}
            >
              Clear sorting
            </button>
          </span>
          <div className="pagination-controls">
            <label>
              <span>Rows</span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(event) => changePageSize(Number(event.target.value))}
              >
                {[5, 10, 25, 50].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={page <= 1}
              onClick={() => {
                const next = page - 1;
                setPage(next);
                updateUrl({ ...currentState.current, page: next }, false);
              }}
            >
              Previous
            </button>
            <span>
              Page {page} of {pageCount}
            </span>
            <button
              disabled={page >= pageCount}
              onClick={() => {
                const next = page + 1;
                setPage(next);
                updateUrl({ ...currentState.current, page: next }, false);
              }}
            >
              Next
            </button>
          </div>
        </div>
      </section>
      {slug[0] === "audit" && (
        <div className="muted-note read-only-note">
          <Icon name="shield" size={15} /> Audit history is read-only. Event records cannot be
          edited or deleted.
        </div>
      )}
      {restoreRequestId && (
        <div className="overlay dialog-overlay" role="presentation">
          <section className="action-dialog" role="dialog" aria-modal="true" aria-labelledby="restore-request-title">
            <h2 id="restore-request-title">Request production restore</h2>
            <p>
              Production restore stays blocked until a reviewed restore window is approved. Type RESTORE to record the request. This does not write production data.
            </p>
            <label>
              Confirmation
              <input
                value={restoreConfirmation}
                onChange={(event) => setRestoreConfirmation(event.target.value)}
                autoComplete="off"
              />
            </label>
            <div className="dialog-foot">
              <button
                className="quiet-button"
                type="button"
                onClick={() => {
                  setRestoreRequestId(null);
                  setRestoreConfirmation("");
                }}
              >
                Cancel
              </button>
              <button
                className="primary-button"
                type="button"
                disabled={backupBusy || restoreConfirmation !== "RESTORE"}
                onClick={() => void submitRestoreRequest()}
              >
                Record restore request
              </button>
            </div>
          </section>
        </div>
      )}
      {ticketDialogOpen && (
        <TicketCreateDialog
          tenants={ticketTenants}
          onClose={() => setTicketDialogOpen(false)}
          onCreated={(ticketId) => {
            setTicketDialogOpen(false);
            setToast(`Ticket ${ticketId} created.`);
            router.push(`/super-admin/tickets/${encodeURIComponent(ticketId)}`);
          }}
        />
      )}
      {administratorDialogOpen && (
        <AdministratorInviteDialog
          onClose={() => setAdministratorDialogOpen(false)}
          onCreated={(result) => {
            setAdministratorDialogOpen(false);
            setToast(`Administrator ${result.id} invited. Share the temporary password once.`);
            void loadDirectory();
            router.push(`/super-admin/administrators/${encodeURIComponent(result.id)}`);
          }}
        />
      )}
      {announcementDialogOpen && (
        <AnnouncementComposeDialog
          tenants={announcementTenants}
          plans={announcementPlans}
          onClose={() => setAnnouncementDialogOpen(false)}
          onCreated={(announcementId) => {
            setAnnouncementDialogOpen(false);
            setToast(`Announcement ${announcementId} saved.`);
            router.push(`/super-admin/announcements/${encodeURIComponent(announcementId)}`);
          }}
        />
      )}
      {tenantDialogOpen && (
        <CreateTenantDialog
          onClose={() => setTenantDialogOpen(false)}
          onSave={addTenant}
        />
      )}
      {planDialog && (
        <PlanEditorDialog
          mode={planDialog}
          initial={planDialog === "edit" ? editingPlan : null}
          onClose={() => {
            setPlanDialog(null);
            setEditingPlan(null);
          }}
          onSaved={() => {
            setToast(planDialog === "create" ? "Plan created." : "Plan updated.");
            void loadDirectory();
          }}
        />
      )}
      {planDeleteRow && (
        <DeletePlanDialog
          plan={planDeleteRow}
          onClose={() => setPlanDeleteRow(null)}
          onDeleted={() => {
            setToast("Plan deleted.");
            void loadDirectory();
          }}
        />
      )}
      {invoiceActions.viewer && (
        <InvoiceViewerDialog
          invoiceNumber={invoiceActions.viewer.number}
          html={invoiceActions.viewer.html}
          email={invoiceActions.viewer.email}
          sending={invoiceActions.sending}
          error={invoiceActions.error}
          onEmailChange={(value) =>
            invoiceActions.setViewer((current) => (current ? { ...current, email: value } : current))
          }
          onSend={() => void invoiceActions.send()}
          onDownload={() => void invoiceActions.download(invoiceActions.viewer?.number ?? "")}
          onClose={() => invoiceActions.setViewer(null)}
        />
      )}
    </main>
  );
}

function TenantModuleAccessEditor({
  tenants,
  setToast,
  onAccessChange,
}: {
  tenants: Array<{ id: string; name: string; slug: string; plan: string }>;
  setToast: (message: string) => void;
  onAccessChange?: (state: {
    tenantId: string;
    assignment: TenantModuleAccessAssignment | null;
    loading: boolean;
  }) => void;
}) {
  const [tenantId, setTenantId] = useState("");
  const [draft, setDraft] = useState<TenantModuleAccessAssignment | null>(null);
  const [savedDraft, setSavedDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const selectedTenant = tenants.find((tenant) => tenant.id === tenantId) ?? null;
  const serializedDraft = draft ? JSON.stringify(draft) : "";
  const dirty = Boolean(tenantId && serializedDraft !== savedDraft);
  const onAccessChangeRef = useRef(onAccessChange);
  onAccessChangeRef.current = onAccessChange;

  useEffect(() => {
    onAccessChangeRef.current?.({ tenantId, assignment: draft, loading });
  }, [tenantId, draft, loading]);

  useEffect(() => {
    if (!tenantId) {
      setDraft(null);
      setSavedDraft("");
      setError("");
      setLoading(false);
      return;
    }
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setDraft(null);
      setSavedDraft("");
      setError("");
      try {
        const response = await fetch(`/api/platform/tenants/${tenantId}/entitlements`, {
          cache: "no-store",
        });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        const assignment = readEntitlementAssignment(body);
        if (!response.ok || !assignment) {
          throw new Error(entitlementMessage(body, "Company entitlements are unavailable."));
        }
        if (cancelled) return;
    setDraft(assignment);
    setSavedDraft(JSON.stringify(assignment));
      } catch (loadError: unknown) {
        if (cancelled) return;
        const fallback = liveTenantDefaultAssignment();
        setDraft(fallback);
        setSavedDraft(JSON.stringify(fallback));
        setError(
          loadError instanceof Error ? loadError.message : "Company entitlements are unavailable.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [tenantId]);

  const updateModule = (module: TenantWorkspaceModule, enabled: boolean) => {
    setDraft((current) => {
      if (!current) return current;
      const moduleIds = new Set(current.moduleIds);
      const featurePaths = new Set(current.featurePaths);
      if (enabled) {
        moduleIds.add(module.id);
        module.features.forEach((feature) => featurePaths.add(feature.path));
      } else {
        moduleIds.delete(module.id);
        module.features.forEach((feature) => featurePaths.delete(feature.path));
      }
      moduleIds.add("dashboard");
      moduleIds.add("profile");
      featurePaths.add("/dashboard");
      featurePaths.add("/settings/profile");
      featurePaths.add("/support");
      featurePaths.add("/complaints");
      return { moduleIds: [...moduleIds], featurePaths: [...featurePaths] };
    });
  };

  const updateFeature = (module: TenantWorkspaceModule, path: string, enabled: boolean) => {
    setDraft((current) => {
      if (!current || !current.moduleIds.includes(module.id)) return current;
      const featurePaths = new Set(current.featurePaths);
      if (enabled) featurePaths.add(path);
      else featurePaths.delete(path);
      featurePaths.add("/dashboard");
      featurePaths.add("/settings/profile");
      featurePaths.add("/support");
      featurePaths.add("/complaints");
      return { ...current, featurePaths: [...featurePaths] };
    });
  };

  const save = async () => {
    if (!tenantId || !selectedTenant || !draft) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/platform/tenants/${tenantId}/entitlements`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleIds: draft.moduleIds, featurePaths: draft.featurePaths }),
      });
      const body: unknown = await response.json();
      const assignment = readEntitlementAssignment(body);
      if (!response.ok || !assignment) {
        throw new Error(entitlementMessage(body, "Unable to save company entitlements."));
      }
      saveTenantModuleAssignment(selectedTenant.slug, assignment);
      setDraft(assignment);
      setSavedDraft(JSON.stringify(assignment));
    setToast("Tenant module access saved. The matching open workspace updates within a second.");
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save company entitlements.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel tenant-module-access" aria-labelledby="tenant-module-access-title">
      <div className="tenant-module-access-heading">
        <div>
          <h2 id="tenant-module-access-title">Tenant module access</h2>
          <p>
            Select a company, then choose the modules and workspace pages it can use. Grants load
            from and save to the platform entitlements API for that tenant.
          </p>
        </div>
        <div className="tenant-module-access-actions">
          {dirty && draft && (
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                setDraft(JSON.parse(savedDraft) as TenantModuleAccessAssignment);
                setError("");
              }}
            >
              Discard changes
            </button>
          )}
          <button
            className="primary-button"
            type="button"
            onClick={() => void save()}
            disabled={!dirty || saving || loading}
            aria-busy={saving || undefined}
          >
            {saving ? "Saving" : "Save access"}
          </button>
        </div>
      </div>
      <label
        className="field-label tenant-module-tenant-select"
        htmlFor="tenant-module-access-select"
      >
        Tenant
        <select
          id="tenant-module-access-select"
          value={tenantId}
          disabled={dirty || loading}
          onChange={(event) => setTenantId(event.target.value)}
        >
          <option value="">Select a tenant</option>
          {tenants.map((tenant) => (
            <option key={tenant.id} value={tenant.id}>
              {tenant.name} · {tenant.plan}
            </option>
          ))}
        </select>
      </label>
      {!tenantId ? (
        <p className="tenant-module-empty">Choose a tenant to review its current module access.</p>
      ) : loading || !draft ? (
        <p className="tenant-module-empty">Loading module access for this company.</p>
      ) : (
        <>
          <div className="tenant-module-grid">
            {tenantWorkspaceModules.map((module) => {
              const moduleEnabled = draft.moduleIds.includes(module.id);
              const selectedCount = module.features.filter((feature) =>
                draft.featurePaths.includes(feature.path),
              ).length;
              const locked = module.id === "dashboard" || module.id === "profile";
              return (
                <fieldset className="tenant-module-card" key={module.id}>
                  <legend>
                    <label>
                      <input
                        type="checkbox"
                        checked={moduleEnabled}
                        disabled={locked}
                        onChange={(event) => updateModule(module, event.target.checked)}
                      />
                      <span>{module.label}</span>
                    </label>
                    <small>
                      {selectedCount}/{module.features.length} pages
                    </small>
                  </legend>
                  <div className="tenant-module-features">
                    {module.features.map((feature) => (
                      <label key={feature.path}>
                        <input
                          type="checkbox"
                          checked={draft.featurePaths.includes(feature.path)}
                          disabled={
                            !moduleEnabled ||
                            feature.path === "/dashboard" ||
                            feature.path === "/settings/profile" ||
                            feature.path === "/support" ||
                            feature.path === "/complaints"
                          }
                          onChange={(event) =>
                            updateFeature(module, feature.path, event.target.checked)
                          }
                        />
                        <span>{feature.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </div>
          <p className="tenant-module-access-footnote">
            Dashboard and My profile stay available. Saved changes apply only to the selected
            company.
          </p>
        </>
      )}
      {error && (
        <p className="setting-form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function readEntitlementAssignment(value: unknown): TenantModuleAccessAssignment | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as { moduleIds?: unknown; featurePaths?: unknown };
  return parseTenantModuleAccess(
    JSON.stringify({ moduleIds: record.moduleIds, featurePaths: record.featurePaths }),
  );
}

function entitlementMessage(value: unknown, fallback: string) {
  return value && typeof value === "object" && "message" in value && typeof value.message === "string"
    ? value.message
    : fallback;
}

function CreateTenantDialog({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (draft: TenantPreviewDraft) => Promise<{ tenantId: string; signInEmail: string; temporaryPassword: string }>;
}) {
  const dialogRef = useDialogFocus<HTMLElement>();
  const [company, setCompany] = useState("");
  const [owner, setOwner] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [plan, setPlan] = useState("");
  const [industry, setIndustry] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [showPassword, setShowPassword] = useState(true);
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [credentials, setCredentials] = useState<{
    tenantId: string;
    signInEmail: string;
    temporaryPassword: string;
  } | null>(null);
  const generatedSlug = tenantWorkspaceSlug(company);
  const passwordHintId = "tenant-password-hint";

  const copyValue = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch {
      setError("Copy failed. Select the value and copy it manually.");
    }
  };

  return (
    <div
      className="overlay dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="action-dialog setting-dialog tenant-create-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tenant-dialog-title"
        aria-describedby="tenant-dialog-description"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <div className="dialog-icon">
          <Icon name="building" />
        </div>
        <button className="icon-button dialog-close" aria-label="Close dialog" onClick={onClose}>
          <Icon name="close" />
        </button>
        <span className="eyebrow">PLATFORM DATABASE</span>
        <h2 id="tenant-dialog-title">Create tenant</h2>
        <p id="tenant-dialog-description">
          {credentials
            ? "Share these sign-in details once. The tenant administrator must change the temporary password after signing in."
            : "Save the company, then set the first sign-in password. A tenant ID such as 0000271 is assigned automatically. The password is shown once and is not emailed."}
        </p>
        {credentials ? (
          <div className="tenant-create-success">
            <div className="tenant-credential">
              <span>Tenant ID</span>
              <strong>{credentials.tenantId}</strong>
              <button className="secondary-button" type="button" onClick={() => void copyValue("tenant", credentials.tenantId)}>
                {copied === "tenant" ? "Copied" : "Copy"}
              </button>
            </div>
            <div className="tenant-credential">
              <span>Sign-in email</span>
              <strong>{credentials.signInEmail}</strong>
              <button className="secondary-button" type="button" onClick={() => void copyValue("email", credentials.signInEmail)}>
                {copied === "email" ? "Copied" : "Copy"}
              </button>
            </div>
            <div className="tenant-credential">
              <span>Temporary password</span>
              <strong>{credentials.temporaryPassword}</strong>
              <button
                className="secondary-button"
                type="button"
                onClick={() => void copyValue("password", credentials.temporaryPassword)}
              >
                {copied === "password" ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="tenant-slug-preview">
              Tenant portal: <strong>http://localhost:3001/login</strong>
            </p>
            {error && (
              <p className="setting-form-error" id="tenant-dialog-error" role="alert">
                {error}
              </p>
            )}
            <div className="dialog-foot">
              <button className="primary-button" type="button" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const companyName = company.trim();
            const ownerName = owner.trim();
            const ownerEmail = email.trim().toLowerCase();
              const ownerMobile = mobile.trim();
              const mobileError = tenantMobileNumberError(ownerMobile);
              const passwordError = tenantTemporaryPasswordError(temporaryPassword);
              if (!companyName || !ownerName || !ownerEmail || !plan || !tenantWorkspaceSlug(companyName)) {
                setError("Complete the company, owner, email, and plan before saving.");
              return;
            }
              if (mobileError) {
                setError(mobileError);
              return;
            }
              if (passwordError) {
                setError(passwordError);
              return;
            }
              setSaving(true);
              setError("");
              void onSave({
                company: companyName,
                owner: ownerName,
                email: ownerEmail,
                mobile: ownerMobile,
                plan,
                industry: industry.trim(),
                temporaryPassword,
              })
                .then((next) => setCredentials(next))
                .catch((reason: unknown) => {
                  setError(reason instanceof Error ? reason.message : "Unable to save the tenant administrator.");
                })
                .finally(() => setSaving(false));
            }}
          >
            <fieldset className="tenant-create-section">
              <legend>Company</legend>
              <div className="tenant-create-grid">
            <label className="field-label" htmlFor="tenant-company-name">
              Company name
              <input
                id="tenant-company-name"
                autoComplete="organization"
                maxLength={100}
                required
                value={company}
                onChange={(event) => {
                  setCompany(event.target.value);
                  setError("");
                }}
                    aria-describedby={error ? "tenant-dialog-error" : generatedSlug ? "tenant-slug-preview" : undefined}
                  />
                </label>
                <label className="field-label" htmlFor="tenant-plan">
                  Plan
                  <select
                    id="tenant-plan"
                    required
                    value={plan}
                    onChange={(event) => {
                      setPlan(event.target.value);
                      setError("");
                    }}
                aria-describedby={error ? "tenant-dialog-error" : undefined}
                  >
                    <option value="">Select a plan</option>
                    {plans
                      .filter((item) => item.status === "Active")
                      .map((item) => (
                        <option key={item.id} value={item.name}>
                          {item.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              {generatedSlug && (
                <p className="tenant-slug-preview" id="tenant-slug-preview">
                  Workspace slug: <strong>{generatedSlug}</strong>
                </p>
              )}
              <label className="field-label" htmlFor="tenant-industry">
                Industry
                <input
                  id="tenant-industry"
                  maxLength={80}
                  value={industry}
                  onChange={(event) => {
                    setIndustry(event.target.value);
                    setError("");
                  }}
                  aria-describedby={error ? "tenant-dialog-error" : "tenant-industry-hint"}
              />
            </label>
              <p className="tenant-slug-preview" id="tenant-industry-hint">
                Optional. Shown on Organization & Owner after the company is saved.
              </p>
            </fieldset>
            <fieldset className="tenant-create-section">
              <legend>Workspace administrator</legend>
              <div className="tenant-create-grid">
            <label className="field-label" htmlFor="tenant-owner-name">
                  Owner name
              <input
                id="tenant-owner-name"
                autoComplete="name"
                maxLength={100}
                required
                value={owner}
                onChange={(event) => {
                  setOwner(event.target.value);
                  setError("");
                }}
                aria-describedby={error ? "tenant-dialog-error" : undefined}
              />
            </label>
            <label className="field-label" htmlFor="tenant-owner-email">
              Owner email
              <input
                id="tenant-owner-email"
                autoComplete="email"
                maxLength={254}
                required
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError("");
                }}
                aria-describedby={error ? "tenant-dialog-error" : undefined}
              />
            </label>
                <label className="field-label" htmlFor="tenant-owner-mobile">
                  Mobile number
                  <input
                    id="tenant-owner-mobile"
                    autoComplete="tel"
                    inputMode="tel"
                    maxLength={20}
                required
                    type="tel"
                    placeholder="9876543210"
                    value={mobile}
                onChange={(event) => {
                      setMobile(event.target.value);
                  setError("");
                }}
                    aria-describedby={error ? "tenant-dialog-error" : "tenant-mobile-hint"}
                  />
            </label>
          </div>
              <p className="tenant-slug-preview" id="tenant-mobile-hint">
                Required for company POC contact. Use an Indian mobile or an international number with country code.
              </p>
            </fieldset>
            <fieldset className="tenant-create-section">
              <legend>First sign-in</legend>
              <label className="field-label" htmlFor="tenant-temporary-password">
                Temporary password
                <div className="tenant-password-row">
                  <input
                    id="tenant-temporary-password"
                    autoComplete="new-password"
                    maxLength={72}
                    minLength={12}
                    required
                    type={showPassword ? "text" : "password"}
                    value={temporaryPassword}
                    onChange={(event) => {
                      setTemporaryPassword(event.target.value);
                      setError("");
                    }}
                    aria-describedby={`${passwordHintId}${error ? " tenant-dialog-error" : ""}`}
                  />
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => {
                      setTemporaryPassword(createTenantTemporaryPassword());
                      setShowPassword(true);
                      setError("");
                    }}
                  >
                    Generate
                  </button>
                </div>
              </label>
              <p className="tenant-password-hint" id={passwordHintId}>
                Type a password or generate one. Use at least 12 characters. The tenant administrator must change it after the first sign-in.
              </p>
            </fieldset>
          {error && (
            <p className="setting-form-error" id="tenant-dialog-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-foot">
            <button className="secondary-button" type="button" onClick={onClose}>
              Cancel
            </button>
              <button className="primary-button" type="submit" disabled={saving}>
                {saving ? "Saving…" : "Create tenant"}
            </button>
          </div>
        </form>
        )}
      </section>
    </div>
  );
}

function PlanMatrix({ setDrawer }: { setDrawer: (row: PlatformRow | null) => void }) {
  const [entitlements, setEntitlements] = useState(planMatrixDefaults);
  const [storageReady, setStorageReady] = useState(false);

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(planEntitlementStorageKey) ?? "null");
      if (saved && typeof saved === "object" && !Array.isArray(saved)) {
        setEntitlements((current) =>
          Object.fromEntries(
            plans.map((plan) => {
              const values = (saved as Record<string, unknown>)[plan.id];
              return [
                plan.id,
                Array.isArray(values)
                  ? values.filter(
                      (value): value is string =>
                        typeof value === "string" && planMatrixCapabilities.includes(value),
                    )
                  : (current[plan.id] ?? planMatrixDefaults[plan.id] ?? []),
              ];
            }),
          ),
        );
      }
    } catch {
      // Malformed local demo data falls back to the illustrative defaults.
    }
    setStorageReady(true);
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      localStorage.setItem(planEntitlementStorageKey, JSON.stringify(entitlements));
    } catch {
      // The matrix remains usable when browser storage is unavailable.
    }
  }, [entitlements, storageReady]);

  return (
    <section className="panel plan-matrix">
      <div className="panel-heading">
        <div>
          <h3>Entitlement comparison</h3>
          <p>Demo only · saved in this browser; does not change live plan access</p>
        </div>
        <button
          className="quiet-button"
          onClick={() =>
            setDrawer({
              id: "entitlement-matrix",
              note: "Plan changes require a versioned draft and impact review.",
            })
          }
        >
          Change impact <Icon name="chevron" size={13} />
        </button>
      </div>
      <div className="matrix-scroll">
        <table>
          <thead>
            <tr>
              <th>Capability</th>
              {plans.map((plan) => (
                <th key={plan.id}>
                  {plan.name}
                  <small>{plan.version}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {planMatrixCapabilities.map((item) => (
              <tr key={item}>
                <td>{item}</td>
                {plans.map((plan) => (
                  <td key={plan.id}>
                    <input
                      aria-label={`${item} for ${plan.name}`}
                      checked={entitlements[plan.id]?.includes(item) ?? false}
                      className="plan-matrix-checkbox"
                      onChange={(event) =>
                        setEntitlements((current) => {
                          const included = current[plan.id] ?? [];
                          return {
                            ...current,
                            [plan.id]: event.target.checked
                              ? [...included, item]
                              : included.filter((capability) => capability !== item),
                          };
                        })
                      }
                      type="checkbox"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DetailView({
  current,
  detailId,
  activeTab,
  setActiveTab,
  openAction,
  setDrawer,
}: {
  current: string;
  detailId: string;
  activeTab: string;
  setActiveTab: (value: string) => void;
  openAction: (title: string) => void;
  setDrawer: (row: PlatformRow | null) => void;
  toast: string;
}) {
  const [liveCompany, setLiveCompany] = useState<PlatformRow | null>(null);
  const [livePlan, setLivePlan] = useState<PlatformRow | null>(null);
  const [liveSubscription, setLiveSubscription] = useState<PlatformRow | null>(null);
  const [liveInvoice, setLiveInvoice] = useState<PlatformRow | null>(null);
  const [livePayment, setLivePayment] = useState<PlatformRow | null>(null);
  const [liveInvoiceHtml, setLiveInvoiceHtml] = useState("");
  const [companyState, setCompanyState] = useState<"idle" | "loading" | "ready" | "error">(
    current === "companies" ? "loading" : "idle",
  );
  const [planState, setPlanState] = useState<"idle" | "loading" | "ready" | "error">(
    current === "plans" ? "loading" : "idle",
  );
  const [subscriptionState, setSubscriptionState] = useState<"idle" | "loading" | "ready" | "error">(
    current === "subscriptions" ? "loading" : "idle",
  );
  const [invoiceState, setInvoiceState] = useState<"idle" | "loading" | "ready" | "error">(
    current === "billing" ? "loading" : "idle",
  );
  const [paymentState, setPaymentState] = useState<"idle" | "loading" | "ready" | "error">(
    current === "payments" ? "loading" : "idle",
  );
  const [companyError, setCompanyError] = useState("");
  const [planError, setPlanError] = useState("");
  const [subscriptionError, setSubscriptionError] = useState("");
  const [invoiceError, setInvoiceError] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [detailToast, setDetailToast] = useState("");
  const invoiceActions = useInvoiceActions(setDetailToast);

  if (current === "tickets") {
    return <TicketLiveDetail ticketId={detailId} />;
  }

  if (current === "announcements") {
    return <AnnouncementLiveDetail announcementId={detailId} />;
  }

  if (current === "administrators") {
    return <AdministratorLiveDetail administratorId={detailId} />;
  }

  const loadLiveCompany = async (options?: { quiet?: boolean }) => {
    if (current !== "companies") return;
    if (!options?.quiet) {
      setCompanyState("loading");
      setCompanyError("");
    }
    try {
      const response = await fetch("/api/platform/tenants", { cache: "no-store" });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const body: unknown = await response.json();
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "message" in body && typeof body.message === "string"
            ? body.message
            : "Company records are unavailable.";
        throw new Error(message);
      }
      const match = parsePlatformTenantList(body)
        .map(tenantDirectoryRow)
        .find(
          (item) =>
            item.id === detailId ||
            item.slug === detailId ||
            item.tenant === detailId?.toUpperCase() ||
            item.subscription === detailId?.toUpperCase(),
        );
      setLiveCompany(match ?? null);
      setCompanyState("ready");
    } catch (error: unknown) {
      if (options?.quiet) throw error;
      setLiveCompany(null);
      setCompanyState("error");
      setCompanyError(error instanceof Error ? error.message : "Company records are unavailable.");
    }
  };

  const loadLivePlan = async () => {
    if (current !== "plans") return;
    setPlanState("loading");
    setPlanError("");
    try {
      const response = await fetch("/api/platform/plans", { cache: "no-store" });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const body: unknown = await response.json();
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "message" in body && typeof body.message === "string"
            ? body.message
            : "Platform plans are unavailable.";
        throw new Error(message);
      }
      const decoded = decodeURIComponent(detailId);
      const match = parsePlatformPlanList(body)
        .map(planDirectoryRow)
        .find(
          (item) =>
            item.id === detailId ||
            item.id === decoded ||
            item.plan?.toLowerCase() === detailId.toLowerCase() ||
            item.plan?.toLowerCase() === decoded.toLowerCase(),
        );
      setLivePlan(match ?? null);
      setPlanState("ready");
    } catch (error: unknown) {
      setLivePlan(null);
      setPlanState("error");
      setPlanError(error instanceof Error ? error.message : "Platform plans are unavailable.");
    }
  };

  useEffect(() => {
    if (current !== "companies") return;
    void loadLiveCompany();
  }, [current, detailId]);

  const loadLiveSubscription = async () => {
    if (current !== "subscriptions") return;
    setSubscriptionState("loading");
    setSubscriptionError("");
    try {
      const response = await fetch("/api/platform/subscriptions", { cache: "no-store" });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const body: unknown = await response.json();
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "message" in body && typeof body.message === "string"
            ? body.message
            : "Subscription records are unavailable.";
        throw new Error(message);
      }
      const decoded = decodeURIComponent(detailId);
      const match = parsePlatformSubscriptionList(body)
        .map(subscriptionDirectoryRow)
        .find(
          (item) =>
            item.companyId === detailId ||
            item.companyId === decoded ||
            item.id === detailId ||
            item.id === decoded ||
            item.id === decoded.toUpperCase() ||
            item.subscription === decoded.toUpperCase() ||
            item.slug === detailId ||
            item.slug === decoded ||
            item.tenant === detailId ||
            item.tenant === decoded ||
            item.tenant === detailId.toUpperCase(),
        );
      setLiveSubscription(match ?? null);
      setSubscriptionState("ready");
    } catch (error: unknown) {
      setLiveSubscription(null);
      setSubscriptionState("error");
      setSubscriptionError(
        error instanceof Error ? error.message : "Subscription records are unavailable.",
      );
    }
  };

  useEffect(() => {
    if (current !== "plans") return;
    void loadLivePlan();
  }, [current, detailId]);

  useEffect(() => {
    if (current !== "subscriptions") return;
    void loadLiveSubscription();
  }, [current, detailId]);

  const loadLiveInvoice = async () => {
    if (current !== "billing") return;
    setInvoiceState("loading");
    setInvoiceError("");
    try {
      const response = await fetch(`/api/platform/invoices/${encodeURIComponent(detailId)}`, {
        cache: "no-store",
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const body: unknown = await response.json();
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "message" in body && typeof body.message === "string"
            ? body.message
            : "Invoice records are unavailable.";
        throw new Error(message);
      }
      const detail = parsePlatformInvoiceDetail(body);
      if (!detail) throw new Error("Invoice records are unavailable.");
      setLiveInvoice(invoiceDirectoryRow(detail.invoice));
      setLiveInvoiceHtml(detail.html);
      setInvoiceState("ready");
    } catch (error: unknown) {
      setLiveInvoice(null);
      setLiveInvoiceHtml("");
      setInvoiceState("error");
      setInvoiceError(error instanceof Error ? error.message : "Invoice records are unavailable.");
    }
  };

  useEffect(() => {
    if (current !== "billing") return;
    void loadLiveInvoice();
  }, [current, detailId]);

  const loadLivePayment = async () => {
    if (current !== "payments") return;
    setPaymentState("loading");
    setPaymentError("");
    try {
      const response = await fetch(`/api/platform/payments/${encodeURIComponent(detailId)}`, {
        cache: "no-store",
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const body: unknown = await response.json();
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "message" in body && typeof body.message === "string"
            ? body.message
            : "Payment records are unavailable.";
        throw new Error(message);
      }
      const payment = parsePlatformPaymentDetail(body);
      if (!payment) throw new Error("Payment records are unavailable.");
      setLivePayment(paymentDirectoryRow(payment));
      setPaymentState("ready");
    } catch (error: unknown) {
      setLivePayment(null);
      setPaymentState("error");
      setPaymentError(error instanceof Error ? error.message : "Payment records are unavailable.");
    }
  };

  useEffect(() => {
    if (current !== "payments") return;
    void loadLivePayment();
  }, [current, detailId]);

  useEffect(() => {
    if (!detailToast) return;
    const timer = window.setTimeout(() => setDetailToast(""), 3000);
    return () => window.clearTimeout(timer);
  }, [detailToast]);

  let row: PlatformRow | undefined;
  let label = "Resource";
  if (current === "companies") {
    if (companyState === "loading") {
      return (
        <main className="page-content">
          <PageHeading eyebrow="COMPANY MANAGEMENT" title="Loading company" description="Reading the tenant record from the platform database." />
        </main>
      );
    }
    if (companyState === "error") {
      return (
        <main className="page-content">
          <PageHeading eyebrow="COMPANY MANAGEMENT" title="Company unavailable" description={companyError} />
          <Link className="secondary-button" href="/super-admin/companies">
            Return to companies
          </Link>
        </main>
      );
    }
    if (liveCompany) {
      row = { ...liveCompany };
      label = "Company";
    }
  }
  if (current === "plans") {
    if (planState === "loading") {
      return (
        <main className="page-content">
          <PageHeading
            eyebrow="PRODUCT MANAGEMENT"
            title="Loading plan"
            description="Reading the plan catalog from the platform database."
          />
        </main>
      );
    }
    if (planState === "error") {
      return (
        <main className="page-content">
          <PageHeading eyebrow="PRODUCT MANAGEMENT" title="Plan unavailable" description={planError} />
          <Link className="secondary-button" href="/super-admin/plans">
            Return to plans
          </Link>
        </main>
      );
    }
    if (livePlan) {
      row = { ...livePlan };
      label = "Subscription plan";
    }
  }
  if (current === "subscriptions") {
    if (subscriptionState === "loading") {
      return (
        <main className="page-content">
          <PageHeading
            eyebrow="COMMERCIAL MANAGEMENT"
            title="Loading subscription"
            description="Reading the company subscription from the platform database."
          />
        </main>
      );
    }
    if (subscriptionState === "error") {
      return (
        <main className="page-content">
          <PageHeading
            eyebrow="COMMERCIAL MANAGEMENT"
            title="Subscription unavailable"
            description={subscriptionError}
          />
          <Link className="secondary-button" href="/super-admin/subscriptions">
            Return to subscriptions
          </Link>
        </main>
      );
    }
    if (liveSubscription) {
      row = { ...liveSubscription };
      label = "Subscription";
    }
  }
  if (current === "billing") {
    if (invoiceState === "loading") {
      return (
        <main className="page-content">
          <PageHeading
            eyebrow="COMMERCIAL MANAGEMENT"
            title="Loading invoice"
            description="Reading the live platform invoice generated from the company tenant and billing details."
          />
        </main>
      );
    }
    if (invoiceState === "error") {
      return (
        <main className="page-content">
          <PageHeading
            eyebrow="COMMERCIAL MANAGEMENT"
            title="Invoice unavailable"
            description={invoiceError}
          />
          <Link className="secondary-button" href="/super-admin/billing">
            Return to billing
          </Link>
        </main>
      );
    }
    if (liveInvoice) {
      row = { ...liveInvoice };
      label = "SaaS invoice";
    }
  }
  if (current === "payments") {
    if (paymentState === "loading") {
      return (
        <main className="page-content">
          <PageHeading
            eyebrow="COMMERCIAL MANAGEMENT"
            title="Loading payment"
            description="Reading the live platform settlement record for this subscription invoice."
          />
        </main>
      );
    }
    if (paymentState === "error") {
      return (
        <main className="page-content">
          <PageHeading
            eyebrow="COMMERCIAL MANAGEMENT"
            title="Payment unavailable"
            description={paymentError}
          />
          <Link className="secondary-button" href="/super-admin/payments">
            Return to payments
          </Link>
        </main>
      );
    }
    if (livePayment) {
      row = { ...livePayment };
      label = "Billing transaction";
    }
  }
  if (current === "tickets") {
    const item = sections.tickets!.rows.find((entry) => entry.id === detailId);
    if (item) {
      row = { ...item };
      label = "Support ticket";
    }
  }
  if (!row)
    return (
      <main className="page-content">
        <PageHeading
          eyebrow="RESOURCE NOT FOUND"
          title="Record unavailable"
          description={
            current === "billing" ||
            current === "companies" ||
            current === "subscriptions" ||
            current === "payments"
              ? "This record is unavailable."
              : "This record is unavailable. Live data is not connected."
          }
        />
        <Link className="secondary-button" href={`/super-admin/${current}`}>
          Return to {current}
        </Link>
      </main>
    );
  const title =
    row.name ||
    row.company ||
    row.plan ||
    row.number ||
    row.subject ||
    row.type ||
    row.transaction ||
    "Platform resource";
  const tabs =
    current === "companies"
      ? companyTabs
      : current === "subscriptions"
        ? [
            "Overview",
            "Billing terms",
            "Lifecycle history",
            "Provider events",
            "Invoices",
            "Payments",
            "Usage",
          ]
        : current === "plans"
          ? ["Overview", "Entitlements", "Version history", "Change impact", "Subscriptions"]
          : current === "billing"
            ? ["Overview", "Line items", "Payments", "Printable preview", "Audit history"]
            : current === "tickets"
              ? ["Overview", "Request details", "Assignment", "History"]
              : ["Overview", "Provider events", "Audit history"];
  return (
    <main className="page-content detail-page">
      <div className="detail-back">
        <Link href={`/super-admin/${current}`}>
          ‹{" "}
          {current === "billing"
            ? "Billing & Invoices"
              : (navigation.flatMap((group) => group.items).find((item) => item.slug === current)
                  ?.label ?? current)}
        </Link>
        <span>/</span>
        <span>{label}</span>
      </div>
      <div className="resource-heading">
        <span className="resource-avatar">
          {title
            .split(" ")
            .slice(0, 2)
            .map((value) => value[0])
            .join("")}
        </span>
        <div className="resource-title">
          <div className="resource-title-meta">
            <span>{label}</span>
            <Badge>{row.status ?? row.state ?? "Demo record"}</Badge>
          </div>
          <h1>{title}</h1>
          <p>
            {current === "companies"
              ? row.tenant ?? row.id
              : current === "billing"
                ? `${row.number ?? row.id}${row.tenant ? ` · Tenant ID ${row.tenant}` : ""}`
                : row.id}{" "}
            {row.slug ? `· ${row.slug}` : ""}
          </p>
        </div>
        <div className="resource-actions">
          <button
            className="secondary-button"
            onClick={() => setDrawer({ ...row, details: `Administrative metadata for ${title}` })}
          >
            More details
          </button>
          {current !== "companies" &&
            current !== "plans" &&
            current !== "subscriptions" &&
            current !== "billing" && (
          <button
            className="primary-button"
              onClick={() => openAction(`Preview ${label.toLowerCase()} action`)}
            >
              Preview action
          </button>
          )}
          {current === "billing" && (
            <>
              <button
                className="secondary-button"
                type="button"
                onClick={() => void invoiceActions.openViewer(row.number ?? row.id)}
              >
                View invoice
              </button>
              <button
                className="secondary-button"
                type="button"
                onClick={() => void invoiceActions.download(row.number ?? row.id)}
              >
                Download
              </button>
              <button
                className="primary-button"
                type="button"
                onClick={() => void invoiceActions.openViewer(row.number ?? row.id)}
              >
                Send
              </button>
            </>
          )}
          {current === "plans" && (
            <Link className="primary-button" href="/super-admin/plans">
              Manage plans
            </Link>
          )}
          {current === "subscriptions" && row.companyId && (
            <Link className="primary-button" href={`/super-admin/companies/${row.companyId}`}>
              Open company
            </Link>
          )}
        </div>
      </div>
      <nav className="tabs" aria-label={`${label} sections`}>
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={activeTab === tab ? "selected" : ""}
          >
            {tab}
          </button>
        ))}
      </nav>
      {detailToast && (
        <p className="muted-note" role="status">
          {detailToast}
        </p>
      )}
      {invoiceActions.viewer && (
        <InvoiceViewerDialog
          invoiceNumber={invoiceActions.viewer.number}
          html={invoiceActions.viewer.html}
          email={invoiceActions.viewer.email}
          sending={invoiceActions.sending}
          error={invoiceActions.error}
          onEmailChange={(value) =>
            invoiceActions.setViewer((currentViewer) =>
              currentViewer ? { ...currentViewer, email: value } : currentViewer,
            )
          }
          onSend={() => void invoiceActions.send()}
          onDownload={() => void invoiceActions.download(invoiceActions.viewer?.number ?? "")}
          onClose={() => invoiceActions.setViewer(null)}
        />
      )}
      <div className="detail-content">
        <section className="detail-main panel">
          <div className="panel-heading">
            <div>
              <h3>{activeTab}</h3>
              <p>{detailDescription(activeTab)}</p>
            </div>
            {activeTab === "Overview" && current === "companies" && (
              <button
                className="quiet-button"
                onClick={() => openAction("Edit organization metadata preview")}
              >
                Edit metadata
              </button>
            )}
          </div>
          {activeTab === "Overview" ? (
            <>
              <div className="detail-stats">
                <Stat
                  label={current === "companies" ? "Current plan" : "Plan"}
                  value={row.plan ?? row.name ?? "—"}
                  note={
                    current === "subscriptions" || current === "companies"
                      ? "Stored plan on this company"
                      : row.version
                        ? `Version ${row.version}`
                        : "Plan metadata"
                  }
                />
                <Stat
                  label={current === "companies" ? "Lifecycle" : "Current state"}
                  value={row.status ?? row.state ?? "—"}
                  note={
                    current === "companies" || current === "subscriptions"
                      ? "Stored tenant lifecycle"
                      : "Demo record state"
                  }
                />
                {current !== "companies" && (
                  <Stat
                    label="Billing"
                    value={row.amount ?? row.price ?? "—"}
                    note={
                      current === "subscriptions"
                        ? (row.interval ?? "Stored billing interval")
                        : (row.interval ?? row.billing ?? "Illustrative contract")
                    }
                  />
                )}
                <Stat
                  label="Next renewal"
                  value={row.renewal ?? row.due ?? "—"}
                  note={
                    current === "companies" || current === "subscriptions"
                      ? "Stored renewal date"
                      : "Date from sample data"
                  }
                />
              </div>
              <div className="detail-section">
                <h4>Resource metadata</h4>
                <div className="metadata-grid">
                  {Object.entries(row)
                    .filter(([key]) => key !== "id")
                    .slice(0, 12)
                    .map(([key, value]) => (
                      <div key={key}>
                        <span>
                          {key
                            .replace(/[A-Z]/g, (match) => ` ${match.toLowerCase()}`)
                            .replace(/^./, (char) => char.toUpperCase())}
                        </span>
                        <strong>{value || "—"}</strong>
                      </div>
                    ))}
                </div>
              </div>
            </>
          ) : (
            <DetailTabBody
              {...{ activeTab, current, row, setDrawer, openAction }}
              invoiceHtml={liveInvoiceHtml}
              onCompanyRefresh={() => loadLiveCompany({ quiet: true })}
            />
          )}
        </section>
        <aside className="detail-side">
          <section className="panel">
            <h3>Lifecycle</h3>
            <div className="timeline">
              <div className="timeline-item done">
                <i />
                <div>
                  <strong>Resource created</strong>
                  <small>{row.registered ?? row.created ?? row.period ?? "Sample record"}</small>
                </div>
              </div>
              <div className="timeline-item done">
                <i />
                <div>
                  <strong>Metadata available</strong>
                  <small>Platform-level record only</small>
                </div>
              </div>
              <div className="timeline-item pending">
                <i />
                <div>
                  <strong>Service connection</strong>
                  <small>Integration pending</small>
                </div>
              </div>
            </div>
          </section>
          <section className="panel">
            <h3>Related records</h3>
            <div className="related-list">
              {(current === "companies"
                ? [
                    {
                      label: "Subscription",
                      value: row.plan || "No linked subscription",
                      href: "/super-admin/subscriptions",
                    },
                    {
                      label: "Invoices",
                      value: "Open Billing & Invoices",
                      href: "/super-admin/billing",
                    },
                    {
                      label: "Support tickets",
                      value: "Open Support History",
                      href: "/super-admin/tickets",
                    },
                  ]
                : [
                    {
                      label: "Audit records",
                      value: "2 recent events",
                      href: "/super-admin/audit",
                    },
                  ]
              ).map((item) => (
                <Link key={item.label} href={item.href}>
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                  <Icon name="chevron" size={13} />
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}

function detailDescription(tab: string) {
  if (tab === "Overview")
    return "Administrative summary and safe metadata for this platform resource.";
  if (tab === "Organization & Owner")
    return "Company name, owner, and optional industry from the platform tenant record.";
  if (tab === "Entitlements")
    return "Workspace modules and pages granted to this company only.";
  if (tab === "Billing History")
    return "Stored subscription billing details and the live platform invoice for this company. Tenant commercial records are excluded.";
  if (tab === "Support History")
    return "Support tickets recorded for this company only.";
  if (tab === "Audit History")
    return "Formatted, paginated audit logs for this company. New events refresh while this tab is open.";
  if (tab.includes("Billing") || tab.includes("Invoice") || tab.includes("Payments"))
    return "CRMS subscription billing references only. Tenant commercial records are excluded.";
  if (tab === "Usage & Limits")
    return "Metered storage, email, and API usage for this company in the current IST month.";
  if (tab.includes("access"))
    return "Time-limited, customer-approved support metadata. No impersonation capability is available.";
  return "Related platform metadata and history. Live provider and API events are not connected.";
}

function OrganizationOwnerFields({
  row,
  editable,
  onSaved,
}: {
  row: PlatformRow;
  editable: boolean;
  onSaved?: (() => Promise<void>) | undefined;
}) {
  const [industry, setIndustry] = useState(row.industry ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setIndustry(row.industry ?? "");
    setError("");
  }, [row.id, row.industry]);

  const saveIndustry = async () => {
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/platform/tenants/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ industry }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "Unable to save the company industry.");
      await onSaved?.();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Unable to save the company industry.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="metadata-grid">
        {[
          ["Name", row.company || row.name || "—"],
          ["Industry", row.industry || "—"],
          ["Owner", row.owner || "—"],
          ["Email", row.email || "—"],
          ["Registered", row.registered || "—"],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {editable && (
        <form
          className="organization-industry-form"
          onSubmit={(event) => {
            event.preventDefault();
            void saveIndustry();
          }}
        >
          <label className="organization-industry-label" htmlFor="company-industry">
            Industry
          </label>
          <div className="organization-industry-row">
            <input
              id="company-industry"
              maxLength={80}
              placeholder="Healthcare services"
              value={industry}
              onChange={(event) => {
                setIndustry(event.target.value);
                setError("");
              }}
            />
            <button className="primary-button" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save industry"}
            </button>
          </div>
          {error && (
            <p className="setting-form-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </>
  );
}

function DetailTabBody({
  activeTab,
  current,
  row,
  setDrawer,
  openAction,
  invoiceHtml,
  onCompanyRefresh,
}: {
  activeTab: string;
  current: string;
  row: PlatformRow;
  setDrawer: (row: PlatformRow | null) => void;
  openAction: (title: string) => void;
  invoiceHtml?: string;
  onCompanyRefresh?: (() => Promise<void>) | undefined;
}) {
  const company = companies.find((item) => item.name === row.company || item.name === row.name);
  const usage = company ? sections.usage!.rows.find((item) => item.id === company.id) : undefined;
  if (activeTab === "Billing History" && current === "companies")
    return <CompanyBillingHistory tenantId={row.id} />;
  if (activeTab === "Invoices" && current === "subscriptions")
    return (
      <SubscriptionLiveInvoices
        subscriptionCode={row.id}
        tenantCode={row.tenant ?? ""}
        setDrawer={setDrawer}
      />
    );
  if (activeTab === "Support History" && current === "companies")
    return <CompanySupportHistory tenantId={row.id} />;
  if (activeTab === "Subscriptions" && current === "plans")
    return <PlanLiveSubscriptions planName={row.plan ?? row.name ?? ""} setDrawer={setDrawer} />;
  if (activeTab === "Payments" && current === "subscriptions")
    return (
      <LivePaymentRecords
        subscriptionCode={row.id}
        tenantCode={row.tenant ?? ""}
        setDrawer={setDrawer}
        empty="No platform payment records are stored for this subscription."
      />
    );
  if (activeTab === "Payments" && current === "billing")
    return (
      <LivePaymentRecords
        invoiceNumber={row.number ?? row.id}
        setDrawer={setDrawer}
        empty="No platform payment records are stored for this invoice."
      />
    );
  if (activeTab === "Audit History" && current === "companies")
    return <CompanyAuditHistory tenantId={row.id} />;
  if ((activeTab === "Printable preview" || activeTab === "Line items") && current === "billing")
    return invoiceHtml ? (
      <iframe
        className="invoice-viewer-frame invoice-detail-frame"
        title={`${row.number ?? "Invoice"} preview`}
        sandbox=""
        srcDoc={invoiceHtml}
      />
    ) : (
      <p className="tenant-module-empty">The generated invoice document is unavailable.</p>
    );
  if (activeTab === "Version history" && current === "plans") {
    const version = row.version ?? "v1";
    const versionNumber = Number(version.replace(/\D/g, ""));
    return (
      <div className="history-list">
        <div>
          <span className="history-dot" />
          <div>
            <strong>{version} · Current plan version</strong>
            <small>Illustrative catalog state · 18 Nov 2026</small>
          </div>
        </div>
        {versionNumber > 1 && (
          <div>
            <span className="history-dot muted" />
            <div>
              <strong>v{versionNumber - 1} · Prior version snapshot</strong>
              <small>Retained for reference · no subscriptions are rewritten</small>
            </div>
          </div>
        )}
        <div className="muted-note">
          Version history is illustrative until plan version APIs are approved.
        </div>
      </div>
    );
  }
  if (activeTab === "Entitlements" && current === "companies")
    return <CompanyEntitlementsEditor tenantId={row.id} tenantSlug={row.slug ?? ""} />;
  if (activeTab === "Entitlements" || activeTab === "Change impact")
    return <PlanMatrix setDrawer={setDrawer} />;
  if (activeTab === "Usage & Limits" && current === "companies")
    return <CompanyUsagePanel tenantId={row.id} />;
  if ((activeTab === "Usage & Limits" || activeTab === "Usage") && (current === "subscriptions" || current === "companies"))
    return <CompanyUsagePanel tenantId={row.companyId ?? row.id} />;
  if (activeTab === "Usage & Limits" || activeTab === "Usage")
    return usage ? (
      <div className="detail-tab-message">
        <div className="usage-bars">
          {[
            ["Storage", usage.storage],
            ["Email usage", usage.email],
            ["API consumption", usage.api],
          ].map(([label, value]) => (
            <UsageMeter key={label ?? "usage"} label={label ?? "Usage"} value={value ?? "—"} />
          ))}
        </div>
        <div className="muted-note">
          Usage sample is illustrative and is not connected to a metering service.
        </div>
      </div>
    ) : (
      <div className="integration-state compact-state">
        <span className="health-symbol">
          <Icon name="meter" />
        </span>
        <div>
          <strong>Usage data unavailable</strong>
          <p>No metering record is linked to this resource.</p>
        </div>
      </div>
    );
  if (activeTab === "Organization & Owner" || (activeTab === "Overview" && current === "companies"))
    return <OrganizationOwnerFields row={row} editable={current === "companies"} onSaved={onCompanyRefresh} />;
  if (activeTab === "Subscription" && current === "companies")
    return (
      <div className="metadata-grid">
        {[
          ["Plan", row.plan || "—"],
          ["Interval", row.interval || "—"],
          ["Amount", row.amount ?? "—"],
          ["Status", row.status || "—"],
          ["Renewal", row.renewal || "—"],
          ["Cancel", row.cancel || "—"],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
    );
  if (activeTab === "Subscription" || activeTab === "Billing terms")
    return (
      <div className="metadata-grid">
        {["plan", "version", "interval", "amount", "status", "renewal", "provider", "cancel"].map(
          (key) => (
            <div key={key}>
              <span>{key}</span>
              <strong>{row[key] ?? "—"}</strong>
            </div>
          ),
        )}
      </div>
    );
  if (
    activeTab.toLowerCase().includes("history") ||
    activeTab === "Timeline" ||
    activeTab === "Attempts" ||
    activeTab === "Provider events"
  )
    return (
      <div className="history-list">
        <div>
          <span className="history-dot" />
          <div>
            <strong>Record created</strong>
            <small>
              {row.registered ?? row.created ?? row.period ?? "26 Nov 2026"} · Demo event
            </small>
          </div>
        </div>
        <div>
          <span className="history-dot" />
          <div>
            <strong>Last metadata update</strong>
            <small>26 Nov 2026 · No live event feed connected</small>
          </div>
        </div>
        <div>
          <span className="history-dot muted" />
          <div>
            <strong>Provider history unavailable</strong>
            <small>Integration-dependent capability</small>
          </div>
        </div>
      </div>
    );
  if (activeTab.includes("Line items"))
    return (
      <div className="muted-note">
        Subscription charge · {row.total ?? row.amount ?? "—"} · The provider invoice contract is
        not connected.
      </div>
    );
  if (activeTab.includes("Request") || activeTab === "Assignment")
    return (
      <div className="ticket-content">
        <p>{row.subject ?? "Support request details are not connected to a ticketing service."}</p>
        <p className="muted-note">
          Conversation content, attachments and SLA timestamps are not present in this demo record.
        </p>
        <button
          className="secondary-button"
          onClick={() => openAction("Update support ticket preview")}
        >
          Preview ticket update
        </button>
      </div>
    );
  if (activeTab.includes("History") || activeTab === "Audit history")
    return (
      <div className="read-only-event">
        <Icon name="shield" />
        <div>
          <strong>Read-only event record</strong>
          <p>Metadata view recorded as a demo event. No edit or delete controls are available.</p>
        </div>
      </div>
    );
  return (
    <div className="detail-tab-message">
      <div className="integration-state compact-state">
        <span className="health-symbol">
          <Icon name="pulse" />
        </span>
        <div>
          <strong>{activeTab} is a preview interface</strong>
          <p>Related service data will appear once the platform API contract is implemented.</p>
        </div>
      </div>
      <button
        className="secondary-button"
        onClick={() =>
          setDrawer({ ...row, id: row.id, tab: activeTab, preview: "Integration requirements" })
        }
      >
        View data requirements
      </button>
    </div>
  );
}

function SubscriptionLiveInvoices({
  subscriptionCode,
  tenantCode,
  setDrawer,
}: {
  subscriptionCode: string;
  tenantCode: string;
  setDrawer: (row: PlatformRow | null) => void;
}) {
  const [rows, setRows] = useState<PlatformRow[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/platform/invoices", { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        if (!response.ok) {
          const message =
            body && typeof body === "object" && "message" in body && typeof body.message === "string"
              ? body.message
              : "Invoice records are unavailable.";
          throw new Error(message);
        }
        if (cancelled) return;
        setRows(
          parsePlatformInvoiceList(body)
            .map(invoiceDirectoryRow)
            .filter(
              (item) => item.subscription === subscriptionCode || item.tenant === tenantCode,
            ),
        );
        setError("");
      } catch (loadError: unknown) {
        if (cancelled) return;
        setRows([]);
        setError(loadError instanceof Error ? loadError.message : "Invoice records are unavailable.");
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [subscriptionCode, tenantCode]);

  if (error) {
  return (
      <div className="empty-state related-empty">
        <strong>Invoices unavailable</strong>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <RelatedRecords
      rows={rows}
      empty="No live platform invoice is linked to this subscription."
      setDrawer={setDrawer}
    />
  );
}

function LivePaymentRecords({
  subscriptionCode,
  tenantCode,
  invoiceNumber,
  setDrawer,
  empty,
}: {
  subscriptionCode?: string;
  tenantCode?: string;
  invoiceNumber?: string;
  setDrawer: (row: PlatformRow | null) => void;
  empty: string;
}) {
  const [rows, setRows] = useState<PlatformRow[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/platform/payments", { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        if (!response.ok) {
          const message =
            body && typeof body === "object" && "message" in body && typeof body.message === "string"
              ? body.message
              : "Payment records are unavailable.";
          throw new Error(message);
        }
        if (cancelled) return;
        setRows(
          parsePlatformPaymentList(body)
            .map(paymentDirectoryRow)
            .filter((item) => {
              if (invoiceNumber) return item.invoice === invoiceNumber;
              return item.subscription === subscriptionCode || item.tenant === tenantCode;
            }),
        );
        setError("");
      } catch (loadError: unknown) {
        if (cancelled) return;
        setRows([]);
        setError(loadError instanceof Error ? loadError.message : "Payment records are unavailable.");
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [subscriptionCode, tenantCode, invoiceNumber]);

  if (error) {
    return (
      <div className="empty-state related-empty">
        <strong>Payments unavailable</strong>
        <p>{error}</p>
    </div>
    );
  }

  return <RelatedRecords rows={rows} empty={empty} setDrawer={setDrawer} />;
}

function PlanLiveSubscriptions({
  planName,
  setDrawer,
}: {
  planName: string;
  setDrawer: (row: PlatformRow | null) => void;
}) {
  const [rows, setRows] = useState<PlatformRow[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/platform/subscriptions", { cache: "no-store" });
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        const body: unknown = await response.json();
        if (!response.ok) {
          const message =
            body && typeof body === "object" && "message" in body && typeof body.message === "string"
              ? body.message
              : "Subscription records are unavailable.";
          throw new Error(message);
        }
        if (cancelled) return;
        setRows(
          parsePlatformSubscriptionList(body)
            .map(subscriptionDirectoryRow)
            .filter((item) => item.plan === planName),
        );
        setError("");
      } catch (loadError: unknown) {
        if (cancelled) return;
        setRows([]);
        setError(
          loadError instanceof Error ? loadError.message : "Subscription records are unavailable.",
        );
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [planName]);

  if (error) {
    return (
      <div className="empty-state related-empty">
        <strong>Subscriptions unavailable</strong>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <RelatedRecords
      rows={rows}
      empty="No live subscriptions currently use this plan."
      setDrawer={setDrawer}
    />
  );
}

function RelatedRecords({
  rows,
  empty,
  setDrawer,
}: {
  rows: PlatformRow[];
  empty: string;
  setDrawer: (row: PlatformRow | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [operator, setOperator] = useState("");
  const [fromDate, setFromDate] = useState("");
  const searchKeys = [
    "id",
    "number",
    "subject",
    "type",
    "company",
    "tenant",
    "status",
    "state",
    "ticket",
    "plan",
    "transaction",
    "actor",
    "action",
    "operator",
    "assignee",
  ];
  const searchFields = searchKeys.filter((key) => rows.some((row) => key in row));
  const statusKey = rows.some((row) => "status" in row)
    ? "status"
    : rows.some((row) => "state" in row)
      ? "state"
      : "";
  const operatorKey = rows.some((row) => "assignee" in row)
    ? "assignee"
    : rows.some((row) => "operator" in row)
      ? "operator"
      : "";
  const dateKey = ["created", "queued", "due", "expires", "date", "timestamp"].find((key) =>
    rows.some((row) => key in row),
  );
  const optionsFor = (key: string) => [
    ...new Set(
      rows
        .map((row) => row[key] ?? "")
        .filter((value) => value && value !== "—" && value !== "â€”"),
    ),
  ];
  const filteredRows = rows.filter((row) => {
    const normalized = query.trim().replace(/\s+/g, " ").toLowerCase();
    const queryMatch =
      !normalized ||
      searchFields.some((key) => (row[key] ?? "").toLowerCase().includes(normalized));
    const statusMatch = !status || row[statusKey] === status;
    const operatorMatch = !operator || row[operatorKey] === operator;
    const rowDate = dateKey ? Date.parse(row[dateKey] ?? "") : Number.NaN;
    const dateMatch = !fromDate || (!Number.isNaN(rowDate) && rowDate >= Date.parse(fromDate));
    return queryMatch && statusMatch && operatorMatch && dateMatch;
  });
  if (!rows.length)
    return (
      <div className="empty-state">
        <strong>No related records</strong>
        <p>{empty}</p>
      </div>
    );
  return (
    <div>
      <div className="related-filter-toolbar">
        {searchFields.length > 0 && (
          <label className="table-search">
            <Icon name="search" size={15} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search related metadata"
              aria-label="Search related records"
            />
          </label>
        )}
        {statusKey && (
          <select
            aria-label="Filter related records by status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {optionsFor(statusKey).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        )}
        {operatorKey && (
          <select
            aria-label="Filter related records by assignee or operator"
            value={operator}
            onChange={(event) => setOperator(event.target.value)}
          >
            <option value="">All assignees / operators</option>
            {optionsFor(operatorKey).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        )}
        {dateKey && (
          <label className="related-date-filter">
            <span>From</span>
            <input
              aria-label="Filter related records from date"
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
            />
          </label>
        )}
        {(query || status || operator || fromDate) && (
          <button
            className="quiet-button"
            onClick={() => {
              setQuery("");
              setStatus("");
              setOperator("");
              setFromDate("");
            }}
          >
            Clear
          </button>
        )}
      </div>
      {filteredRows.length ? (
        <div className="related-records">
          {filteredRows.map((row) => (
            <button key={row.id} onClick={() => setDrawer(row)}>
              <span className="related-record-icon">
                <Icon
                  name={
                    row.id.startsWith("inv_")
                      ? "receipt"
                      : row.id.startsWith("TKT-")
                        ? "message"
                        : row.id.startsWith("sub_")
                          ? "refresh"
                          : row.id.startsWith("job_")
                            ? "queue"
                            : "list"
                  }
                  size={15}
                />
              </span>
              <span>
                <strong>{row.number ?? row.subject ?? row.type ?? row.id}</strong>
                <small>{row.company ?? row.tenant ?? row.status ?? "Platform record"}</small>
              </span>
              <Badge>{row.status ?? row.state ?? "Demo"}</Badge>
              <Icon name="chevron" size={14} />
            </button>
          ))}
        </div>
      ) : (
        <div className="empty-state related-empty">
          <strong>No matching related records</strong>
          <p>
            Adjust the contextual filters or clear them to restore this parent record's related
            list.
          </p>
          <button
            className="quiet-button"
            onClick={() => {
              setQuery("");
              setStatus("");
              setOperator("");
              setFromDate("");
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

function UsageMeter({ label, value }: { label: string; value: string }) {
  const [usedPart = "0", limitPart = "0"] = value.split("/");
  const number = (part: string) => Number.parseFloat(part.trim()) * (/[kK]/.test(part) ? 1000 : 1);
  const percent = number(limitPart)
    ? Math.min(100, (number(usedPart) / number(limitPart)) * 100)
    : 0;
  return (
    <div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <div className="usage-track">
        <i style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function isProvisioningJobRow(row: PlatformRow) {
  return Boolean(row.jobType && row.companyId && row.statusKey);
}

function recordDetailHref(row: PlatformRow) {
  const provisioningJob = isProvisioningJobRow(row);
  if (row.id.startsWith("TKT-")) return `/super-admin/tickets/${encodeURIComponent(row.id)}`;
  if (row.id.startsWith("ANN-")) return `/super-admin/announcements/${encodeURIComponent(row.id)}`;
  if (row.id.startsWith("ADM-")) return `/super-admin/administrators/${encodeURIComponent(row.id)}`;
  if (provisioningJob && row.companyId) return `/super-admin/companies/${row.companyId}`;
  if (row.number && row.tenant && row.subscription && row.total) {
    return `/super-admin/billing/${encodeURIComponent(row.number)}`;
  }
  if (row.companyId && row.period && row.plan && row.interval) {
    return `/super-admin/subscriptions/${encodeURIComponent(row.id)}`;
  }
  if (row.companyId && (row.company || row.tenant) && !provisioningJob) {
    return `/super-admin/companies/${row.companyId}`;
  }
  if (row.company && row.tenant && !provisioningJob) return `/super-admin/companies/${row.id}`;
  if (row.plan && (row.companies !== undefined || row.amountMinor !== undefined)) {
    return `/super-admin/plans/${encodeURIComponent(row.plan)}`;
  }
  if (row.id.startsWith("plan_")) return `/super-admin/plans/${row.id}`;
  if (row.id.startsWith("sub_")) return `/super-admin/subscriptions/${row.id}`;
  if (row.id.startsWith("inv_") || row.number?.startsWith("INV-")) {
    return `/super-admin/billing/${encodeURIComponent(row.number ?? row.id)}`;
  }
  if (row.id.startsWith("txn_") || row.transaction?.startsWith("PAY-")) {
    return `/super-admin/payments/${encodeURIComponent(row.transaction ?? row.id)}`;
  }
  return undefined;
}

function provisioningRetryTargetId(row: PlatformRow) {
  return typeof row.jobKey === "string" && row.jobKey ? row.jobKey : row.id;
}

function canRetryProvisioningJob(row: PlatformRow) {
  const retryTargetId = provisioningRetryTargetId(row);
  return (
    isProvisioningJobRow(row) &&
    row.canRetry === "yes" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(retryTargetId)
  );
}

async function retryProvisioningJobRequest(row: PlatformRow) {
  const retryTargetId = provisioningRetryTargetId(row);
  const response = await fetch(`/api/platform/provisioning/${retryTargetId}/retry`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  const body = (await response.json()) as { message?: string };
  if (!response.ok) throw new Error(body.message ?? "Unable to refresh this provisioning job.");
}

function RowActionsMenu({
  row,
  open,
  onOpenChange,
  onViewDetails,
  onRetrySuccess,
  onEditPlan,
  onDeletePlan,
  onVerifyBackup,
  onDownloadBackup,
  onRestoreDrill,
  onRequestRestore,
  setToast,
}: {
  row: PlatformRow;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onViewDetails: () => void;
  onRetrySuccess?: () => void;
  onEditPlan?: () => void;
  onDeletePlan?: () => void;
  onVerifyBackup?: () => void;
  onDownloadBackup?: () => void;
  onRestoreDrill?: () => void;
  onRequestRestore?: () => void;
  setToast: (message: string) => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [retrying, setRetrying] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const provisioningJob = isProvisioningJobRow(row);
  const detailHref = recordDetailHref(row);
  const canRetry = canRetryProvisioningJob(row);

  useEffect(() => {
    if (!open || !buttonRef.current) return;
    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = 176;
      const left = Math.min(window.innerWidth - width - 8, Math.max(8, rect.right - width));
      const top = Math.min(window.innerHeight - 8, rect.bottom + 4);
      setMenuStyle({ top, left, width });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onOpenChange(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onOpenChange]);

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(row.id);
      setToast(provisioningJob ? "Job ID copied." : "Record ID copied.");
    } catch {
      setToast("Unable to copy ID.");
    }
    onOpenChange(false);
  };

  const retryJob = async () => {
    if (!canRetry || retrying) return;
    setRetrying(true);
    try {
      await retryProvisioningJobRequest(row);
      onRetrySuccess?.();
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Unable to refresh this provisioning job.",
      );
      onOpenChange(false);
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="row-actions" ref={menuRef}>
      <button
        ref={buttonRef}
        className="icon-button row-action"
        type="button"
        aria-label={"Actions for " + row.id}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          onOpenChange(!open);
        }}
      >
        <Icon name="dots" size={17} />
      </button>
      {open && (
        <div className="row-action-menu" role="menu" style={menuStyle}>
          <button type="button" role="menuitem" onClick={onViewDetails}>
            View details
          </button>
          {onEditPlan && (
            <button type="button" role="menuitem" onClick={onEditPlan}>
              Edit plan
            </button>
          )}
          {onDeletePlan && (
            <button type="button" role="menuitem" onClick={onDeletePlan}>
              Delete plan
            </button>
          )}
          {onVerifyBackup && (
            <button type="button" role="menuitem" onClick={onVerifyBackup}>
              Verify integrity
            </button>
          )}
          {onDownloadBackup && (
            <button type="button" role="menuitem" onClick={onDownloadBackup}>
              Download snapshot
            </button>
          )}
          {onRestoreDrill && (
            <button type="button" role="menuitem" onClick={onRestoreDrill}>
              Run restore drill
            </button>
          )}
          {onRequestRestore && (
            <button type="button" role="menuitem" onClick={onRequestRestore}>
              Request production restore
            </button>
          )}
          <button type="button" role="menuitem" onClick={() => void copyId()}>
            {provisioningJob ? "Copy job ID" : "Copy ID"}
          </button>
          {canRetry && (
            <button
              type="button"
              role="menuitem"
              disabled={retrying}
              onClick={() => void retryJob()}
            >
              {retrying ? "Retrying…" : "Retry job"}
            </button>
          )}
          {detailHref && (
            <Link
              className="row-action-link"
              role="menuitem"
              href={detailHref}
              onClick={() => onOpenChange(false)}
            >
              {provisioningJob ? "Open company" : "Open full record"}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

type BackupKpiTone = "neutral" | "ready" | "warning" | "severe";

function backupReadinessTone(value: string | undefined): BackupKpiTone {
  switch (value) {
    case "Ready":
      return "ready";
    case "Degraded":
      return "warning";
    case "Unavailable":
      return "severe";
    case undefined:
    case "—":
      return "neutral";
    default:
      return "warning";
  }
}

function BackupKpi({
  label,
  value,
  note,
  tone = "neutral",
  instant,
}: {
  label: string;
  value: string;
  note: string;
  tone?: BackupKpiTone;
  instant?: { date: string; time: string } | null;
}) {
  return (
    <article className={`backup-kpi backup-kpi-${tone}`}>
      <div className="backup-kpi-label">{label}</div>
      {instant ? (
        <div className="backup-kpi-instant">
          <strong>{instant.date}</strong>
          {instant.time ? <span>{instant.time}</span> : null}
        </div>
      ) : tone === "neutral" ? (
        <strong className="backup-kpi-value">{value}</strong>
      ) : (
        <div className="backup-kpi-status">
          <span className="backup-kpi-dot" aria-hidden="true" />
          <strong>{value}</strong>
        </div>
      )}
      <p className="backup-kpi-note">{note}</p>
    </article>
  );
}

function BackupRecoveryPanel({
  summary,
  policy,
  busy,
  onSavePolicy,
}: {
  summary: PlatformBackupSummary | null;
  policy: PlatformBackupPolicy;
  busy: boolean;
  onSavePolicy: (policy: PlatformBackupPolicy) => void;
}) {
  const [draft, setDraft] = useState(policy);
  useEffect(() => {
    setDraft(policy);
  }, [policy]);
  return (
    <section className="backup-recovery-panel" aria-label="Backup recovery summary">
      <div className="backup-kpi-grid">
        <BackupKpi
          label="Recovery readiness"
          note={summary?.issue ?? "Reading live recovery evidence"}
          tone={backupReadinessTone(summary?.recoveryReady)}
          value={summary?.recoveryReady ?? "—"}
        />
        <BackupKpi
          instant={formatBackupInstantParts(summary?.lastSuccessfulBackup ?? null)}
          label="Last successful backup"
          note="Latest Succeeded or Verified backup"
          value={formatBackupInstant(summary?.lastSuccessfulBackup ?? null)}
        />
        <BackupKpi
          instant={formatBackupInstantParts(summary?.nextScheduled ?? null)}
          label="Next scheduled backup"
          note={policy.schedule}
          value={formatBackupInstant(summary?.nextScheduled ?? null)}
        />
        <BackupKpi
          label="Retention"
          note="Stored recovery window"
          value={`${summary?.retentionDays ?? policy.retentionDays} days`}
        />
        <BackupKpi
          label="RPO / RTO"
          note={`${summary?.rpoHours ?? policy.rpoHours} hour recovery point, ${summary?.rtoHours ?? policy.rtoHours} hour recovery time`}
          value={`${summary?.rpoHours ?? policy.rpoHours}h / ${summary?.rtoHours ?? policy.rtoHours}h`}
        />
        <BackupKpi
          label="Failed jobs"
          note={summary?.persisted ? "Jobs persist in the platform database" : "Job history is in API memory until 0018 is applied"}
          tone={(summary?.failedJobs ?? 0) > 0 ? "severe" : "ready"}
          value={String(summary?.failedJobs ?? 0)}
        />
      </div>
      <form
        className="backup-policy-bar"
        onSubmit={(event) => {
          event.preventDefault();
          onSavePolicy(draft);
        }}
      >
        <label>
          Schedule
          <select
            value={draft.schedule}
            onChange={(event) => setDraft((current) => ({ ...current, schedule: event.target.value }))}
          >
            <option>Daily 02:00 IST</option>
            <option>Daily 14:00 IST</option>
            <option>Weekly Sunday 02:00 IST</option>
          </select>
        </label>
        <label>
          Retention days
          <input
            type="number"
            min={7}
            max={365}
            value={draft.retentionDays}
            onChange={(event) =>
              setDraft((current) => ({ ...current, retentionDays: Number(event.target.value) }))
            }
          />
        </label>
        <label>
          RPO hours
          <input
            type="number"
            min={1}
            max={168}
            value={draft.rpoHours}
            onChange={(event) => setDraft((current) => ({ ...current, rpoHours: Number(event.target.value) }))}
          />
        </label>
        <label>
          RTO hours
          <input
            type="number"
            min={1}
            max={72}
            value={draft.rtoHours}
            onChange={(event) => setDraft((current) => ({ ...current, rtoHours: Number(event.target.value) }))}
          />
        </label>
        <button className="quiet-button" type="submit" disabled={busy}>
          Save policy
        </button>
      </form>
    </section>
  );
}

function RecordDrawer({
  row,
  onClose,
  onProvisioningUpdated,
}: {
  row: PlatformRow;
  onClose: () => void;
  onProvisioningUpdated?: () => void;
}) {
  const dialogRef = useDialogFocus<HTMLElement>();
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState("");
  const isProvisioningJob = isProvisioningJobRow(row);
  const preferred = Object.entries(row)
    .filter(([key]) => !["id", "jobKey", "jobType", "statusKey", "canRetry", "companyId", "recordId", "occurredAt"].includes(key))
    .slice(0, 12);
  const detailHref = recordDetailHref(row);
  const canRetry = canRetryProvisioningJob(row);

  const retryJob = async () => {
    if (!canRetry || retrying) return;
    setRetrying(true);
    setRetryError("");
    try {
      await retryProvisioningJobRequest(row);
      onProvisioningUpdated?.();
      onClose();
    } catch (error) {
      setRetryError(error instanceof Error ? error.message : "Unable to refresh this provisioning job.");
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={dialogRef}
        className="record-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Record details"
      >
        <div className="drawer-head">
          <div>
            <span className="eyebrow">{isProvisioningJob ? "PROVISIONING JOB" : "PLATFORM RECORD"}</span>
            <h2>{row.type ?? row.name ?? row.company ?? row.title ?? row.subject ?? row.plan ?? row.id}</h2>
            <small>{row.tenant ? `${row.tenant} · ${row.id}` : row.id}</small>
          </div>
          <button className="icon-button" aria-label="Close details" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="drawer-body">
          <div className="detail-warning compact-warning">
            <Icon name="shield" size={15} />
            <span>
              {isProvisioningJob
                ? "Live company setup job from the platform database"
                : row.recordId
                  ? "Platform metadata only"
                  : row.company && row.tenant
                    ? "Platform metadata only"
                    : "Platform metadata only · Demo data"}
            </span>
          </div>
          <div className="drawer-fields">
            {preferred.map(([key, value]) => (
              <div key={key}>
                <span>
                  {key
                    .replace(/[A-Z]/g, (match) => ` ${match.toLowerCase()}`)
                    .replace(/^./, (char) => char.toUpperCase())}
                </span>
                <strong>{value || "—"}</strong>
              </div>
            ))}
          </div>
          {retryError && (
            <p className="setting-form-error" role="alert">
              {retryError}
            </p>
          )}
          <div className="muted-note">
            {isProvisioningJob
              ? "Retry re-checks the live tenant administrator state. Password and workspace jobs stay waiting until the tenant administrator changes the temporary password."
              : "This panel contains administrative metadata. Tenant business records and live provider payloads are not available."}
          </div>
        </div>
        <div className="drawer-foot">
          <button className="secondary-button" onClick={onClose}>
            Close
          </button>
          {canRetry && (
            <button className="secondary-button" type="button" disabled={retrying} onClick={() => void retryJob()}>
              {retrying ? "Refreshing…" : "Retry job"}
            </button>
          )}
          {detailHref && (
            <Link className="secondary-button" href={detailHref}>
              {isProvisioningJob ? "Open company" : "Open full record"}
            </Link>
          )}
        </div>
      </aside>
    </div>
  );
}

function ActionDialog({
  title,
  onClose,
  onSave,
}: {
  title: string;
  onClose: () => void;
  onSave: () => void;
}) {
  const dialogRef = useDialogFocus<HTMLElement>();
  const sensitive =
    /suspend|archiv|activat|cancel|refund|retry|retry|publish|access|delete|remove|billing|payment/i.test(
      title,
    );
  const fields = /plan/i.test(title)
    ? [
        "Plan name",
        "Version",
        "Indicative price",
        "Billing interval",
        "Currency",
        "Trial duration (days)",
      ]
    : /company|workspace/i.test(title)
      ? ["Company name", "Owner email", "Proposed plan"]
      : /announcement/i.test(title)
        ? ["Announcement title", "Audience", "Message summary"]
        : /subscription/i.test(title)
          ? ["Company", "Plan", "Billing interval"]
          : /ticket/i.test(title)
            ? ["Company", "Subject", "Category"]
            : /administrator/i.test(title)
              ? ["Administrator name", "Work email", "Proposed platform role"]
              : [];
  return (
    <div
      className="overlay dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="action-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
      >
        <div className="dialog-icon">
          <Icon name={sensitive ? "shield" : "settings"} />
        </div>
        <button className="icon-button dialog-close" aria-label="Close dialog" onClick={onClose}>
          <Icon name="close" />
        </button>
        <span className="eyebrow">LOCAL PREVIEW · NO SERVICE REQUEST</span>
        <h2 id="dialog-title">{title}</h2>
        <p>
          This control is a prototype preview. It does not change a company, subscription, payment,
          security policy or live platform configuration. Entered values are not saved.
        </p>
        {sensitive && (
          <div className="dialog-consequence">
            <strong>Review required</strong>
            <span>
              Future implementation must verify platform permission, reason, impact, customer notice
              and audit policy before submitting.
            </span>
          </div>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSave();
          }}
        >
          {fields.length > 0 && (
            <div className="preview-fields">
              {fields.map((field) => (
                <label className="field-label" key={field}>
                  {field}
                  <input
                    required={field !== "Version"}
                    placeholder={`Enter ${field.toLowerCase()}`}
                  />
                </label>
              ))}
            </div>
          )}
          <label className="field-label" htmlFor="preview-reason">
            Reason / review note{" "}
            <span>{sensitive ? "Required for future execution" : "Optional"}</span>
          </label>
          <textarea
            id="preview-reason"
            rows={3}
            required={sensitive}
            placeholder="Add a note for this local preview…"
          />
          <div className="dialog-foot">
            <button className="secondary-button" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button" type="submit">
              Acknowledge preview
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function searchPortal(
  query: string,
  tenants: NonNullable<PlatformSignals["tenants"]>,
): PortalSuggestion[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const features = navigation.flatMap((group) =>
    group.items.map((item) => ({
      title: item.label,
      section: group.label,
      detail: "Feature",
      href: item.slug === "dashboard" ? "/super-admin" : `/super-admin/${item.slug}`,
    })),
  );
  const companies = tenants.flatMap((tenant) => [
    {
      title: tenant.name,
      section: "Company Management",
      detail: `${tenant.tenantCode ?? "Tenant"} · ${tenant.subscriptionCode ?? "Subscription"} · ${tenant.planName} · ${tenant.status} · ${tenant.adminName}`,
      href: `/super-admin/companies/${tenant.id}`,
    },
    {
      title: tenant.subscriptionCode ?? tenant.name,
      section: "Commercial Management",
      detail: `Subscription · ${tenant.name} · ${tenant.tenantCode ?? "Tenant"} · ${tenant.planName}`,
      href: `/super-admin/subscriptions/${tenant.subscriptionCode ?? tenant.id}`,
    },
    {
      title: tenant.subscriptionCode?.replace(/^SUB-/, "INV-") ?? tenant.name,
      section: "Commercial Management",
      detail: `Invoice · ${tenant.name} · ${tenant.tenantCode ?? "Tenant"} · ${tenant.subscriptionCode ?? "Subscription"}`,
      href: `/super-admin/billing/${tenant.subscriptionCode?.replace(/^SUB-/, "INV-") ?? tenant.id}`,
    },
    {
      title: tenant.adminName,
      section: "Company Management",
      detail: `Tenant administrator · ${tenant.name} · ${tenant.tenantCode ?? "Tenant"} · ${tenant.adminEmail}`,
      href: `/super-admin/companies/${tenant.id}`,
    },
  ]);
  return [...features, ...companies]
    .map((item) => ({ item, score: suggestionScore(item, terms) }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.item.title.localeCompare(right.item.title))
    .slice(0, 8)
    .map((entry) => entry.item);
}

function suggestionScore(item: PortalSuggestion, terms: string[]) {
  const title = item.title.toLowerCase();
  const section = item.section.toLowerCase();
  const detail = item.detail.toLowerCase();
  if (!terms.every((term) => `${title} ${section} ${detail}`.includes(term))) return 0;
  const phrase = terms.join(" ");
  if (title.startsWith(phrase)) return 4;
  if (title.includes(phrase)) return 3;
  if (section.includes(phrase)) return 2;
  return 1;
}

type PortalSuggestion = { title: string; section: string; detail: string; href: string };

function NotFound() {
  return (
    <main className="page-content">
      <PageHeading
        eyebrow="PLATFORM ADMIN"
        title="Page not found"
        description="This route is not part of the Super Admin console."
      />
      <Link className="primary-button" href="/super-admin">
        Return to dashboard
      </Link>
    </main>
  );
}
