"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type FormEvent,
  type RefObject,
  type ReactNode,
  type SetStateAction,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@crms/ui";
import { useRouter } from "next/navigation";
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
  demoEmployee,
  demoFontFamilies,
  demoFontOptions,
  demoPassword,
  demoTenantConfigStorageKey,
  defaultWorkspaceConfiguration,
  findDemoLogin,
  parseWorkspaceConfiguration,
  tenantConfigId,
  type DemoLogin,
  type DemoFontId,
  type DemoWorkspaceUser,
  type DemoWorkspaceConfiguration,
} from "./demo-tenant-config";

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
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
  if (["E-Invoice", "E-Way Bill", "Delivery challan", "Order", "Warranty"].includes(kind))
    return "operations";
  return "unavailable";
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

function defaultPathForModules(moduleIds: string[], tenantModules: string[]) {
  const enabled = new Set(moduleIds.filter((id) => tenantModules.includes(id)));
  const group = groups.find((item) => {
    if (["admin", "settings", "profile"].includes(item.id)) return false;
    const moduleId = item.id === "global-search" ? "reports" : (item.moduleId ?? item.id);
    return enabled.has(moduleId);
  });
  return group?.items[0]?.path ?? "/workspace/unavailable";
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

function formatMoney(value: number) {
  return value ? currency.format(value) : "—";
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
  const [tenantIndex, setTenantIndex] = useState(0);
  const [recordsByTenant, setRecordsByTenant] = useState<Record<number, DemoRecord[]>>({
    0: initialRecords,
    1: orchardRecords,
  });
  const [stampsByTenant, setStampsByTenant] = useState<Record<number, SignatureStamp[]>>({});
  const [invoiceFormOpen, setInvoiceFormOpen] = useState(false);
  const [modules, setModules] = useState<string[]>([...initialTenant.modules]);
  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState("All statuses");
  const [page, setPage] = useState(0);
  const [dialog, setDialog] = useState<"create" | "edit" | "detail" | "create-user" | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<DemoRecord | null>(null);
  const [selectedKind, setSelectedKind] = useState("Lead");
  const [toast, setToast] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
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

  const tenant = tenants[tenantIndex]!;
  const tenantConfigIdValue = tenantConfigId(tenant);
  const tenantConfiguration =
    workspaceConfig[tenantConfigIdValue] ?? defaultWorkspaceConfiguration()[tenantConfigIdValue]!;
  const currentUser = demoAccountForTenant(signedInUsername, tenantIndex, workspaceConfig);
  const role = currentUser?.role ?? "Employee";
  const records = recordsByTenant[tenantIndex] ?? [];
  const effectiveModules = modules.filter(
    (moduleId) => role === "Company admin" || currentUser?.modules.includes(moduleId),
  );
  const homePath = defaultPathForModules(effectiveModules, modules);
  const accent = tenantConfiguration.appearance.accent;
  const fontFamily = demoFontFamilies[tenantConfiguration.appearance.font];
  const visibleRecords =
    role === "Company admin"
      ? records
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
        modules.includes(module.id) && all.findIndex((item) => item.id === module.id) === index,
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
  const isSettings = path.startsWith("/settings/");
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
        : (groups.find((group) => group.id === activeGroup)?.moduleId ?? activeGroup);
  const visibleNavGroups = groups.filter((group) => {
    const moduleId = group.id === "global-search" ? "reports" : (group.moduleId ?? group.id);
    const included =
      (role === "Employee" && group.id === "settings") ||
      effectiveModules.includes(moduleId) ||
      group.items.some((item) => effectiveModules.includes(item.moduleId ?? moduleId));
    return included && !(role === "Employee" && group.id === "admin");
  });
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

  const updateTenantAppearance = (updates: Partial<(typeof tenantConfiguration)["appearance"]>) =>
    setWorkspaceConfig((current) => {
      const currentConfiguration = current[tenantConfigIdValue] ?? tenantConfiguration;
      return {
        ...current,
        [tenantConfigIdValue]: {
          ...currentConfiguration,
          appearance: { ...currentConfiguration.appearance, ...updates },
        },
      };
    });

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
    const available = new Set(assignableModules.map((item) => item.id));
    const grantedModules = Array.from(new Set(draft.modules)).filter((id) => available.has(id));
    if (!grantedModules.length) return "Select at least one module for this user.";

    setWorkspaceConfig((current) => {
      const currentConfiguration = current[tenantConfigIdValue] ?? tenantConfiguration;
      return {
        ...current,
        [tenantConfigIdValue]: {
          ...currentConfiguration,
          users: [
            ...currentConfiguration.users,
            { id: window.crypto.randomUUID(), name, email, modules: grantedModules },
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
    return defaultPathForModules(account.modules, tenants[account.tenantIndex]!.modules);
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
      router.replace(defaultPathForModules(currentUser.modules, modules));
    else if (!isAuthenticated && !isStarterPath) router.replace("/login");
  }, [authReady, currentUser, isAuthenticated, isStarterPath, modules, path, router]);

  const updateRecords = (transform: (current: DemoRecord[]) => DemoRecord[]) => {
    setRecordsByTenant((current) => ({
      ...current,
      [tenantIndex]: transform(current[tenantIndex] ?? []),
    }));
  };

  const changeTenant = (value: string) => {
    if (role === "Employee") return;
    const index = Number(value);
    const selectedTenant = tenants[index];
    if (!selectedTenant) return;
    setTenantIndex(index);
    setModules([...selectedTenant.modules]);
    setOrganization(organizationDefaults(selectedTenant));
    navigate("/dashboard");
  };

  const openCreate = (kind = "Lead") => {
    if (kind === "Tax invoice") {
      setInvoiceFormOpen(true);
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
    updateRecords((current) =>
      current.map((item) =>
        item.id === record.id ? { ...item, status, updated: "Just now" } : item,
      ),
    );
    setSelectedRecord({ ...record, status, updated: "Just now" });
    notify("Status updated in this demo view");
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
    (!effectiveModules.includes(activeModule) && path !== "/settings/profile") ||
    (role === "Employee" && isSettings && path !== "/settings/profile") ||
    (role !== "Company admin" && isAdmin)
  ) {
    return (
      <UnavailablePage tenantName={tenant.name} path={path} onBack={() => navigate(homePath)} />
    );
  }

  const pageDefinition = pageDefinitions[path];
  const isDashboard = path === "/dashboard";
  const isGlobalSearch = path === "/global-search";
  const isSettingsRoot = path === "/settings";
  const settingKey = settingKeyFromPath(path);
  const setting =
    settingsCategories.find((item) => item.key === settingKey) ?? settingsCategories[0]!;

  return (
    <div
      className="workspace-frame"
      style={{ "--workspace-accent": accent, "--workspace-font": fontFamily } as CSSProperties}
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
      {mobileNavOpen && (
        <button
          aria-label="Close navigation"
          className="mobile-scrim"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <aside
        className={`workspace-sidebar ${mobileNavOpen ? "is-mobile-open" : ""}`}
        aria-label="Main navigation"
      >
        <Link className="brand-lockup" href={homePath} aria-label="CRMS workspace home">
          <span className="brand-mark">C</span>
          <span>
            <strong>CRMS</strong>
            <small>COMPANY WORKSPACE</small>
          </span>
        </Link>
        <label className="tenant-picker-label" htmlFor="tenant-picker">
          WORKSPACE
        </label>
        <div className="tenant-picker-wrap">
          <span className="tenant-avatar">{tenant.initials}</span>
          {role === "Company admin" ? (
            <>
              <select
                id="tenant-picker"
                aria-label="Demo workspace"
                value={tenantIndex}
                onChange={(event) => changeTenant(event.target.value)}
              >
                {tenants.map((item, index) => (
                  <option key={item.name} value={index}>
                    {item.name}
                  </option>
                ))}
              </select>
              <span className="picker-caret" aria-hidden="true" />
            </>
          ) : (
            <strong className="tenant-picker-name">{tenant.name}</strong>
          )}
        </div>
        <div className="plan-row">
          <span>{tenant.plan} plan</span>
          <span className="demo-pill">DEMO</span>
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
                      : group.id === "global-search"
                        ? group.items
                        : group.items.filter((item) =>
                            effectiveModules.includes(item.moduleId ?? group.moduleId ?? group.id),
                          );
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
                          onClick={() => setMobileNavOpen(false)}
                        >
                          <span className="nav-icon" aria-hidden="true">
                            {item.icon ?? group.icon}
                          </span>
                          <span>{item.label}</span>
                        </Link>
                      </section>
                    ));
                  }
                  const isActive = activeGroup === group.id;
                  const hasSubitems = items.length > 1;
                  const expanded = isActive && hasSubitems;
                  return (
                    <section className={`nav-group ${isActive ? "active" : ""}`} key={group.id}>
                      <button
                        className="nav-group-trigger"
                        aria-expanded={hasSubitems ? expanded : undefined}
                        onClick={() => {
                          if (items.length === 1) navigate(items[0]!.path);
                          else if (isActive) navigate("/dashboard");
                          else navigate(items[0]?.path ?? "/dashboard");
                          setMobileNavOpen(false);
                        }}
                      >
                        <span className="nav-icon" aria-hidden="true">
                          {group.icon}
                        </span>
                        <span>{group.label}</span>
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
            onClick={() => setMobileNavOpen(true)}
          >
            ☰
          </button>
          <div className="crumbs">
            <span>
              {isDashboard ? "Workspace" : groups.find((group) => group.id === activeGroup)?.label}
            </span>
            <i>/</i>
            <strong>
              {isDashboard ? "Overview" : isSettingsRoot ? "Settings" : titleFor(path)}
            </strong>
          </div>
          <div className="topbar-actions">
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
                  className={`icon-button ${notificationsOpen ? "is-open" : ""}`}
                  aria-label="Notifications"
                  aria-expanded={notificationsOpen}
                  onClick={() => {
                    setNotificationsOpen(!notificationsOpen);
                    setProfileOpen(false);
                  }}
                >
                  <span aria-hidden="true">♧</span>
                  <i className="notification-dot" />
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
            {effectiveModules.includes("leads") && (
              <Button className="create-button" onClick={() => openCreate()}>
                <span aria-hidden="true">＋</span> Create
              </Button>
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
                        .map((id) => assignableModules.find((item) => item.id === id)?.label ?? id)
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
          ) : invoiceFormOpen && path === "/sales-documents/tax-invoices" ? (
            <TaxInvoiceForm
              stamps={stampsByTenant[tenantIndex] ?? []}
              onCancel={() => setInvoiceFormOpen(false)}
              onSave={(record) => {
                updateRecords((current) => [record, ...current]);
                setInvoiceFormOpen(false);
                notify("Tax invoice draft added to this demo view");
              }}
            />
          ) : isDashboard ? (
            <Dashboard
              records={activeRecords}
              userName={currentUser?.name ?? "Workspace user"}
              canLeads={effectiveModules.includes("leads")}
              canReports={effectiveModules.includes("reports")}
              canFinance={effectiveModules.includes("finance")}
              onOpen={openRecord}
              onCreate={openCreate}
              navigate={navigate}
            />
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
              accent={accent}
              setAccent={(value) => updateTenantAppearance({ accent: value })}
              font={tenantConfiguration.appearance.font}
              setFont={(value) => updateTenantAppearance({ font: value })}
              saved={savedSettings}
              setSaved={setSavedSettings}
              notify={notify}
            />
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
            />
          ) : (
            <UnavailablePage
              tenantName={tenant.name}
              path={path}
              onBack={() => navigate(homePath)}
            />
          )}
        </main>
      </div>

      {(dialog === "create" || dialog === "edit") && (
        <CreateDialog
          kind={selectedKind}
          record={dialog === "edit" ? (selectedRecord ?? undefined) : undefined}
          onClose={() => setDialog(null)}
          onSubmit={dialog === "edit" ? handleUpdateLead : handleCreate}
        />
      )}
      {dialog === "create-user" && (
        <CreateWorkspaceUserDialog
          onClose={() => setDialog(null)}
          modules={assignableModules}
          onCreateUser={createWorkspaceUser}
        />
      )}
      {dialog === "detail" && selectedRecord && (
        <RecordDialog
          record={records.find((item) => item.id === selectedRecord.id) ?? selectedRecord}
          onClose={() => setDialog(null)}
          onStatusChange={changeRecordStatus}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <span>✓</span>
          {toast}
        </div>
      )}
    </div>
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
    { label: "E-Invoice & E-Waybill", kinds: ["E-Invoice", "E-Way Bill"] },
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
          tracking, E-Invoice, and E-Waybill.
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
  canLeads,
  canReports,
  canFinance,
  onOpen,
  onCreate,
  navigate,
}: {
  records: DemoRecord[];
  userName: string;
  canLeads: boolean;
  canReports: boolean;
  canFinance: boolean;
  onOpen: (record: DemoRecord) => void;
  onCreate: (kind?: string) => void;
  navigate: (path: string) => void;
}) {
  const leads = records.filter((record) => record.kind === "Lead");
  const activeLeads = leads.filter(
    (record) => !["Converted", "Rejected", "Disqualified", "Deleted"].includes(record.status),
  );
  const pipelineTotal = activeLeads.reduce((sum, lead) => sum + lead.amount, 0);
  const followUps = leads
    .filter((lead) => ["Negotiation", "Quotation", "Contacted", "Pending"].includes(lead.status))
    .slice(0, 4);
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
          <Button onClick={() => onCreate("Lead")} className="primary-button">
            ＋ New lead
          </Button>
        )}
        {canReports && (
          <Button onClick={() => navigate("/reports/sales")}>
            View reports <span aria-hidden="true">↗</span>
          </Button>
        )}
      </PageHeading>
      {(canLeads || canFinance) && (
        <section className="metric-grid" aria-label="Workspace summary">
          {canLeads && (
            <Metric
              label="Open opportunities"
              value={String(activeLeads.length).padStart(2, "0")}
              note="Across active pipeline"
              icon="↗"
              tone="blue"
            />
          )}
          {canLeads && (
            <Metric
              label="Pipeline value"
              value={formatMoney(pipelineTotal)}
              note="Illustrative value"
              icon="◷"
              tone="violet"
            />
          )}
          {canLeads && (
            <Metric
              label="Follow-ups due"
              value={String(followUps.length).padStart(2, "0")}
              note="Needs a next step"
              icon="◷"
              tone="amber"
            />
          )}
          {canFinance && (
            <Metric
              label="Payments received"
              value={formatMoney(received)}
              note="This demo period"
              icon="₹"
              tone="green"
            />
          )}
        </section>
      )}
      {canLeads ? (
        <>
          <section className="dashboard-main-grid">
            <div className="panel action-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">KEEP THINGS MOVING</p>
                  <h2>My next actions</h2>
                </div>
                <Link href="/leads/follow-ups">
                  All follow-ups <span aria-hidden="true">→</span>
                </Link>
              </div>
              <div className="action-list">
                {followUps.map((lead, index) => (
                  <button className="action-row" key={lead.id} onClick={() => onOpen(lead)}>
                    <span
                      className={`action-priority priority-${index < 2 ? "high" : "normal"}`}
                      aria-hidden="true"
                    >
                      {index < 2 ? "!" : "•"}
                    </span>
                    <span className="action-main">
                      <strong>
                        {index === 0
                          ? "Send revised quotation"
                          : index === 1
                            ? "Confirm next meeting"
                            : "Follow up with contact"}
                      </strong>
                      <small>
                        {lead.name} <i>·</i> {lead.owner}
                      </small>
                    </span>
                    <span className="action-time">
                      {index === 0 ? "Today" : index === 1 ? "Today" : "Tomorrow"}
                    </span>
                    <span className="row-arrow">→</span>
                  </button>
                ))}
                {!followUps.length && (
                  <EmptyState
                    title="You’re all caught up"
                    text="New follow-ups will appear here."
                  />
                )}
              </div>
            </div>
            <div className="panel pipeline-panel">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">OPPORTUNITIES</p>
                  <h2>Pipeline overview</h2>
                </div>
                <button className="text-action" onClick={() => navigate("/leads/pipeline")}>
                  Open pipeline <span aria-hidden="true">→</span>
                </button>
              </div>
              <div className="pipeline-list">
                {primaryStages.slice(0, 6).map((stage) => {
                  const count = leads.filter((lead) => lead.status === stage).length;
                  const width = Math.max(
                    5,
                    Math.min(100, (count / Math.max(1, leads.length)) * 100),
                  );
                  return (
                    <div className="pipeline-stage" key={stage}>
                      <div>
                        <span>{stage}</span>
                        <strong>{count}</strong>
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
            <RecordsTable records={leads.slice(0, 4)} onOpen={onOpen} compact />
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
  icon: string;
  tone: string;
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`} aria-hidden="true">
        {icon}
      </div>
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
}) {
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
  if (path === "/leads/follow-ups")
    rows = rows.filter((row) =>
      ["Negotiation", "Quotation", "Contacted", "Pending"].includes(row.status),
    );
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
              ＋ New {definition.kind.toLowerCase()}
            </Button>
          )}
      </PageHeading>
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
      {view === "pipeline" ? (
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
          {path === "/operations/order-tracking" && <FulfillmentSteps />}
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
                <RecordsTable records={visibleRows} onOpen={onOpen} />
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
                    ＋ Add {definition.kind.toLowerCase()}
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
      {path.startsWith("/sales-documents/") && (
        <LinkedRecordChain records={records} onOpen={onOpen} />
      )}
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
      <label className="filter-search">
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
      <label className="lead-filter-select">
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
      <label className="lead-filter-select">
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
      <label className="lead-filter-select">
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
      <label className="lead-filter-select">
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
      <label className="lead-filter-select lead-page-size">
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
      <button className="export-button" onClick={onReset}>
        Clear
      </button>
      <button className="export-button" onClick={() => onExport(rows)}>
        ↓ Export
      </button>
      <Button className="primary-button lead-add-button" onClick={() => onCreate("Lead")}>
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
  compact = false,
}: {
  records: DemoRecord[];
  onOpen: (record: DemoRecord) => void;
  compact?: boolean;
}) {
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
              <td className="amount-cell">{formatMoney(record.amount)}</td>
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

function FulfillmentSteps() {
  const steps = [
    "Courier booking",
    "Device handover",
    "Customer onboarding",
    "Product received",
    "Training",
    "Feedback",
  ];
  return (
    <div className="fulfillment-strip">
      <p>FULFILLMENT FLOW</p>
      <div>
        {steps.map((step, index) => (
          <span className={index < 2 ? "complete" : index === 2 ? "current" : ""} key={step}>
            <i>{index < 2 ? "✓" : index + 1}</i>
            {step}
          </span>
        ))}
      </div>
      <small>Example stages only · configure actual process in Settings → Workflows</small>
    </div>
  );
}

function LinkedRecordChain({
  records,
  onOpen,
}: {
  records: DemoRecord[];
  onOpen: (record: DemoRecord) => void;
}) {
  const chain = records
    .filter((record) =>
      [
        "Lead",
        "Quotation",
        "Proforma invoice",
        "Tax invoice",
        "Payment",
        "Receipt",
        "Delivery challan",
        "Order",
        "Warranty",
      ].includes(record.kind),
    )
    .slice(0, 8);
  return (
    <section className="panel chain-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">CONNECTED RECORDS</p>
          <h2>Commercial record chain</h2>
        </div>
        <span className="demo-pill">DEMO</span>
      </div>
      <div className="record-chain">
        {chain.map((record, index) => (
          <button key={record.id} onClick={() => onOpen(record)}>
            <span className="chain-step">{index + 1}</span>
            <span>
              <strong>{record.kind}</strong>
              <small>
                {record.id} · {record.name}
              </small>
            </span>
            <i>→</i>
          </button>
        ))}
      </div>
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
          icon="₹"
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
                      {person.modules
                        .map(
                          (id) => availableModules.find((module) => module.id === id)?.label ?? id,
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
    fields: ["Item and description", "HSN code", "Quantity", "Unit", "Rate", "GST %", "Discount"],
  },
  { title: "Notes", fields: ["Notes"] },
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
  onCancel,
  onSave,
}: {
  stamps: SignatureStamp[];
  onCancel: () => void;
  onSave: (record: DemoRecord) => void;
}) {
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
    });
  };
  return (
    <>
      <PageHeading
        eyebrow="SALES DOCUMENTS"
        title="Create tax invoice"
        description="Enter invoice details and add any extra fields your company needs."
      />
      <form className="tax-invoice-form" onSubmit={submit}>
        <p className="settings-note">
          Demo draft only. Tax calculations and PDF generation are not connected.
        </p>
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
                    />
                  </label>
                ))}
              </div>
            ))}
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
  accent,
  setAccent,
  font,
  setFont,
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
  accent: string;
  setAccent: (color: string) => void;
  font: DemoFontId;
  setFont: (font: DemoFontId) => void;
  saved: Record<string, string>;
  setSaved: (saved: Record<string, string>) => void;
  notify: (message: string) => void;
}) {
  const save = () => {
    setSaved({
      ...saved,
      [setting.key]: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
    notify("Saved in this preview until you refresh");
  };
  const enabled = (id: string) => modules.includes(id);
  const toggleModule = (id: string) =>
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
          <span className="saved-label">Applied in this browser</span>
        ) : setting.key !== "users" && setting.key !== "modules" ? (
          <Button className="primary-button" onClick={save}>
            Save changes
          </Button>
        ) : null}
      </PageHeading>
      <div className="settings-layout">
        <nav className="settings-menu" aria-label="Company settings">
          {settingsCategories.map((category) => (
            <Link
              className={setting.key === category.key ? "active" : ""}
              href={settingPath(category.key)}
              key={category.key}
            >
              <span>{category.title}</span>
              <small>{category.description}</small>
            </Link>
          ))}
        </nav>
        <section className="panel settings-panel">
          <div className="settings-panel-title">
            <div>
              <p className="eyebrow">{setting.title.toUpperCase()}</p>
              <h2>{setting.title} settings</h2>
              <p>{setting.description}</p>
            </div>
            {saved[setting.key] && <span className="saved-label">Saved {saved[setting.key]}</span>}
          </div>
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
              <div className="settings-note full-span">
                Workspace identity is preview data. Domain verification and tenant provisioning are
                not connected.
              </div>
            </div>
          )}
          {setting.key === "appearance" && (
            <>
              <div
                className="appearance-preview"
                style={{ "--workspace-accent": accent } as CSSProperties}
              >
                <span className="brand-mark">{tenant.initials.slice(0, 1)}</span>
                <div>
                  <strong>{tenant.name}</strong>
                  <small>Workspace brand preview</small>
                </div>
              </div>
              <div className="color-options">
                <strong>Accent color</strong>
                <div>
                  {["#2358a7", "#1d766f", "#6543a5", "#b45a33"].map((color) => (
                    <button
                      key={color}
                      className={accent === color ? "selected" : ""}
                      style={{ background: color }}
                      aria-label={"Set accent color " + color}
                      onClick={() => setAccent(color)}
                    />
                  ))}
                </div>
              </div>
              <label className="field appearance-font-field">
                <span>Workspace font</span>
                <select
                  value={font}
                  onChange={(event) => setFont(event.target.value as DemoFontId)}
                >
                  {demoFontOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <p className="settings-note">
                Accent color and font apply immediately to this organization in this browser. Other
                users see them when they open or refresh the workspace in the same browser profile.
              </p>
            </>
          )}{" "}
          {setting.key === "modules" && (
            <div className="module-settings">
              {groups
                .filter((group) => !["admin", "global-search", "settings"].includes(group.id))
                .map((group) => (
                  <label key={group.id}>
                    <span className="module-icon">{group.icon}</span>
                    <span>
                      <strong>{group.label}</strong>
                      <small>
                        {tenant.modules.includes(group.id)
                          ? `Included in the ${tenant.plan} plan`
                          : `Not included in the ${tenant.plan} plan`}
                      </small>
                    </span>
                    <input
                      type="checkbox"
                      checked={enabled(group.id)}
                      disabled={!tenant.modules.includes(group.id)}
                      onChange={() => toggleModule(group.id)}
                      aria-label={`${enabled(group.id) ? "Disable" : "Enable"} ${group.label}`}
                    />
                  </label>
                ))}
              <p className="settings-note">
                Changes affect demo navigation only. Plan entitlements are not changed.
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
              <div className="workflow-preview">
                <h3>Fulfillment handoff</h3>
                <p>
                  Courier booking → Device handover → Customer onboarding → Product received →
                  Training → Feedback
                </p>
                <Button onClick={() => notify("Workflow editor preview only")}>
                  Edit handoff steps
                </Button>
              </div>
            </>
          )}
          {setting.key === "templates" && (
            <div className="template-list">
              {[
                "Quotation template",
                "Customer introduction",
                "Payment receipt",
                "Follow-up email",
              ].map((template) => (
                <div key={template}>
                  <span className="template-icon">▤</span>
                  <span>
                    <strong>{template}</strong>
                    <small>Sample template · preview only</small>
                  </span>
                  <Button onClick={() => notify(`${template} preview opened`)}>Preview</Button>
                </div>
              ))}
            </div>
          )}
          {setting.key === "integrations" && (
            <div className="integration-list">
              {[
                "Email delivery",
                "E-Invoice provider",
                "E-Way Bill provider",
                "Document storage",
              ].map((name) => (
                <div key={name}>
                  <span>
                    <strong>{name}</strong>
                    <small>No connection configured</small>
                  </span>
                  <span className="connection-state">Not connected</span>
                  <Button onClick={() => notify("Integration setup is not connected")}>
                    View setup
                  </Button>
                </div>
              ))}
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
  record,
  onClose,
  onSubmit,
}: {
  kind: string;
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
        <h2 id="create-title">{record ? "Edit lead" : `Add ${kind.toLowerCase()}`}</h2>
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
                  {kind} name <i>*</i>
                </span>
                <input name="name" required autoFocus placeholder="Record name" />
              </label>
              <label className="field">
                <span>Details</span>
                <input name="detail" placeholder="Type, location or note" />
              </label>
            </>
          )}
          {kind !== "Lead" && ["Quotation", "Tax invoice", "Payment"].includes(kind) && (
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
              {record ? "Save changes" : `Add demo ${kind.toLowerCase()}`}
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
      <section className="panel profile-settings-panel">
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
                <li key={id}>{availableModules.find((module) => module.id === id)?.label ?? id}</li>
              ))}
            </ul>
          ) : (
            <p>No modules are currently assigned to this account.</p>
          )}
        </div>
        <p className="settings-note">
          Your company administrator manages your account and module access in this demo workspace.
        </p>
      </section>
    </>
  );
}

function CreateWorkspaceUserDialog({
  onClose,
  modules,
  onCreateUser,
}: {
  onClose: () => void;
  modules: Array<{ id: string; label: string }>;
  onCreateUser: (draft: NewWorkspaceUser) => string | null;
}) {
  const [selectedModules, setSelectedModules] = useState(() =>
    modules
      .filter((module) => ["dashboard", "leads"].includes(module.id))
      .map((module) => module.id),
  );
  const [error, setError] = useState("");
  const toggleModule = (moduleId: string, checked: boolean) =>
    setSelectedModules((current) =>
      checked ? [...new Set([...current, moduleId])] : current.filter((id) => id !== moduleId),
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
          Choose which modules this user can see in the demo workspace.
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const message = onCreateUser({
              name: String(data.get("name") ?? ""),
              email: String(data.get("email") ?? ""),
              modules: selectedModules,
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
            <legend>Module access</legend>
            <div className="user-module-options">
              {modules.map((module) => (
                <label key={module.id}>
                  <input
                    type="checkbox"
                    checked={selectedModules.includes(module.id)}
                    onChange={(event) => toggleModule(module.id, event.target.checked)}
                  />
                  <span>{module.label}</span>
                </label>
              ))}
            </div>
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
}: {
  record: DemoRecord;
  onClose: () => void;
  onStatusChange: (record: DemoRecord, status: string) => void;
}) {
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
        </div>
        <dl className="detail-fields">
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
