"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  actions,
  companies,
  companyTabs,
  grants,
  invoices,
  jobs,
  navigation,
  plans,
  sections,
  subscriptions,
  tickets,
  type PlatformRow,
  type PlatformSection,
} from "./data";
import { AdvancedFilterDrawer } from "./filter-controls";
import {
  createPlatformSettingRow,
  parsePlatformSettings,
  platformSettingsStorageKey,
  settingCapabilities,
  type PlatformSettingDraft,
} from "./platform-settings";
import {
  createTenantPreviewRow,
  parseTenantPreviewRows,
  tenantPreviewStorageKey,
  tenantWorkspaceSlug,
  type TenantPreviewDraft,
} from "./tenant-preview";
import { platformDemoSessionKey } from "./demo-session";
import {
  defaultTenantModuleAssignment,
  readTenantModuleAssignment,
  readTenantOptionalFeatures,
  saveTenantModuleAssignment,
  saveTenantSerialsWarranty,
  tenantWorkspaceModules,
  type TenantModuleAccessAssignment,
  type TenantWorkspaceModule,
} from "@crms/utils";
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

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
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
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3" />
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
  if (
    /active|paid|verified|succeeded|completed|published|resolved|within limit|enabled/.test(
      normalized,
    )
  )
    return "good";
  if (/trial|pending|waiting|running|grace|monitoring|draft|near|pilot|paused/.test(normalized))
    return "warn";
  if (/not connected|unavailable|future|planned|preview/.test(normalized)) return "neutral";
  if (/failed|suspend|overdue|exceeded|major|investigating/.test(normalized)) return "bad";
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

function MiniChart({ title, note }: { title: string; note: string }) {
  const points =
    "0,82 12,74 24,78 36,60 48,65 60,48 72,54 84,39 96,44 108,23 120,31 132,15 144,19 156,5";
  return (
    <section className="panel chart-panel">
      <div className="panel-heading">
        <div>
          <h3>{title}</h3>
          <p>{note}</p>
        </div>
        <span className="quiet-button chart-period">Demo period</span>
      </div>
      <div className="chart-wrap">
        <div className="chart-y">
          <span>₹80k</span>
          <span>₹60k</span>
          <span>₹40k</span>
          <span>₹20k</span>
          <span>₹0</span>
        </div>
        <svg
          viewBox="0 0 156 100"
          preserveAspectRatio="none"
          role="img"
          aria-label={`${title}: illustrative upward trend over 30 days`}
        >
          <defs>
            <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--blue)" stopOpacity=".2" />
              <stop offset="100%" stopColor="var(--blue)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`M ${points.replaceAll(" ", " L ")} L 156 100 L 0 100 Z`} fill="url(#area)" />
          <polyline
            points={points}
            fill="none"
            stroke="var(--blue)"
            strokeWidth="2.2"
            vectorEffect="non-scaling-stroke"
          />
          <line x1="0" y1="20" x2="156" y2="20" className="grid-line" />
          <line x1="0" y1="50" x2="156" y2="50" className="grid-line" />
          <line x1="0" y1="80" x2="156" y2="80" className="grid-line" />
        </svg>
      </div>
      <div className="chart-x">
        <span>Oct 29</span>
        <span>Nov 05</span>
        <span>Nov 12</span>
        <span>Nov 19</span>
        <span>Nov 27</span>
      </div>
      <div className="chart-legend">
        <span>
          <i className="legend-dot blue" />
          Subscription revenue
        </span>
        <span className="muted">Illustrative mock data · INR</span>
      </div>
    </section>
  );
}

export function PlatformConsole({ slug }: Props) {
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawer, setDrawer] = useState<PlatformRow | null>(null);
  const [actionOpen, setActionOpen] = useState(false);
  const [actionTitle, setActionTitle] = useState("Preview platform action");
  const [toast, setToast] = useState("");
  const [activeTab, setActiveTab] = useState("Overview");

  useEffect(() => {
    const authenticated = sessionStorage.getItem(platformDemoSessionKey) === "signed-in";
    setIsAuthenticated(authenticated);
    setAuthReady(true);
    if (!authenticated) router.replace("/login");
  }, [router]);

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
  const allItems = navigation.flatMap((group) => group.items);
  const navTitle =
    allItems.find((item) => item.slug === current)?.label ??
    (current === "dashboard"
      ? "Dashboard"
      : current === "analytics"
        ? "Platform Analytics"
        : "Platform Admin");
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
    sessionStorage.removeItem(platformDemoSessionKey);
    setIsAuthenticated(false);
    router.replace("/login");
  };

  const globalResults = useMemo(() => {
    const entries = [
      ...companies.map((item) => ({
        title: item.name,
        detail: `${item.id} · ${item.plan} plan`,
        href: `/super-admin/companies/${item.id}`,
        kind: "Company",
      })),
      ...subscriptions.map((item) => ({
        title: `${item.company} subscription`,
        detail: `${item.id} · ${item.status}`,
        href: `/super-admin/subscriptions/${item.id}`,
        kind: "Subscription",
      })),
      ...invoices.map((item) => ({
        title: item.number,
        detail: `${item.company} · ${item.total}`,
        href: `/super-admin/billing/${item.id}`,
        kind: "Billing invoice",
      })),
      ...sections.tickets!.rows.map((item) => ({
        title: item.id,
        detail: `${item.subject} · ${item.company}`,
        href: `/super-admin/tickets/${item.id}`,
        kind: "Support ticket",
      })),
    ];
    return search.trim()
      ? entries
          .filter((entry) =>
            `${entry.title} ${entry.detail}`.toLowerCase().includes(search.toLowerCase()),
          )
          .slice(0, 8)
      : entries.slice(0, 5);
  }, [search]);

  if (!authReady || !isAuthenticated) {
    return (
      <main className="admin-auth-check" role="status">
        Checking demo access…
      </main>
    );
  }

  if (
    detailId &&
    ["companies", "plans", "subscriptions", "billing", "tickets", "payments"].includes(current)
  ) {
    return (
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
            navTitle,
            search,
            setSearch,
            setSearchOpen,
            openAction,
            setDrawer,
            onSignOut: signOut,
          }}
        >
          <DetailView
            {...{ current, detailId, activeTab, setActiveTab, openAction, setDrawer, toast }}
          />
        </Shell>
        {searchOpen && <SearchPalette {...{ search, setSearch, setSearchOpen, globalResults }} />}
        {drawer && (
          <RecordDrawer row={drawer} onClose={() => setDrawer(null)} openAction={openAction} />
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
    );
  }

  return (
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
          navTitle,
          search,
          setSearch,
          setSearchOpen,
          openAction,
          setDrawer,
          onSignOut: signOut,
        }}
      >
        {current === "dashboard" ? (
          <Dashboard onOpen={openAction} setDrawer={setDrawer} />
        ) : current === "analytics" ? (
          <Analytics />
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
      {searchOpen && <SearchPalette {...{ search, setSearch, setSearchOpen, globalResults }} />}
      {drawer && (
        <RecordDrawer row={drawer} onClose={() => setDrawer(null)} openAction={openAction} />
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
  navTitle: string;
  search: string;
  setSearch: (value: string) => void;
  setSearchOpen: (value: boolean) => void;
  openAction: (title: string) => void;
  setDrawer: (row: PlatformRow | null) => void;
  onSignOut: () => void;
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
  navTitle,
  setSearchOpen,
  openAction,
  onSignOut,
}: ShellProps) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  return (
    <>
      <aside
        className={`sidebar ${collapsed ? "is-collapsed" : ""} ${mobileNav ? "mobile-open" : ""}`}
      >
        <div className="brand">
          <span className="brand-mark">C</span>
          {!collapsed && (
            <div>
              <strong>CRMS</strong>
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
          {!collapsed && (
            <div className="platform-state">
              <span className="status-point muted-point" />
              <div>
                <strong>Demo environment</strong>
              </div>
            </div>
          )}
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
            <div className="breadcrumbs">
              <span>Platform</span>
              <Icon name="chevron" size={13} />
              <strong>{navTitle}</strong>
            </div>
          </div>
          <div className="topbar-tools">
            <button
              className="global-search"
              onClick={() => setSearchOpen(true)}
              aria-label="Search platform resources"
            >
              <Icon name="search" />
              <span>Search platform resources</span>
              <kbd>⌘ K</kbd>
            </button>
            <span className="health-chip">
              <i /> Platform status
            </span>
            <button
              className="icon-button notification-button"
              aria-label="Notifications"
              onClick={() => openAction("Platform notifications")}
            >
              <Icon name="bell" />
              <span className="notification-dot" />
            </button>
            <button
              className="icon-button help-button"
              aria-label="Help and documentation"
              onClick={() => openAction("Platform documentation")}
            >
              <Icon name="help" />
            </button>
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
                <span className="avatar avatar-small">PN</span>
                <span className="profile-name">Priya Nair</span>
                <Icon name="chevron" size={13} />
              </button>
              {profileMenuOpen && (
                <div className="profile-menu" id="admin-profile-menu">
                  <p>
                    Signed in as <strong>Priya Nair</strong>
                  </p>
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
          <div className="environment-banner">
            <span>
              <b>DEMO DATA</b> All records and metrics on this screen are fictional. No live
              services are connected.
            </span>
            <button onClick={() => openAction("Demo environment details")}>
              Details <Icon name="arrow" size={13} />
            </button>
          </div>
          {children}
          <footer className="app-footer">
            <span>
              CRMS Platform Admin <span>·</span> Preview build
            </span>
            <span>Admin metadata only · Tenant business data is not available</span>
          </footer>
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
  onAction,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: string | undefined;
  onAction?: ((title: string) => void) | undefined;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && (
        <button className="primary-button" onClick={() => onAction?.(action)}>
          <Icon name="plus" size={16} />
          {action}
        </button>
      )}
    </div>
  );
}

function Dashboard({
  onOpen,
  setDrawer,
}: {
  onOpen: (title: string) => void;
  setDrawer: (row: PlatformRow | null) => void;
}) {
  const [registrationRange, setRegistrationRange] = useState("Any date");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [planFilter, setPlanFilter] = useState("All plans");
  const [lifecycleFilter, setLifecycleFilter] = useState("All lifecycles");
  const [intervalFilter, setIntervalFilter] = useState("All intervals");
  const [cohortFilter, setCohortFilter] = useState("All cohorts");
  const dashboardFilterState = {
    registrationRange,
    dateFrom,
    dateTo,
    planFilter,
    lifecycleFilter,
    intervalFilter,
    cohortFilter,
  };
  const syncDashboardFilters = (next: typeof dashboardFilterState, push: boolean) => {
    setRegistrationRange(next.registrationRange);
    setDateFrom(next.dateFrom);
    setDateTo(next.dateTo);
    setPlanFilter(next.planFilter);
    setLifecycleFilter(next.lifecycleFilter);
    setIntervalFilter(next.intervalFilter);
    setCohortFilter(next.cohortFilter);
    const params = new URLSearchParams();
    if (next.registrationRange !== "Any date") params.set("period", next.registrationRange);
    if (next.planFilter !== "All plans") params.set("plan", next.planFilter);
    if (next.lifecycleFilter !== "All lifecycles") params.set("lifecycle", next.lifecycleFilter);
    if (next.intervalFilter !== "All intervals") params.set("interval", next.intervalFilter);
    if (next.cohortFilter !== "All cohorts") params.set("cohort", next.cohortFilter);
    if (next.registrationRange === "Custom" && next.dateFrom) params.set("from", next.dateFrom);
    if (next.registrationRange === "Custom" && next.dateTo) params.set("to", next.dateTo);
    const url = window.location.pathname + (params.size ? "?" + params.toString() : "");
    window.history[push ? "pushState" : "replaceState"](
      { ...window.history.state, dashboardFilters: true },
      "",
      url,
    );
  };
  const changeDashboardFilter = (
    key: keyof typeof dashboardFilterState,
    value: string,
    push = true,
  ) => {
    syncDashboardFilters({ ...dashboardFilterState, [key]: value }, push);
  };
  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      const periods = [
        "Any date",
        "Today",
        "Yesterday",
        "Last 7 days",
        "Last 30 days",
        "Last 90 days",
        "This month",
        "Last month",
        "This quarter",
        "This year",
        "Custom",
      ];
      const plan = params.get("plan");
      const lifecycle = params.get("lifecycle");
      const interval = params.get("interval");
      const cohort = params.get("cohort");
      const validDate = (value: string | null) =>
        value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "";
      syncDashboardFilters(
        {
          registrationRange: periods.includes(params.get("period") ?? "")
            ? params.get("period")!
            : "Any date",
          dateFrom: validDate(params.get("from")),
          dateTo: validDate(params.get("to")),
          planFilter: plans.some((item) => item.name === plan) ? plan! : "All plans",
          lifecycleFilter: companies.some((item) => item.status === lifecycle)
            ? lifecycle!
            : "All lifecycles",
          intervalFilter: ["Monthly", "Annual"].includes(interval ?? "")
            ? interval!
            : "All intervals",
          cohortFilter: ["Trial", "Non-trial"].includes(cohort ?? "") ? cohort! : "All cohorts",
        },
        false,
      );
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const endOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const dateBounds = (() => {
    if (registrationRange === "Custom")
      return [
        dateFrom ? Date.parse(dateFrom) : Number.NEGATIVE_INFINITY,
        dateTo ? Date.parse(dateTo) + 86_399_999 : Number.POSITIVE_INFINITY,
      ];
    const ranges: Record<string, [number, number]> = {
      Today: [startOfToday.getTime(), endOfToday.getTime() - 1],
      Yesterday: [startOfToday.getTime() - 86_400_000, startOfToday.getTime() - 1],
      "Last 7 days": [startOfToday.getTime() - 6 * 86_400_000, endOfToday.getTime() - 1],
      "Last 30 days": [startOfToday.getTime() - 29 * 86_400_000, endOfToday.getTime() - 1],
      "Last 90 days": [startOfToday.getTime() - 89 * 86_400_000, endOfToday.getTime() - 1],
      "This month": [
        new Date(today.getFullYear(), today.getMonth(), 1).getTime(),
        endOfToday.getTime() - 1,
      ],
      "Last month": [
        new Date(today.getFullYear(), today.getMonth() - 1, 1).getTime(),
        new Date(today.getFullYear(), today.getMonth(), 1).getTime() - 1,
      ],
      "This quarter": [
        new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1).getTime(),
        endOfToday.getTime() - 1,
      ],
      "This year": [new Date(today.getFullYear(), 0, 1).getTime(), endOfToday.getTime() - 1],
    };
    return ranges[registrationRange] ?? [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
  })();
  const filteredCompanies = companies.filter((company) => {
    const registered = Date.parse(company.registered);
    return (
      (planFilter === "All plans" || company.plan === planFilter) &&
      (lifecycleFilter === "All lifecycles" || company.status === lifecycleFilter) &&
      !Number.isNaN(registered) &&
      registered >= dateBounds[0]! &&
      registered <= dateBounds[1]!
    );
  });
  const filteredCompanyNames = new Set<string>(filteredCompanies.map((company) => company.name));
  const matchedSubscriptions = subscriptions.filter((subscription) => {
    const company = companies.find((item) => item.name === subscription.company);
    return (
      filteredCompanyNames.has(subscription.company) &&
      (planFilter === "All plans" || subscription.plan === planFilter) &&
      (!lifecycleFilter ||
        lifecycleFilter === "All lifecycles" ||
        company?.status === lifecycleFilter) &&
      (intervalFilter === "All intervals" || subscription.interval === intervalFilter) &&
      (cohortFilter === "All cohorts" ||
        (cohortFilter === "Trial"
          ? subscription.status === "Trial"
          : subscription.status !== "Trial"))
    );
  });
  const active = filteredCompanies.filter((item) => item.status === "Active").length;
  const trials = filteredCompanies.filter((item) => item.status === "Trial").length;
  const suspended = filteredCompanies.filter((item) => item.status === "Suspended").length;
  const graceAndProvisioning = filteredCompanies.filter((item) =>
    ["Grace", "Provisioning"].includes(item.status),
  ).length;
  const activeSubscriptions = matchedSubscriptions.filter((item) => item.status === "Active");
  const upcomingRenewals = matchedSubscriptions
    .filter((item) => {
      const renewal = Date.parse(item.renewal);
      return (
        !Number.isNaN(renewal) && renewal >= Date.now() && renewal <= Date.now() + 30 * 86_400_000
      );
    })
    .sort((a, b) => Date.parse(a.renewal) - Date.parse(b.renewal));
  const mrr = activeSubscriptions.reduce((sum, item) => {
    const amount = Number(item.amount.replace(/[^\d.]/g, ""));
    return sum + (item.interval === "Annual" ? amount / 12 : amount);
  }, 0);
  const money = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
  const openActions = actions.length;
  const customDateError = registrationRange === "Custom" && dateFrom && dateTo && dateFrom > dateTo;
  const directoryParams = new URLSearchParams();
  const quick = {
    ...(planFilter !== "All plans" ? { plan: planFilter } : {}),
    ...(lifecycleFilter !== "All lifecycles" ? { status: lifecycleFilter } : {}),
  };
  if (Object.keys(quick).length) directoryParams.set("qf", JSON.stringify(quick));
  if (registrationRange !== "Any date") {
    const bounds = dateBounds;
    const values =
      registrationRange === "Custom"
        ? [dateFrom, dateTo]
        : [
            new Date(bounds[0]!).toISOString().slice(0, 10),
            new Date(bounds[1]!).toISOString().slice(0, 10),
          ];
    if (values[0] && values[1] && !customDateError)
      directoryParams.set(
        "filters",
        JSON.stringify([
          {
            join: "and",
            conditions: [
              { field: "registered", operator: "between", value: values[0], valueTo: values[1] },
            ],
          },
        ]),
      );
  }
  const directoryHref =
    "/super-admin/companies" + (directoryParams.size ? "?" + directoryParams.toString() : "");
  const companyDirectoryHrefFor = (overrides: Record<string, string>) => {
    const params = new URLSearchParams(directoryParams);
    const nextQuick = { ...quick, ...overrides };
    if (Object.keys(nextQuick).length) params.set("qf", JSON.stringify(nextQuick));
    else params.delete("qf");
    return "/super-admin/companies" + (params.size ? "?" + params.toString() : "");
  };
  const companyDirectoryStatusesHref = (statuses: string[]) => {
    const params = new URLSearchParams(directoryParams);
    const nextQuick = { ...quick };
    delete nextQuick.status;
    if (Object.keys(nextQuick).length) params.set("qf", JSON.stringify(nextQuick));
    else params.delete("qf");
    const existing = params.get("filters");
    const groups: unknown[] = existing ? (JSON.parse(existing) as unknown[]) : [];
    groups.push({
      join: "or",
      conditions: statuses.map((statusValue) => ({
        field: "status",
        operator: "equals",
        value: statusValue,
      })),
    });
    params.set("filters", JSON.stringify(groups));
    return "/super-admin/companies?" + params.toString();
  };
  const subscriptionHrefFor = (status?: string, renewalDays?: number) => {
    const params = new URLSearchParams();
    const subscriptionQuick = {
      ...(planFilter !== "All plans" ? { plan: planFilter } : {}),
      ...(intervalFilter !== "All intervals" ? { interval: intervalFilter } : {}),
      ...(status ? { status } : {}),
    };
    params.set("qf", JSON.stringify(subscriptionQuick));
    const conditions: { field: string; operator: string; value: string; valueTo?: string }[] = [];
    if (cohortFilter !== "All cohorts")
      conditions.push({
        field: "status",
        operator: cohortFilter === "Trial" ? "equals" : "not_equals",
        value: "Trial",
      });
    if (lifecycleFilter !== "All lifecycles")
      conditions.push({
        field: "companyStatus",
        operator: "equals",
        value: lifecycleFilter,
      });
    if (registrationRange !== "Any date" && !customDateError) {
      const formatLocalDate = (date: Date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      const from =
        registrationRange === "Custom" ? dateFrom : formatLocalDate(new Date(dateBounds[0]!));
      const to =
        registrationRange === "Custom" ? dateTo : formatLocalDate(new Date(dateBounds[1]!));
      if (from && to)
        conditions.push({
          field: "companyRegistered",
          operator: "between",
          value: from,
          valueTo: to,
        });
      else if (from) {
        const previousDay = new Date(from + "T00:00:00");
        previousDay.setDate(previousDay.getDate() - 1);
        conditions.push({
          field: "companyRegistered",
          operator: "after",
          value: formatLocalDate(previousDay),
        });
      } else if (to) {
        const nextDay = new Date(to + "T00:00:00");
        nextDay.setDate(nextDay.getDate() + 1);
        conditions.push({
          field: "companyRegistered",
          operator: "before",
          value: formatLocalDate(nextDay),
        });
      }
    }
    const groups = conditions.length ? [{ join: "and", conditions }] : [];
    if (renewalDays)
      groups.push({
        join: "or",
        conditions: [
          { field: "renewal", operator: "today", value: "" },
          { field: "renewal", operator: "next_n_days", value: String(renewalDays) },
        ],
      });
    if (groups.length) params.set("filters", JSON.stringify(groups));
    return "/super-admin/subscriptions?" + params.toString();
  };
  return (
    <main className="page-content dashboard-content">
      <PageHeading
        eyebrow="OVERVIEW / PLATFORM OPERATIONS"
        title="Platform dashboard"
        description="A concise view of company lifecycle, subscription operations, and platform attention items."
        action="Customize view"
        onAction={onOpen}
      />
      <div className="demo-inline">
        <span className="demo-icon">i</span>
        <span>
          <strong>Illustrative platform snapshot</strong> · Values are consistent mock records, not
          live billing or infrastructure telemetry.
        </span>
        <button onClick={() => onOpen("Data source details")}>Data sources</button>
      </div>
      <div className="toolbar dashboard-filters" aria-label="Dashboard filters">
        <label>
          <span className="filter-label">Registration period</span>
          <select
            aria-label="Registration period"
            value={registrationRange}
            onChange={(event) => changeDashboardFilter("registrationRange", event.target.value)}
          >
            {[
              "Any date",
              "Today",
              "Yesterday",
              "Last 7 days",
              "Last 30 days",
              "Last 90 days",
              "This month",
              "Last month",
              "This quarter",
              "This year",
              "Custom",
            ].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        {registrationRange === "Custom" && (
          <div className="dashboard-custom-dates">
            <label>
              From
              <input
                type="date"
                value={dateFrom}
                onChange={(event) => changeDashboardFilter("dateFrom", event.target.value, false)}
              />
            </label>
            <label>
              To
              <input
                type="date"
                value={dateTo}
                onChange={(event) => changeDashboardFilter("dateTo", event.target.value, false)}
              />
            </label>
          </div>
        )}
        <label>
          <span className="filter-label">Plan</span>
          <select
            aria-label="Filter dashboard by plan"
            value={planFilter}
            onChange={(event) => changeDashboardFilter("planFilter", event.target.value)}
          >
            <option>All plans</option>
            {plans.map((plan) => (
              <option key={plan.id}>{plan.name}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="filter-label">Company lifecycle</span>
          <select
            aria-label="Filter dashboard by lifecycle"
            value={lifecycleFilter}
            onChange={(event) => changeDashboardFilter("lifecycleFilter", event.target.value)}
          >
            <option>All lifecycles</option>
            {[...new Set(companies.map((company) => company.status))].map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="filter-label">Billing interval</span>
          <select
            aria-label="Filter dashboard by billing interval"
            value={intervalFilter}
            onChange={(event) => changeDashboardFilter("intervalFilter", event.target.value)}
          >
            <option>All intervals</option>
            <option>Monthly</option>
            <option>Annual</option>
          </select>
        </label>
        <label>
          <span className="filter-label">Subscription cohort</span>
          <select
            aria-label="Filter dashboard by subscription cohort"
            value={cohortFilter}
            onChange={(event) => changeDashboardFilter("cohortFilter", event.target.value)}
          >
            <option>All cohorts</option>
            <option>Trial</option>
            <option>Non-trial</option>
          </select>
        </label>
        <span className="currency-chip" aria-label="Currency is INR">
          INR only
        </span>
        {customDateError && (
          <span className="filter-error" role="alert">
            Start date must not be after end date.
          </span>
        )}
      </div>
      <section className="stats-grid" aria-label="Platform key metrics">
        <Stat
          label="Registered companies"
          value={String(filteredCompanies.length)}
          note={
            String(filteredCompanies.filter((item) => item.status === "Provisioning").length) +
            " provisioning in range"
          }
          href={!customDateError ? directoryHref : undefined}
        />
        <Stat
          label="Active companies"
          value={String(active)}
          note={String(trials) + " trial, " + String(suspended) + " suspended"}
          href={!customDateError ? companyDirectoryHrefFor({ status: "Active" }) : undefined}
        />
        <Stat
          label="Active subscriptions"
          value={String(activeSubscriptions.length)}
          note={
            "Filtered subscription sample · " + String(matchedSubscriptions.length) + " matched"
          }
          href={!customDateError ? subscriptionHrefFor("Active") : undefined}
        />
        <Stat
          label="Monthly recurring revenue"
          value={money.format(mrr)}
          note="Illustrative active subscriptions, annual term normalized, INR"
          href={!customDateError ? subscriptionHrefFor("Active") : undefined}
        />
        <Stat
          label="ARR run rate"
          value={money.format(mrr * 12)}
          note="Illustrative annualized MRR"
          href={!customDateError ? subscriptionHrefFor("Active") : undefined}
        />
      </section>
      <div className="secondary-kpi-strip">
        <div>
          <span>Trial-to-paid conversion</span>
          <strong>Unavailable</strong>
          <small>Historical trial cohorts are not included</small>
        </div>
        <div>
          <span>Subscription churn</span>
          <strong>Unavailable</strong>
          <small>Lifecycle history is not included</small>
        </div>
      </div>
      <div className="dashboard-grid primary-panels">
        <MiniChart
          title="Subscription revenue"
          note="Illustrative subscription plan amounts · INR"
        />
        <section className="panel action-panel">
          <div className="panel-heading">
            <div>
              <h3>Action center</h3>
              <p>{openActions} items need platform attention</p>
            </div>
            <span className="count-badge">{openActions}</span>
          </div>
          <div className="action-list">
            {actions.map((item, index) => (
              <Link className="action-item" href={item.href} key={item.label}>
                <span className={`action-icon action-${index % 5}`}>
                  <Icon
                    name={
                      ["warning", "refresh", "card", "workflow", "message"][index % 5] ?? "grid"
                    }
                    size={16}
                  />
                </span>
                <span className="action-copy">
                  <strong>{item.label}</strong>
                  <small>{item.detail}</small>
                </span>
                <span className="action-count">{index === 0 ? "6d" : index === 2 ? "1" : "›"}</span>
              </Link>
            ))}
          </div>
          <Link className="text-link" href={directoryHref}>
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
            <Link href={directoryHref} className="quiet-link">
              View directory <Icon name="arrow" size={13} />
            </Link>
          </div>
          <div className="lifecycle-bar">
            <span style={{ width: `${(active / Math.max(filteredCompanies.length, 1)) * 100}%` }} />
            <span style={{ width: `${(trials / Math.max(filteredCompanies.length, 1)) * 100}%` }} />
            <span
              style={{
                width: `${(graceAndProvisioning / Math.max(filteredCompanies.length, 1)) * 100}%`,
              }}
            />
            <span
              style={{ width: `${(suspended / Math.max(filteredCompanies.length, 1)) * 100}%` }}
            />
          </div>
          <div className="distribution-legend">
            {customDateError ? (
              <span>
                Active <b>{active}</b>
              </span>
            ) : (
              <Link href={companyDirectoryHrefFor({ status: "Active" })}>
                <i className="dot green" />
                Active <b>{active}</b>
              </Link>
            )}
            {customDateError ? (
              <span>
                Trial <b>{trials}</b>
              </span>
            ) : (
              <Link href={companyDirectoryHrefFor({ status: "Trial" })}>
                <i className="dot blue" />
                Trial <b>{trials}</b>
              </Link>
            )}
            {customDateError ? (
              <span>
                Grace / provisioning <b>{graceAndProvisioning}</b>
              </span>
            ) : (
              <Link href={companyDirectoryStatusesHref(["Grace", "Provisioning"])}>
                <i className="dot amber" />
                Grace / provisioning <b>{graceAndProvisioning}</b>
              </Link>
            )}
            {customDateError ? (
              <span>
                Suspended <b>{suspended}</b>
              </span>
            ) : (
              <Link href={companyDirectoryHrefFor({ status: "Suspended" })}>
                <i className="dot red" />
                Suspended <b>{suspended}</b>
              </Link>
            )}
          </div>
          <div className="plan-split">
            {customDateError ? (
              <div>
                <span>Starter</span>
                <b>{filteredCompanies.filter((company) => company.plan === "Starter").length}</b>
                <small>companies</small>
              </div>
            ) : (
              <Link href={companyDirectoryHrefFor({ plan: "Starter" })}>
                <span>Starter</span>
                <b>{filteredCompanies.filter((company) => company.plan === "Starter").length}</b>
                <small>companies</small>
              </Link>
            )}
            {customDateError ? (
              <div>
                <span>Growth</span>
                <b>{filteredCompanies.filter((company) => company.plan === "Growth").length}</b>
                <small>companies</small>
              </div>
            ) : (
              <Link href={companyDirectoryHrefFor({ plan: "Growth" })}>
                <span>Growth</span>
                <b>{filteredCompanies.filter((company) => company.plan === "Growth").length}</b>
                <small>companies</small>
              </Link>
            )}
            {customDateError ? (
              <div>
                <span>Business</span>
                <b>{filteredCompanies.filter((company) => company.plan === "Business").length}</b>
                <small>companies</small>
              </div>
            ) : (
              <Link href={companyDirectoryHrefFor({ plan: "Business" })}>
                <span>Business</span>
                <b>{filteredCompanies.filter((company) => company.plan === "Business").length}</b>
                <small>company</small>
              </Link>
            )}
            {customDateError ? (
              <div>
                <span>Enterprise</span>
                <b>{filteredCompanies.filter((company) => company.plan === "Enterprise").length}</b>
                <small>companies</small>
              </div>
            ) : (
              <Link href={companyDirectoryHrefFor({ plan: "Enterprise" })}>
                <span>Enterprise</span>
                <b>{filteredCompanies.filter((company) => company.plan === "Enterprise").length}</b>
                <small>company</small>
              </Link>
            )}
          </div>
        </section>
        <section className="panel health-panel">
          <div className="panel-heading">
            <div>
              <h3>Service availability</h3>
              <p>Operational telemetry state</p>
            </div>
            <Link href="/super-admin/health" className="quiet-link">
              Open health <Icon name="arrow" size={13} />
            </Link>
          </div>
          <div className="health-list">
            {[
              "Application & API",
              "PostgreSQL",
              "Redis & queues",
              "Object storage",
              "Email delivery",
              "Billing provider",
            ].map((label) => (
              <div className="health-row" key={label}>
                <span className="health-symbol">
                  <Icon
                    name={
                      label === "PostgreSQL"
                        ? "database"
                        : label === "Redis & queues"
                          ? "queue"
                          : "pulse"
                    }
                    size={15}
                  />
                </span>
                <span>{label}</span>
                <Badge>Monitoring not connected</Badge>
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
            <Link href={directoryHref} className="quiet-link">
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
                {filteredCompanies
                  .slice()
                  .sort((a, b) => Date.parse(b.registered) - Date.parse(a.registered))
                  .slice(0, 4)
                  .map((company) => (
                    <tr
                      key={company.id}
                      onClick={() =>
                        setDrawer({
                          id: company.id,
                          name: company.name,
                          plan: company.plan,
                          status: company.status,
                          owner: company.owner,
                        })
                      }
                    >
                      <td>
                        <span className="company-cell">
                          <span className="company-avatar">{company.name.slice(0, 1)}</span>
                          <span>
                            <strong>{company.name}</strong>
                            <small>{company.id}</small>
                          </span>
                        </span>
                      </td>
                      <td>{company.plan}</td>
                      <td>
                        <Badge>{company.status}</Badge>
                      </td>
                      <td>{company.registered}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="panel renewal-panel">
          <div className="panel-heading">
            <div>
              <h3>Upcoming renewals</h3>
              <p>Next 30 days · subscription records</p>
            </div>
            <Link href={subscriptionHrefFor(undefined, 30)} className="quiet-link">
              View subscriptions <Icon name="arrow" size={13} />
            </Link>
          </div>
          {upcomingRenewals.slice(0, 3).map((item) => (
            <div className="renewal-row" key={item.id}>
              <div className="renewal-date">
                <b>{item.renewal.split(" ")[0]}</b>
                <small>{item.renewal.split(" ")[1]}</small>
              </div>
              <div className="renewal-copy">
                <strong>{item.company}</strong>
                <small>
                  {item.plan} · {item.amount} / {item.interval.toLowerCase()}
                </small>
              </div>
              <Badge>{item.status}</Badge>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}

function Analytics() {
  const [period, setPeriod] = useState("Last 30 days");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [planFilter, setPlanFilter] = useState("All plans");
  const [lifecycleFilter, setLifecycleFilter] = useState("All lifecycles");
  const [intervalFilter, setIntervalFilter] = useState("All intervals");
  const [cohortFilter, setCohortFilter] = useState("All cohorts");
  const analyticsFilterState = {
    period,
    dateFrom,
    dateTo,
    planFilter,
    lifecycleFilter,
    intervalFilter,
    cohortFilter,
  };
  const syncAnalyticsFilters = (next: typeof analyticsFilterState, push: boolean) => {
    setPeriod(next.period);
    setDateFrom(next.dateFrom);
    setDateTo(next.dateTo);
    setPlanFilter(next.planFilter);
    setLifecycleFilter(next.lifecycleFilter);
    setIntervalFilter(next.intervalFilter);
    setCohortFilter(next.cohortFilter);
    const params = new URLSearchParams();
    if (next.period !== "Last 30 days") params.set("period", next.period);
    if (next.planFilter !== "All plans") params.set("plan", next.planFilter);
    if (next.lifecycleFilter !== "All lifecycles") params.set("lifecycle", next.lifecycleFilter);
    if (next.intervalFilter !== "All intervals") params.set("interval", next.intervalFilter);
    if (next.cohortFilter !== "All cohorts") params.set("cohort", next.cohortFilter);
    if (next.period === "Custom" && next.dateFrom) params.set("from", next.dateFrom);
    if (next.period === "Custom" && next.dateTo) params.set("to", next.dateTo);
    const url = window.location.pathname + (params.size ? "?" + params.toString() : "");
    window.history[push ? "pushState" : "replaceState"](
      { ...window.history.state, analyticsFilters: true },
      "",
      url,
    );
  };
  const changeAnalyticsFilter = (
    key: keyof typeof analyticsFilterState,
    value: string,
    push = true,
  ) => {
    syncAnalyticsFilters({ ...analyticsFilterState, [key]: value }, push);
  };
  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(window.location.search);
      const periods = [
        "Today",
        "Yesterday",
        "Last 7 days",
        "Last 30 days",
        "Last 90 days",
        "This month",
        "Last month",
        "This quarter",
        "This year",
        "Custom",
      ];
      const plan = params.get("plan");
      const lifecycle = params.get("lifecycle");
      const interval = params.get("interval");
      const cohort = params.get("cohort");
      const validDate = (value: string | null) =>
        value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "";
      syncAnalyticsFilters(
        {
          period: periods.includes(params.get("period") ?? "")
            ? params.get("period")!
            : "Last 30 days",
          dateFrom: validDate(params.get("from")),
          dateTo: validDate(params.get("to")),
          planFilter: plans.some((item) => item.name === plan) ? plan! : "All plans",
          lifecycleFilter: companies.some((item) => item.status === lifecycle)
            ? lifecycle!
            : "All lifecycles",
          intervalFilter: ["Monthly", "Annual"].includes(interval ?? "")
            ? interval!
            : "All intervals",
          cohortFilter: ["Trial", "Non-trial"].includes(cohort ?? "") ? cohort! : "All cohorts",
        },
        false,
      );
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const today = new Date();
  const dayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const dayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const ranges: Record<string, [number, number]> = {
    Today: [dayStart.getTime(), dayEnd.getTime() - 1],
    Yesterday: [dayStart.getTime() - 86_400_000, dayStart.getTime() - 1],
    "Last 7 days": [dayStart.getTime() - 6 * 86_400_000, dayEnd.getTime() - 1],
    "Last 30 days": [dayStart.getTime() - 29 * 86_400_000, dayEnd.getTime() - 1],
    "Last 90 days": [dayStart.getTime() - 89 * 86_400_000, dayEnd.getTime() - 1],
    "This month": [
      new Date(today.getFullYear(), today.getMonth(), 1).getTime(),
      dayEnd.getTime() - 1,
    ],
    "Last month": [
      new Date(today.getFullYear(), today.getMonth() - 1, 1).getTime(),
      new Date(today.getFullYear(), today.getMonth(), 1).getTime() - 1,
    ],
    "This quarter": [
      new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1).getTime(),
      dayEnd.getTime() - 1,
    ],
    "This year": [new Date(today.getFullYear(), 0, 1).getTime(), dayEnd.getTime() - 1],
  };
  const dateBounds =
    period === "Custom"
      ? [
          dateFrom ? Date.parse(dateFrom) : Number.NEGATIVE_INFINITY,
          dateTo ? Date.parse(dateTo) + 86_399_999 : Number.POSITIVE_INFINITY,
        ]
      : (ranges[period] ?? [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]);
  const invalidDateRange = period === "Custom" && dateFrom && dateTo && dateFrom > dateTo;
  const registered = companies.filter((company) => {
    const registeredAt = Date.parse(company.registered);
    return (
      (planFilter === "All plans" || company.plan === planFilter) &&
      (lifecycleFilter === "All lifecycles" || company.status === lifecycleFilter) &&
      !Number.isNaN(registeredAt) &&
      registeredAt >= dateBounds[0]! &&
      registeredAt <= dateBounds[1]!
    );
  });
  const registeredCompanyIds = new Set<string>(registered.map((company) => company.id));
  const registeredCompanyNames = new Set<string>(registered.map((company) => company.name));
  const selectedSubscriptions = subscriptions.filter(
    (subscription) =>
      registeredCompanyNames.has(subscription.company) &&
      (intervalFilter === "All intervals" || subscription.interval === intervalFilter) &&
      (cohortFilter === "All cohorts" ||
        (cohortFilter === "Trial"
          ? subscription.status === "Trial"
          : subscription.status !== "Trial")),
  );
  const activeSubscriptions = selectedSubscriptions.filter(
    (subscription) => subscription.status === "Active",
  );
  const monthlyRecurringRevenue = activeSubscriptions.reduce((sum, subscription) => {
    const amount = Number(subscription.amount.replace(/[^\d.]/g, ""));
    return sum + (subscription.interval === "Annual" ? amount / 12 : amount);
  }, 0);
  const money = (amount: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount);
  const selectedUsage = sections.usage!.rows.filter(
    (row) =>
      registeredCompanyIds.has(row.id) && (planFilter === "All plans" || row.plan === planFilter),
  );
  const sumUsage = (key: string, unit: string) => {
    const total = selectedUsage.reduce((sum, row) => {
      const rawValue = (row[key] ?? "0").split("/")[0]?.trim() ?? "0";
      const raw = Number.parseFloat(rawValue);
      return sum + (/[kK]/.test(rawValue) ? raw * 1000 : raw);
    }, 0);
    return unit === "GB"
      ? `${total.toFixed(1)} GB`
      : unit === "k"
        ? `${(total / 1000).toFixed(1)}k`
        : String(total);
  };
  const exportSummary = () => {
    const values = [
      ["Metric", "Value"],
      ["Reporting period", period],
      ["Plan filter", planFilter],
      ["Company lifecycle", lifecycleFilter],
      ["Billing interval", intervalFilter],
      ["Subscription cohort", cohortFilter],
      ["New registrations", String(registered.length)],
      ["Active subscriptions", String(activeSubscriptions.length)],
      ["Illustrative MRR (INR)", money(monthlyRecurringRevenue)],
      ["Storage", sumUsage("storage", "GB")],
      ["Email usage", sumUsage("email", "k")],
      ["API usage", sumUsage("api", "k")],
    ];
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([values.map((row) => row.map(csvCell).join(",")).join("\n")], {
        type: "text/csv;charset=utf-8",
      }),
    );
    link.download = "platform-analytics-demo.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return (
    <main className="page-content">
      <PageHeading
        eyebrow="OVERVIEW / BUSINESS INTELLIGENCE"
        title="Platform analytics"
        description="Aggregate platform acquisition, subscription and usage indicators. Tenant customer revenue is excluded."
      />
      <div className="toolbar analytics-filters">
        <span className="filter-label">Registration period</span>
        <select
          aria-label="Registration period"
          value={period}
          onChange={(event) => changeAnalyticsFilter("period", event.target.value)}
        >
          <option>Today</option>
          <option>Yesterday</option>
          <option>Last 7 days</option>
          <option>Last 30 days</option>
          <option>Last 90 days</option>
          <option>This month</option>
          <option>Last month</option>
          <option>This quarter</option>
          <option>This year</option>
          <option>Custom</option>
        </select>
        {period === "Custom" && (
          <div className="dashboard-custom-dates">
            <label>
              From
              <input
                type="date"
                value={dateFrom}
                onChange={(event) => changeAnalyticsFilter("dateFrom", event.target.value, false)}
              />
            </label>
            <label>
              To
              <input
                type="date"
                value={dateTo}
                onChange={(event) => changeAnalyticsFilter("dateTo", event.target.value, false)}
              />
            </label>
          </div>
        )}
        <span className="filter-label">Plan</span>
        <select
          aria-label="Filter by plan"
          value={planFilter}
          onChange={(event) => changeAnalyticsFilter("planFilter", event.target.value)}
        >
          <option>All plans</option>
          {plans.map((plan) => (
            <option key={plan.id}>{plan.name}</option>
          ))}
        </select>
        <span className="filter-label">Lifecycle</span>
        <select
          aria-label="Filter registrations by company lifecycle"
          value={lifecycleFilter}
          onChange={(event) => changeAnalyticsFilter("lifecycleFilter", event.target.value)}
        >
          <option>All lifecycles</option>
          {[...new Set(companies.map((company) => company.status))].map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
        <span className="filter-label">Billing interval</span>
        <select
          aria-label="Filter by billing interval"
          value={intervalFilter}
          onChange={(event) => changeAnalyticsFilter("intervalFilter", event.target.value)}
        >
          <option>All intervals</option>
          <option>Monthly</option>
          <option>Annual</option>
        </select>
        <span className="filter-label">Cohort</span>
        <select
          aria-label="Filter by subscription cohort"
          value={cohortFilter}
          onChange={(event) => changeAnalyticsFilter("cohortFilter", event.target.value)}
        >
          <option>All cohorts</option>
          <option>Trial</option>
          <option>Non-trial</option>
        </select>
        <span className="currency-chip">INR only</span>
        {invalidDateRange && (
          <span className="filter-error" role="alert">
            Start date must not be after end date.
          </span>
        )}
        <button className="secondary-button" onClick={exportSummary}>
          <Icon name="download" size={15} /> Export summary
        </button>
      </div>
      <div className="stats-grid analytics-stats">
        <Stat
          label="New company registrations"
          value={String(registered.length)}
          note={`${period} · demo records`}
        />
        <Stat
          label="Active subscriptions"
          value={String(activeSubscriptions.length)}
          note={`${planFilter} · ${intervalFilter} · ${cohortFilter} cohort`}
        />
        <Stat
          label="MRR (illustrative)"
          value={money(monthlyRecurringRevenue)}
          note="Annual subscriptions normalized · INR"
        />
        <Stat label="Trial conversion" value="—" note="Historical cohort data unavailable" />
        <Stat label="Monthly churn" value="—" note="Lifecycle history unavailable" />
        <Stat label="Renewal performance" value="—" note="Renewal outcomes unavailable" />
      </div>
      <div className="dashboard-grid analytics-panels">
        <MiniChart
          title="Subscription revenue trend"
          note="Static illustrative series; not recalculated by filters"
        />
        <MiniChart
          title="Company acquisition"
          note="Static illustrative series; not live registration telemetry"
        />
      </div>
      <div className="dashboard-grid secondary-panels">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Adoption by subscription plan</h3>
              <p>
                {planFilter === "All plans"
                  ? "Companies across demo plans"
                  : `Selected plan · ${planFilter}`}
              </p>
            </div>
          </div>
          {plans
            .filter((plan) => planFilter === "All plans" || plan.name === planFilter)
            .map((plan) => {
              const count = registered.filter((company) => company.plan === plan.name).length;
              const share = registered.length ? (count / registered.length) * 100 : 0;
              return (
                <div className="usage-track-row" key={plan.id}>
                  <span>{plan.name}</span>
                  <div className="usage-track">
                    <i style={{ width: `${share}%` }} />
                  </div>
                  <b>{count} companies</b>
                </div>
              );
            })}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>Operational consumption</h3>
              <p>
                {planFilter === "All plans"
                  ? "Authorized aggregate usage estimates"
                  : `Filtered to ${planFilter}`}
              </p>
            </div>
          </div>
          <div className="metric-lines">
            {[
              ["Storage", sumUsage("storage", "GB")],
              ["Email sent", sumUsage("email", "k")],
              ["API requests", sumUsage("api", "k")],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <p className="muted-note">
            Totals are sample tenant summaries. Trial conversion, churn and renewal outcomes require
            historical events not in the demo data.
          </p>
        </section>
      </div>
    </main>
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
  const [customSettings, setCustomSettings] = useState<PlatformRow[]>([]);
  const [settingsStorageReady, setSettingsStorageReady] = useState(false);
  const [settingDialogOpen, setSettingDialogOpen] = useState(false);
  const [tenantPreviews, setTenantPreviews] = useState<PlatformRow[]>([]);
  const [tenantDialogOpen, setTenantDialogOpen] = useState(false);
  const section = useMemo(
    () =>
      isSettings
        ? { ...baseSection, rows: [...customSettings, ...baseSection.rows] }
        : isCompanies
          ? { ...baseSection, rows: [...tenantPreviews, ...baseSection.rows] }
          : baseSection,
    [baseSection, customSettings, isCompanies, isSettings, tenantPreviews],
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
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [sort, setSort] = useState<TableSort[]>([]);
  const [visible, setVisible] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [columnOpen, setColumnOpen] = useState(false);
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

  useEffect(() => {
    if (!isSettings) return;
    try {
      setCustomSettings(parsePlatformSettings(localStorage.getItem(platformSettingsStorageKey)));
    } catch {
      setCustomSettings([]);
    }
    setSettingsStorageReady(true);
  }, [isSettings]);

  useEffect(() => {
    if (!isCompanies) return;
    try {
      setTenantPreviews(parseTenantPreviewRows(localStorage.getItem(tenantPreviewStorageKey)));
    } catch {
      setTenantPreviews([]);
    }
  }, [isCompanies]);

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
  const tenantAccessOptions = [
    ...companies.map((company) => ({
      id: company.id,
      name: company.name,
      slug: company.slug,
      plan: company.plan,
    })),
  ];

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
  const addSetting = (draft: PlatformSettingDraft) => {
    const row = createPlatformSettingRow(
      draft,
      `setting_custom_${crypto.randomUUID()}`,
      new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date()),
    );
    const nextSettings = [row, ...customSettings];
    setCustomSettings(nextSettings);
    setSettingDialogOpen(false);
    setTableQuery("");
    setAppliedQuery("");
    setQuickFilters({});
    setGroups([]);
    setSort([]);
    setPage(1);
    setSelectedIds([]);
    setSelectedPreset("");
    setSelectedView("");
    updateUrl(
      { ...currentState.current, query: "", quick: {}, groups: [], sort: [], page: 1 },
      false,
    );
    try {
      localStorage.setItem(platformSettingsStorageKey, JSON.stringify(nextSettings));
      setToast("Setting added and saved in this browser only.");
    } catch {
      setToast("Setting added for this session; browser storage is unavailable.");
    }
  };
  const addTenantPreview = (draft: TenantPreviewDraft) => {
    const slug = tenantWorkspaceSlug(draft.company);
    const row = createTenantPreviewRow(
      draft,
      `tenant_preview_${crypto.randomUUID()}`,
      slug,
      new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date()),
    );
    const nextTenants = [row, ...tenantPreviews];
    setTenantPreviews(nextTenants);
    setTenantDialogOpen(false);
    setTableQuery("");
    setAppliedQuery("");
    setQuickFilters({});
    setGroups([]);
    setSort([]);
    setPage(1);
    setSelectedIds([]);
    setSelectedPreset("");
    setSelectedView("");
    updateUrl(
      { ...currentState.current, query: "", quick: {}, groups: [], sort: [], page: 1 },
      false,
    );
    try {
      localStorage.setItem(tenantPreviewStorageKey, JSON.stringify(nextTenants));
      setToast("Tenant preview added and saved in this browser only.");
    } catch {
      setToast("Tenant preview added for this session; browser storage is unavailable.");
    }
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
  const applyGroups = (next: FilterGroup[]) => {
    setSelectedPreset("");
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    const validGroups = pruneEmptyGroups(next);
    setGroups(validGroups);
    setPage(1);
    setFilterOpen(false);
    updateUrl({ ...currentState.current, groups: validGroups, page: 1 });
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
    link.download = slug[0] + "-demo-metadata-" + scope + ".csv";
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

  return (
    <main className="page-content">
      <PageHeading
        eyebrow={
          navigation
            .find((group) => group.items.some((item) => item.slug === slug[0]))
            ?.label.toUpperCase() ?? "PLATFORM"
        }
        title={section.title}
        description={section.description}
        action={isSettings && !settingsStorageReady ? undefined : section.primaryAction}
        onAction={
          isSettings
            ? () => setSettingDialogOpen(true)
            : isCompanies
              ? () => setTenantDialogOpen(true)
              : openAction
        }
      />
      <div className="section-note">
        <span className="note-mark">i</span>
        <span>
          <strong>Demo metadata</strong> · Filtering runs in this browser against the complete
          fictional sample. It is not connected to an API or authorization service.
        </span>
      </div>
      {slug[0] === "modules" && (
        <TenantModuleAccessEditor tenants={tenantAccessOptions} setToast={setToast} />
      )}
      {slug[0] === "plans" && <PlanMatrix setDrawer={setDrawer} />}
      {slug[0] === "health" && (
        <div className="integration-state">
          <span className="health-symbol">
            <Icon name="pulse" />
          </span>
          <div>
            <strong>Monitoring not connected</strong>
            <p>
              Uptime, latency, error rate and dependency health are not available for filtering.
            </p>
          </div>
          <button
            className="secondary-button"
            onClick={() => openAction("Monitoring integration requirements")}
          >
            View requirements
          </button>
        </div>
      )}
      {slug[0] === "backups" && (
        <div className="integration-state">
          <span className="health-symbol">
            <Icon name="shield" />
          </span>
          <div>
            <strong>Restore actions are unavailable</strong>
            <p>
              Backup status is provider-managed. This console cannot request, verify or restore a
              snapshot.
            </p>
          </div>
        </div>
      )}
      <section className="panel data-panel">
        <div className="table-toolbar">
          <div className="table-count">
            <strong>{filtered.length}</strong> matching <span>·</span> {section.rows.length} demo
            records
          </div>
          <div className="table-controls filter-controls">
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
            <button
              className="secondary-button compact-button"
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen(true)}
            >
              Advanced filters{activeFilterCount ? " (" + activeFilterCount + ")" : ""}
            </button>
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
            <div className="column-menu-wrap">
              <button
                className="secondary-button compact-button"
                onClick={() => setColumnOpen(!columnOpen)}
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
            <button
              className="secondary-button compact-button export-button"
              onClick={() => exportRows("matching")}
            >
              Export matching
            </button>
            <button
              className="secondary-button compact-button export-button"
              onClick={() => exportRows("page")}
            >
              Export page
            </button>
            <button
              className="secondary-button compact-button export-button"
              disabled={!selectedRows.length}
              onClick={() => exportRows("selected")}
            >
              Export selected ({selectedRows.length})
            </button>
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
                  <th className="action-col">Action</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.id} onDoubleClick={() => setDrawer(row)}>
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
                    {activeColumns.map((column, index) => (
                      <td key={column.key}>
                        {index === 0 ? (
                          <button className="record-link" onClick={() => setDrawer(row)}>
                            {row[column.key] || "—"}
                            <Icon name="arrow" size={12} />
                          </button>
                        ) : column.key.toLowerCase().includes("status") ||
                          [
                            "state",
                            "verification",
                            "availability",
                            "alert",
                            "mfa",
                            "health",
                            "capability",
                          ].includes(column.key) ? (
                          <Badge>{row[column.key] || "—"}</Badge>
                        ) : (
                          row[column.key] || <span className="muted">—</span>
                        )}
                      </td>
                    ))}
                    <td>
                      <button
                        className="icon-button row-action"
                        aria-label={"Open " + row.id}
                        onClick={() => setDrawer(row)}
                      >
                        <Icon name="dots" size={17} />
                      </button>
                    </td>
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
            <strong>No matching records</strong>
            <p>
              {activeFilterCount
                ? activeFilterCount +
                  " filter" +
                  (activeFilterCount === 1 ? " is" : "s are") +
                  " applied. Adjust a condition or clear them to see the demo records."
                : "No records are available in this demo sample."}
            </p>
            {activeFilterCount > 0 && (
              <button className="quiet-button" onClick={clearFilters}>
                Clear all filters
              </button>
            )}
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
      {slug[0] === "support-access" && (
        <div className="security-callout">
          <Icon name="shield" />
          <div>
            <strong>Customer-authorized access only</strong>
            <p>
              Requests must identify a support ticket, named approver, narrow scope and expiry. No
              tenant login or impersonation is offered here.
            </p>
          </div>
        </div>
      )}
      {slug[0] === "audit" && (
        <div className="muted-note read-only-note">
          <Icon name="shield" size={15} /> Audit history is read-only. Event records cannot be
          edited or deleted.
        </div>
      )}
      {filterOpen && (
        <AdvancedFilterDrawer
          schema={schema}
          rows={section.rows}
          quickFilters={quickFilters}
          initial={groups}
          onApply={applyGroups}
          onClose={() => setFilterOpen(false)}
        />
      )}
      {settingDialogOpen && (
        <AddPlatformSettingDialog
          existingNames={section.rows.map((row) => row.setting ?? "")}
          onClose={() => setSettingDialogOpen(false)}
          onSave={addSetting}
        />
      )}
      {tenantDialogOpen && (
        <CreateTenantDialog
          existingCompanies={section.rows.map((row) => row.company ?? "")}
          existingSlugs={section.rows.map((row) => row.slug ?? "")}
          onClose={() => setTenantDialogOpen(false)}
          onSave={addTenantPreview}
        />
      )}
    </main>
  );
}

function TenantModuleAccessEditor({
  tenants,
  setToast,
}: {
  tenants: Array<{ id: string; name: string; slug: string; plan: string }>;
  setToast: (message: string) => void;
}) {
  const [tenantSlug, setTenantSlug] = useState("");
  const [draft, setDraft] = useState<TenantModuleAccessAssignment | null>(null);
  const [savedDraft, setSavedDraft] = useState("");
  const [error, setError] = useState("");
  const serializedDraft = draft ? JSON.stringify(draft) : "";
  const dirty = Boolean(tenantSlug && serializedDraft !== savedDraft);

  useEffect(() => {
    if (!tenantSlug) {
      setDraft(null);
      setSavedDraft("");
      setError("");
      return;
    }
    const assignment =
      readTenantModuleAssignment(tenantSlug) ??
      defaultTenantModuleAssignment(tenantSlug, readTenantOptionalFeatures(tenantSlug));
    setDraft(assignment);
    setSavedDraft(JSON.stringify(assignment));
    setError("");
  }, [tenantSlug]);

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
      return { moduleIds: [...moduleIds], featurePaths: [...featurePaths] };
    });
  };

  const updateFeature = (module: TenantWorkspaceModule, path: string, enabled: boolean) => {
    setDraft((current) => {
      if (!current || !current.moduleIds.includes(module.id)) return current;
      const featurePaths = new Set(current.featurePaths);
      if (enabled) featurePaths.add(path);
      else featurePaths.delete(path);
      return { ...current, featurePaths: [...featurePaths] };
    });
  };

  const save = () => {
    if (!tenantSlug || !draft) return;
    if (!saveTenantModuleAssignment(tenantSlug, draft)) {
      setError(
        "Could not save module access in this browser. Check browser cookie settings and try again.",
      );
      return;
    }
    const saved = JSON.stringify(draft);
    setSavedDraft(saved);
    setError("");
    setToast("Tenant module access saved. The matching open workspace updates within a second.");
  };

  return (
    <section className="panel tenant-module-access" aria-labelledby="tenant-module-access-title">
      <div className="tenant-module-access-heading">
        <div>
          <h2 id="tenant-module-access-title">Tenant module access</h2>
          <p>Select a tenant, then choose the modules and individual workspace pages it can use.</p>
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
          <button className="primary-button" type="button" onClick={save} disabled={!dirty}>
            Save access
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
          value={tenantSlug}
          disabled={dirty}
          onChange={(event) => setTenantSlug(event.target.value)}
        >
          <option value="">Select a tenant</option>
          {tenants.map((tenant) => (
            <option key={tenant.id} value={tenant.slug}>
              {tenant.name} · {tenant.plan}
            </option>
          ))}
        </select>
      </label>
      {!tenantSlug ? (
        <p className="tenant-module-empty">Choose a tenant to review its current module access.</p>
      ) : draft ? (
        <>
          <div className="tenant-module-grid">
            {tenantWorkspaceModules.map((module) => {
              const moduleEnabled = draft.moduleIds.includes(module.id);
              const selectedCount = module.features.filter((feature) =>
                draft.featurePaths.includes(feature.path),
              ).length;
              return (
                <fieldset className="tenant-module-card" key={module.id}>
                  <legend>
                    <label>
                      <input
                        type="checkbox"
                        checked={moduleEnabled}
                        disabled={module.id === "dashboard"}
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
                          disabled={!moduleEnabled || feature.path === "/dashboard"}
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
            Dashboard is required. Changes are stored in this browser and apply to the matching demo
            workspace.
          </p>
        </>
      ) : null}
      {error && (
        <p className="setting-form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function CreateTenantDialog({
  existingCompanies,
  existingSlugs,
  onClose,
  onSave,
}: {
  existingCompanies: string[];
  existingSlugs: string[];
  onClose: () => void;
  onSave: (draft: TenantPreviewDraft) => void;
}) {
  const dialogRef = useDialogFocus<HTMLElement>();
  const [company, setCompany] = useState("");
  const [owner, setOwner] = useState("");
  const [email, setEmail] = useState("");
  const [plan, setPlan] = useState("");
  const [error, setError] = useState("");
  const generatedSlug = tenantWorkspaceSlug(company);

  return (
    <div
      className="overlay dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="action-dialog setting-dialog"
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
        <span className="eyebrow">BROWSER-ONLY PREVIEW</span>
        <h2 id="tenant-dialog-title">Create tenant</h2>
        <p id="tenant-dialog-description">
          Add a sample tenant to this browser’s company list. This does not provision a live
          workspace or send an invitation.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const companyName = company.trim();
            const ownerName = owner.trim();
            const ownerEmail = email.trim().toLowerCase();
            const workspaceSlug = tenantWorkspaceSlug(companyName);
            if (!companyName || !ownerName || !ownerEmail || !plan) {
              setError("Complete all fields before creating the tenant preview.");
              return;
            }
            if (
              existingCompanies.some(
                (entry) => entry.trim().toLowerCase() === companyName.toLowerCase(),
              )
            ) {
              setError("A company with this name already exists.");
              return;
            }
            if (!workspaceSlug || existingSlugs.includes(workspaceSlug)) {
              setError(
                "This company name cannot create a unique workspace slug. Choose another name.",
              );
              return;
            }
            onSave({ company: companyName, owner: ownerName, email: ownerEmail, plan });
          }}
        >
          <div className="setting-form-fields">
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
                aria-describedby={error ? "tenant-dialog-error" : undefined}
              />
            </label>
            <label className="field-label" htmlFor="tenant-owner-name">
              Workspace owner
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
            <p className="tenant-slug-preview">
              Workspace slug: <strong>{generatedSlug}</strong>
            </p>
          )}
          {error && (
            <p className="setting-form-error" id="tenant-dialog-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-foot">
            <button className="secondary-button" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button" type="submit">
              Create tenant
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function AddPlatformSettingDialog({
  existingNames,
  onClose,
  onSave,
}: {
  existingNames: string[];
  onClose: () => void;
  onSave: (draft: PlatformSettingDraft) => void;
}) {
  const dialogRef = useDialogFocus<HTMLElement>();
  const [setting, setSetting] = useState("");
  const [current, setCurrent] = useState("");
  const [capability, setCapability] = useState<(typeof settingCapabilities)[number]>(
    settingCapabilities[0],
  );
  const [error, setError] = useState("");

  return (
    <div
      className="overlay dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="action-dialog setting-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setting-dialog-title"
        aria-describedby="setting-dialog-description"
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <div className="dialog-icon">
          <Icon name="settings" />
        </div>
        <button className="icon-button dialog-close" aria-label="Close dialog" onClick={onClose}>
          <Icon name="close" />
        </button>
        <span className="eyebrow">BROWSER-ONLY PREVIEW</span>
        <h2 id="setting-dialog-title">Add platform setting</h2>
        <p id="setting-dialog-description">
          This adds a row to this browser’s demo list. It will not change live platform
          configuration.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const name = setting.trim();
            const value = current.trim();
            if (!name || !value) {
              setError("Enter a setting name and current value.");
              return;
            }
            if (
              existingNames.some(
                (entry) => entry.trim().toLocaleLowerCase() === name.toLocaleLowerCase(),
              )
            ) {
              setError("A setting with this name already exists.");
              return;
            }
            onSave({ setting: name, current: value, capability });
          }}
        >
          <div className="setting-form-fields">
            <label className="field-label" htmlFor="setting-name">
              Setting name
              <input
                id="setting-name"
                autoComplete="off"
                maxLength={80}
                required
                value={setting}
                onChange={(event) => {
                  setSetting(event.target.value);
                  setError("");
                }}
                aria-describedby={error ? "setting-dialog-error" : undefined}
              />
            </label>
            <label className="field-label" htmlFor="setting-current-value">
              Current value
              <input
                id="setting-current-value"
                maxLength={200}
                required
                value={current}
                onChange={(event) => {
                  setCurrent(event.target.value);
                  setError("");
                }}
                aria-describedby={error ? "setting-dialog-error" : undefined}
              />
            </label>
            <label className="field-label" htmlFor="setting-capability">
              Availability
              <select
                id="setting-capability"
                value={capability}
                onChange={(event) => {
                  const selected = settingCapabilities.find(
                    (item) => item === event.currentTarget.value,
                  );
                  if (selected) setCapability(selected);
                }}
              >
                {settingCapabilities.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {error && (
            <p className="setting-form-error" id="setting-dialog-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-foot">
            <button className="secondary-button" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button" type="submit">
              Add setting
            </button>
          </div>
        </form>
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
  let row: PlatformRow | undefined;
  let label = "Resource";
  if (current === "companies") {
    const item = companies.find((entry) => entry.id === detailId || entry.slug === detailId);
    if (item) {
      row = { ...item };
      label = "Company";
    }
  }
  if (current === "plans") {
    const item = plans.find(
      (entry) => entry.id === detailId || entry.name.toLowerCase() === detailId.toLowerCase(),
    );
    if (item) {
      row = { ...item };
      label = "Subscription plan";
    }
  }
  if (current === "subscriptions") {
    const item = subscriptions.find((entry) => entry.id === detailId);
    if (item) {
      row = { ...item };
      label = "Subscription";
    }
  }
  if (current === "billing") {
    const item = invoices.find((entry) => entry.id === detailId || entry.number === detailId);
    if (item) {
      row = { ...item };
      label = "SaaS invoice";
    }
  }
  if (current === "tickets") {
    const item = sections.tickets!.rows.find((entry) => entry.id === detailId);
    if (item) {
      row = { ...item };
      label = "Support ticket";
    }
  }
  if (current === "payments") {
    const item = sections.payments!.rows.find((entry) => entry.id === detailId);
    if (item) {
      row = { ...item };
      label = "Billing transaction";
    }
  }
  if (!row)
    return (
      <main className="page-content">
        <PageHeading
          eyebrow="RESOURCE NOT FOUND"
          title="Record unavailable"
          description="This identifier is not included in the current fictional demo dataset."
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
              ? ["Overview", "Request details", "Assignment", "Related access grants", "History"]
              : ["Overview", "Provider events", "Audit history"];
  return (
    <main className="page-content detail-page">
      <div className="detail-back">
        <Link href={`/super-admin/${current}`}>
          ‹{" "}
          {current === "billing"
            ? "Billing & Invoices"
            : current === "support-access"
              ? "Support Access"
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
            {row.id} {row.slug ? `· ${row.slug}` : ""}
          </p>
        </div>
        <div className="resource-actions">
          <button
            className="secondary-button"
            onClick={() => setDrawer({ ...row, details: `Administrative metadata for ${title}` })}
          >
            More details
          </button>
          <button
            className="primary-button"
            onClick={() =>
              openAction(
                current === "companies"
                  ? "Preview company lifecycle action"
                  : current === "plans"
                    ? "Edit plan configuration preview"
                    : `Preview ${label.toLowerCase()} action`,
              )
            }
          >
            {current === "plans" ? "Edit plan preview" : "Preview action"}
          </button>
        </div>
      </div>
      <div className="detail-warning">
        <Icon name="shield" size={16} />
        <span>
          <strong>Platform metadata only.</strong> Private company leads, commercial invoices,
          customer payments and other tenant business records are not exposed.
        </span>
        <span className="demo-tag">DEMO</span>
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
      <div className="detail-content">
        <section className="detail-main panel">
          <div className="panel-heading">
            <div>
              <h3>{activeTab}</h3>
              <p>{detailDescription(activeTab, current)}</p>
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
                  note={row.version ? `Version ${row.version}` : "Plan metadata"}
                />
                <Stat
                  label={current === "companies" ? "Lifecycle" : "Current state"}
                  value={row.status ?? row.state ?? "—"}
                  note="Demo record state"
                />
                {current !== "companies" && (
                  <Stat
                    label="Billing"
                    value={row.amount ?? row.price ?? "—"}
                    note={row.interval ?? row.billing ?? "Illustrative contract"}
                  />
                )}
                <Stat
                  label="Next renewal"
                  value={row.renewal ?? row.due ?? "—"}
                  note="Date from sample data"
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
            <DetailTabBody {...{ activeTab, current, row, setDrawer, openAction }} />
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
                      value:
                        subscriptions.find((item) => item.company === title)?.id ??
                        "No linked subscription",
                      href: "/super-admin/subscriptions",
                    },
                    {
                      label: "Invoices",
                      value: String(invoices.filter((item) => item.company === title).length),
                      href: "/super-admin/billing",
                    },
                    {
                      label: "Support tickets",
                      value: String(
                        sections.tickets!.rows.filter((item) => item.company === title).length,
                      ),
                      href: "/super-admin/tickets",
                    },
                  ]
                : [
                    {
                      label: "Audit records",
                      value: "2 recent events",
                      href: "/super-admin/audit",
                    },
                    {
                      label: "Support access",
                      value: "No active grant",
                      href: "/super-admin/support-access",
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

function detailDescription(tab: string, area: string) {
  if (tab === "Overview")
    return "Administrative summary and safe metadata for this platform resource.";
  if (area === "companies" && tab === "Optional Features")
    return "Choose optional workspace features for this company.";
  if (area === "companies" && tab === "Users & Memberships")
    return "Identity and membership metadata only; this does not provide tenant employee administration.";
  if (tab.includes("Billing") || tab.includes("Invoice") || tab.includes("Payments"))
    return "CRMS subscription billing references only. Tenant commercial records are excluded.";
  if (tab === "Usage & Limits")
    return "Storage, email and API usage from the fictional sample dataset.";
  if (tab === "Access Grants" || tab.includes("access"))
    return "Time-limited, customer-approved support metadata. No impersonation capability is available.";
  return "Related platform metadata and history. Live provider and API events are not connected.";
}

function DetailTabBody({
  activeTab,
  current,
  row,
  setDrawer,
  openAction,
}: {
  activeTab: string;
  current: string;
  row: PlatformRow;
  setDrawer: (row: PlatformRow | null) => void;
  openAction: (title: string) => void;
}) {
  const company = companies.find((item) => item.name === row.company || item.name === row.name);
  const usage = company ? sections.usage!.rows.find((item) => item.id === company.id) : undefined;
  if (activeTab === "Optional Features" && current === "companies")
    return <TenantOptionalFeatures tenantKey={row.slug ?? ""} />;
  if (activeTab === "Provisioning History" && current === "companies")
    return (
      <RelatedRecords
        rows={jobs.filter((item) => item.tenant === row.name).map((item) => ({ ...item }))}
        empty="No provisioning jobs are associated with this demo company."
        setDrawer={setDrawer}
      />
    );
  if (
    (activeTab === "Billing History" && current === "companies") ||
    (activeTab === "Invoices" && current === "subscriptions")
  )
    return (
      <RelatedRecords
        rows={invoices
          .filter((item) => item.company === (row.company ?? row.name))
          .map((item) => ({ ...item }))}
        empty="No SaaS invoices are associated with this record."
        setDrawer={setDrawer}
      />
    );
  if (activeTab === "Support History" && current === "companies")
    return (
      <RelatedRecords
        rows={tickets.filter((item) => item.company === row.name).map((item) => ({ ...item }))}
        empty="No support tickets are associated with this demo company."
        setDrawer={setDrawer}
      />
    );
  if (
    (activeTab === "Access Grants" && current === "companies") ||
    (activeTab === "Related access grants" && current === "tickets")
  )
    return (
      <RelatedRecords
        rows={grants
          .filter((item) =>
            current === "tickets" ? item.ticket === row.id : item.company === row.name,
          )
          .map((item) => ({ ...item }))}
        empty="No support access grants are associated with this record."
        setDrawer={setDrawer}
      />
    );
  if (activeTab === "Subscriptions" && current === "plans")
    return (
      <RelatedRecords
        rows={subscriptions
          .filter((item) => item.plan === (row.name ?? row.plan))
          .map((item) => ({ ...item }))}
        empty="No demo subscriptions reference this plan."
        setDrawer={setDrawer}
      />
    );
  if (activeTab === "Payments" && current === "subscriptions")
    return (
      <RelatedRecords
        rows={sections
          .payments!.rows.filter((item) => item.company === row.company)
          .map((item) => ({ ...item }))}
        empty="No platform transaction records are associated with this subscription."
        setDrawer={setDrawer}
      />
    );
  if (activeTab === "Audit History" && current === "companies")
    return (
      <RelatedRecords
        rows={sections
          .audit!.rows.filter((item) => item.company === row.name)
          .map((item) => ({ ...item }))}
        empty="No audit events are present in this demo sample."
        setDrawer={setDrawer}
      />
    );
  if (activeTab === "Printable preview" && current === "billing")
    return (
      <div className="invoice-preview">
        <div>
          <b>CRMS</b>
          <small>Platform subscription invoice</small>
        </div>
        <h2>{row.number}</h2>
        <p>
          Issued to <strong>{row.company}</strong>
          <br />
          Subscription {row.subscription}
        </p>
        <div className="invoice-total">
          <span>Invoice total</span>
          <strong>{row.total}</strong>
        </div>
        <div className="muted-note">Illustrative printable layout · no document issued</div>
        <button className="secondary-button" onClick={() => window.print()}>
          <Icon name="download" size={14} /> Print preview
        </button>
      </div>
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
  if (activeTab === "Entitlements" || activeTab === "Change impact")
    return <PlanMatrix setDrawer={setDrawer} />;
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
    return (
      <div className="metadata-grid">
        {["name", "industry", "owner", "email", "registered"].map((key) => (
          <div key={key}>
            <span>{key}</span>
            <strong>{row[key] ?? "—"}</strong>
          </div>
        ))}
      </div>
    );
  if (activeTab === "Users & Memberships")
    return (
      <div className="membership-card">
        <span className="avatar">
          {(row.owner ?? "A")
            .split(" ")
            .map((name) => name[0])
            .join("")}
        </span>
        <div>
          <strong>{row.owner ?? "Company owner"}</strong>
          <small>{row.email ?? "owner@example.test"}</small>
        </div>
        <Badge>Owner · Active</Badge>
        <span className="muted-note">1 membership reference</span>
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
  if (
    activeTab.includes("Request") ||
    activeTab === "Assignment" ||
    activeTab.includes("access grants")
  )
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

function TenantOptionalFeatures({ tenantKey }: { tenantKey: string }) {
  const [serialsWarrantyEnabled, setSerialsWarrantyEnabled] = useState(false);
  useEffect(() => {
    setSerialsWarrantyEnabled(readTenantOptionalFeatures(tenantKey).includes("serials-warranty"));
  }, [tenantKey]);

  return (
    <div className="tenant-optional-features">
      <label className="tenant-optional-feature">
        <span>
          <strong>Serials &amp; warranty</strong>
          <small>Show Serial numbers &amp; warranty in this tenant’s Operations menu.</small>
        </span>
        <input
          type="checkbox"
          checked={serialsWarrantyEnabled}
          onChange={(event) => {
            const enabled = event.target.checked;
            saveTenantSerialsWarranty(tenantKey, enabled);
            setSerialsWarrantyEnabled(enabled);
          }}
          aria-label="Enable Serials and warranty for this tenant"
        />
      </label>
      <p className="muted-note">
        This demo setting is shared with the matching local workspace tenant.
      </p>
    </div>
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

function RecordDrawer({
  row,
  onClose,
  openAction,
}: {
  row: PlatformRow;
  onClose: () => void;
  openAction: (title: string) => void;
}) {
  const dialogRef = useDialogFocus<HTMLElement>();
  const preferred = Object.entries(row)
    .filter(([key]) => key !== "id")
    .slice(0, 12);
  const detailHref = row.id.startsWith("tnt_")
    ? `/super-admin/companies/${row.id}`
    : row.id.startsWith("plan_")
      ? `/super-admin/plans/${row.id}`
      : row.id.startsWith("sub_")
        ? `/super-admin/subscriptions/${row.id}`
        : row.id.startsWith("inv_")
          ? `/super-admin/billing/${row.id}`
          : row.id.startsWith("TKT-")
            ? `/super-admin/tickets/${row.id}`
            : row.id.startsWith("txn_")
              ? `/super-admin/payments/${row.id}`
              : undefined;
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
            <span className="eyebrow">PLATFORM RECORD</span>
            <h2>{row.name ?? row.company ?? row.title ?? row.subject ?? row.plan ?? row.id}</h2>
            <small>{row.id}</small>
          </div>
          <button className="icon-button" aria-label="Close details" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="drawer-body">
          <div className="detail-warning compact-warning">
            <Icon name="shield" size={15} />
            <span>Platform metadata only · Demo data</span>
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
          <div className="muted-note">
            This panel contains administrative metadata. Tenant business records and live provider
            payloads are not available.
          </div>
        </div>
        <div className="drawer-foot">
          <button className="secondary-button" onClick={onClose}>
            Close
          </button>
          {detailHref && (
            <Link className="secondary-button" href={detailHref}>
              Open full record
            </Link>
          )}
          <button
            className="primary-button"
            onClick={() => {
              onClose();
              openAction("Preview record action");
            }}
          >
            Preview action
          </button>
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

function SearchPalette({
  search,
  setSearch,
  setSearchOpen,
  globalResults,
}: {
  search: string;
  setSearch: (value: string) => void;
  setSearchOpen: (value: boolean) => void;
  globalResults: { title: string; detail: string; href: string; kind: string }[];
}) {
  const dialogRef = useDialogFocus<HTMLElement>();
  return (
    <div
      className="overlay palette-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setSearchOpen(false);
      }}
    >
      <section
        ref={dialogRef}
        className="search-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search platform resources"
      >
        <div className="palette-input">
          <Icon name="search" />
          <input
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search companies, subscriptions, invoices…"
          />
          <kbd>ESC</kbd>
          <button
            className="icon-button"
            aria-label="Close search"
            onClick={() => setSearchOpen(false)}
          >
            <Icon name="close" size={17} />
          </button>
        </div>
        <div className="palette-caption">AUTHORIZED PLATFORM RESOURCES</div>
        <div className="palette-results">
          {globalResults.length ? (
            globalResults.map((result) => (
              <Link
                key={`${result.kind}-${result.title}`}
                href={result.href}
                onClick={() => setSearchOpen(false)}
              >
                <span className="result-icon">
                  <Icon
                    name={
                      result.kind === "Company"
                        ? "building"
                        : result.kind === "Billing invoice"
                          ? "receipt"
                          : "refresh"
                    }
                    size={16}
                  />
                </span>
                <span>
                  <strong>{result.title}</strong>
                  <small>{result.detail}</small>
                </span>
                <em>{result.kind}</em>
                <Icon name="chevron" size={14} />
              </Link>
            ))
          ) : (
            <div className="empty-search">No matching platform resources</div>
          )}
        </div>
        <div className="palette-footer">
          <span>Platform resources only</span>
          <span>
            <kbd>Tab</kbd> to move through results
          </span>
          <span>
            <kbd>Ctrl</kbd> + <kbd>K</kbd> to search
          </span>
        </div>
      </section>
    </div>
  );
}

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
