import { readSubscriptionCode } from "./subscription-code.js";

export const tenantStatuses = ["active", "trial", "grace", "provisioning", "suspended"] as const;
export type TenantStatus = (typeof tenantStatuses)[number];
export const billingIntervals = ["monthly", "annual"] as const;
export type BillingInterval = (typeof billingIntervals)[number];

export type PlatformTenantRecord = {
  id: string;
  tenantCode: string | null;
  subscriptionCode: string | null;
  name: string;
  slug: string;
  status: TenantStatus;
  planName: string;
  billingInterval: BillingInterval;
  ownerName: string;
  ownerEmail: string;
  monthlyAmountMinor: number;
  renewalAt: string | null;
  createdAt: string;
  industry: string | null;
  adminId: string;
  adminName: string;
  adminEmail: string;
};

export type DashboardFilters = {
  from: string | null;
  to: string | null;
  lifecycle: "all" | TenantStatus;
  interval: "all" | BillingInterval;
  cohort: "all" | "trial" | "non-trial";
  plan: string | null;
};

export type PlatformDashboardReport = {
  currency: "INR";
  metrics: {
    registeredCompanies: number;
    activeCompanies: number;
    activeSubscriptions: number;
    monthlyRecurringRevenueMinor: number;
    arrRunRateMinor: number;
  };
  lifecycle: Array<{ status: TenantStatus; count: number }>;
  recentlyRegistered: PlatformTenantRecord[];
  upcomingRenewals: PlatformTenantRecord[];
  actions: Array<{ label: string; count: number }>;
  availablePlans: string[];
  planCounts: Array<{ name: string; count: number }>;
  planRevenue: Array<{ name: string; count: number; amountMinor: number }>;
  revenueSeries: Array<{ label: string; amountMinor: number }>;
  acquisitionSeries: Array<{ label: string; count: number }>;
  renewalsDue: number;
  rates: { activePercent: number; trialPercent: number };
  health: { database: "connected"; tenantCount: number };
};

export type ServiceState = "connected" | "not_connected" | "down";
export type HealthSeverity = "healthy" | "warning" | "severe";

export type PlatformServiceStatus = {
  name: string;
  state: ServiceState;
  detail: string;
  id?: string;
  endpoint?: string;
  severity?: HealthSeverity;
  status?: "Healthy" | "Degraded" | "Down";
  latencyMs?: number | null;
  checkedAt?: string;
  issue?: string;
};

export type PlatformNotification = {
  id: string;
  title: string;
  detail: string;
  at: string;
};

export type PlatformSearchTenant = {
  id: string;
  tenantCode: string | null;
  subscriptionCode: string | null;
  name: string;
  slug: string;
  planName: string;
  status: string;
  adminName: string;
  adminEmail: string;
};

export type PlatformSignals = {
  services: PlatformServiceStatus[];
  tone: "green" | "orange" | "red";
  notifications: PlatformNotification[];
  tenants: PlatformSearchTenant[];
};

export function platformTone(services: PlatformServiceStatus[]): PlatformSignals["tone"] {
  if (services.length === 0) return "orange";
  const severities = services.map((service) => {
    if (service.severity) return service.severity;
    if (service.state === "down") return "severe";
    if (service.state === "not_connected") return "warning";
    return "healthy";
  });
  if (severities.some((severity) => severity === "severe")) return "red";
  if (severities.every((severity) => severity === "healthy")) return "green";
  return "orange";
}

export function buildPlatformSignals(
  records: PlatformTenantRecord[],
  services: PlatformServiceStatus[],
  now: Date,
): PlatformSignals {
  const recentCutoff = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const renewalEnd = now.getTime() + 30 * 24 * 60 * 60 * 1000;
  const notifications: PlatformNotification[] = [];
  for (const record of records) {
    const created = Date.parse(record.createdAt);
    if (!Number.isNaN(created) && created >= recentCutoff) {
      notifications.push({
        id: `registered-${record.id}`,
        title: `${record.name} registered`,
        detail: `${record.adminName} · ${record.planName}`,
        at: record.createdAt,
      });
    }
    if (record.renewalAt) {
      const renewal = Date.parse(record.renewalAt);
      if (!Number.isNaN(renewal) && renewal >= now.getTime() && renewal <= renewalEnd) {
        notifications.push({
          id: `renewal-${record.id}`,
          title: `${record.name} renewal is due`,
          detail: `Renews ${istDateKey(record.renewalAt)} · ${record.planName}`,
          at: record.renewalAt,
        });
      }
    }
    if (record.status === "suspended" || record.status === "grace" || record.status === "provisioning") {
      const statusName = record.status === "grace" ? "past due" : record.status === "provisioning" ? "setting up" : record.status;
      notifications.push({
        id: `status-${record.id}`,
        title: `${record.name} is ${statusName}`,
        detail: record.adminEmail,
        at: record.createdAt,
      });
    }
  }
  notifications.sort((left, right) => right.at.localeCompare(left.at));
  return {
    services,
    tone: platformTone(services),
    notifications: notifications.slice(0, 8),
    tenants: records.map((record) => ({
      id: record.id,
      tenantCode: record.tenantCode,
      subscriptionCode: record.subscriptionCode,
      name: record.name,
      slug: record.slug,
      planName: record.planName,
      status: record.status,
      adminName: record.adminName,
      adminEmail: record.adminEmail,
    })),
  };
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export function readDashboardFilters(query: Record<string, unknown>): DashboardFilters | string {
  const from = optionalDate(query.from);
  const to = optionalDate(query.to);
  if (from === false || to === false) return "Use dates in YYYY-MM-DD format.";
  if (from && to && from > to) return "Start date must not be after end date.";
  const lifecycle = optionalEnum(query.lifecycle, ["all", ...tenantStatuses]);
  const interval = optionalEnum(query.interval, ["all", ...billingIntervals]);
  const cohort = optionalEnum(query.cohort, ["all", "trial", "non-trial"]);
  if (!lifecycle || !interval || !cohort) return "Invalid dashboard filter.";
  const plan = query.plan === undefined || query.plan === "" ? null : query.plan;
  if (plan !== null && (typeof plan !== "string" || plan.length > 80)) return "Invalid dashboard filter.";
  return { from, to, lifecycle, interval, cohort, plan };
}

export function readTenantDraft(body: Record<string, unknown>) {
  if (
    hasAssignedTenantId(body.id) ||
    hasAssignedTenantId(body.tenantId) ||
    hasAssignedTenantId(body.tenant_id) ||
    hasAssignedTenantId(body.tenantCode) ||
    hasAssignedTenantId(body.tenant_code)
  ) {
    return "Tenant ID is assigned automatically.";
  }
  const company = text(body.company, 100);
  const owner = text(body.owner, 100);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const plan = text(body.plan, 80);
  const temporaryPassword = typeof body.temporaryPassword === "string" ? body.temporaryPassword : "";
  const mobileRaw = typeof body.mobile === "string" ? body.mobile : "";
  const slug = workspaceSlug(company);
  if (!company || !owner || !plan || !slug) return "Complete the company, administrator, email, and plan.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return "Enter a valid administrator email.";
  const mobile = normalizeAdministratorMobile(mobileRaw);
  if (!mobile) return "Enter a valid administrator mobile number.";
  if (temporaryPassword.length < 12) return "Enter a temporary password of at least 12 characters.";
  if (temporaryPassword.length > 72) return "Use a temporary password of 72 characters or fewer.";
  const industry = optionalText(body.industry, 80);
  if (industry === undefined) return "Industry must be 80 characters or fewer.";
  return { company, owner, email, mobile, plan, slug, temporaryPassword, industry };
}

function normalizeAdministratorMobile(value: string) {
  const compact = value.trim().replace(/[\s()-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact;
  if (/^[6-9]\d{9}$/.test(compact)) return `+91${compact}`;
  if (/^0[6-9]\d{9}$/.test(compact)) return `+91${compact.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(compact)) return `+${compact}`;
  return "";
}

export function readTenantId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : "";
}

export function readTenantCode(value: string) {
  const code = value.trim();
  return /^[0-9]{4,}27[1-9]$/.test(code) ? code : "";
}

export function formatTenantCode(sequenceNumber: number) {
  if (!Number.isInteger(sequenceNumber) || sequenceNumber < 1) return "";
  const left = Math.floor((sequenceNumber - 1) / 9);
  const ones = ((sequenceNumber - 1) % 9) + 1;
  const leftText = left < 10000 ? String(left).padStart(4, "0") : String(left);
  return `${leftText}27${ones}`;
}

export function readCompanyKey(value: string) {
  return readTenantId(value) || readTenantCode(value) || readSubscriptionCode(value);
}

export function readIndustryUpdate(body: Record<string, unknown>) {
  const industry = optionalText(body.industry, 80);
  if (industry === undefined) return "Industry must be 80 characters or fewer.";
  return { industry };
}

export function workspaceSlug(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export function parseTenantRecords(value: unknown): PlatformTenantRecord[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry) => {
    const record = readRecord(entry);
    if (!record || seen.has(record.id) || (record.tenantCode && seen.has(record.tenantCode))) return [];
    seen.add(record.id);
    if (record.tenantCode) seen.add(record.tenantCode);
    return [record];
  });
}

export function buildPlatformDashboard(
  records: PlatformTenantRecord[],
  filters: DashboardFilters,
  now: Date,
): PlatformDashboardReport {
  const availablePlans = Array.from(new Set(records.map((record) => record.planName))).sort((a, b) =>
    a.localeCompare(b),
  );
  const matched = records.filter((record) => matches(record, filters));
  const paying = matched.filter((record) => record.status === "active");
  const monthlyRecurringRevenueMinor = paying.reduce((sum, record) => sum + record.monthlyAmountMinor, 0);
  const renewalEnd = now.getTime() + 30 * 24 * 60 * 60 * 1000;
  const renewalsDue = matched.filter((record) => {
    if (!record.renewalAt) return false;
    const renewal = Date.parse(record.renewalAt);
    return renewal >= now.getTime() && renewal <= renewalEnd;
  });
  const actions = [
    { label: "Suspended companies", count: matched.filter((record) => record.status === "suspended").length },
    { label: "Setting up", count: matched.filter((record) => record.status === "provisioning").length },
    { label: "Past due", count: matched.filter((record) => record.status === "grace").length },
    { label: "Renewals due in 30 days", count: renewalsDue.length },
  ].filter((item) => item.count > 0);

  return {
    currency: "INR",
    metrics: {
      registeredCompanies: matched.length,
      activeCompanies: matched.filter((record) => record.status === "active").length,
      activeSubscriptions: paying.length,
      monthlyRecurringRevenueMinor,
      arrRunRateMinor: monthlyRecurringRevenueMinor * 12,
    },
    lifecycle: tenantStatuses.map((status) => ({
      status,
      count: matched.filter((record) => record.status === status).length,
    })),
    recentlyRegistered: matched.slice().sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, 8),
    upcomingRenewals: renewalsDue.slice(0, 8),
    actions,
    availablePlans,
    planCounts: ["Starter", "Growth", "Business", "Enterprise"].map((name) => ({
      name,
      count: matched.filter((record) => record.planName === name).length,
    })),
    planRevenue: ["Starter", "Growth", "Business", "Enterprise"].map((name) => ({
      name,
      count: matched.filter((record) => record.planName === name).length,
      amountMinor: paying
        .filter((record) => record.planName === name)
        .reduce((sum, record) => sum + record.monthlyAmountMinor, 0),
    })),
    revenueSeries: revenueMonths(now).map((month) => ({
      label: month.label,
      amountMinor: paying
        .filter((record) => istMonthKey(record.createdAt) <= month.key)
        .reduce((sum, record) => sum + record.monthlyAmountMinor, 0),
    })),
    acquisitionSeries: revenueMonths(now).map((month) => ({
      label: month.label,
      count: matched.filter((record) => istMonthKey(record.createdAt) === month.key).length,
    })),
    renewalsDue: renewalsDue.length,
    rates: {
      activePercent: percent(paying.length, matched.length),
      trialPercent: percent(matched.filter((record) => record.status === "trial").length, matched.length),
    },
    health: { database: "connected", tenantCount: records.length },
  };
}

function percent(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part * 1000) / total) / 10;
}

const platformTimeZone = "Asia/Kolkata";

export function istDateKey(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return typeof value === "string" ? value.slice(0, 10) : "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: platformTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function istMonthKey(value: string | Date) {
  return istDateKey(value).slice(0, 7);
}

function revenueMonths(now: Date) {
  const current = istMonthKey(now);
  const year = Number(current.slice(0, 4));
  const month = Number(current.slice(5, 7));
  return Array.from({ length: 6 }, (_, index) => {
    const shifted = year * 12 + (month - 1) - (5 - index);
    const shiftedYear = Math.floor(shifted / 12);
    const shiftedMonth = (shifted % 12) + 1;
    const key = `${shiftedYear}-${String(shiftedMonth).padStart(2, "0")}`;
    return {
      key,
      label: new Date(`${key}-01T00:00:00+05:30`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: platformTimeZone,
      }),
    };
  });
}

function matches(record: PlatformTenantRecord, filters: DashboardFilters) {
  const created = istDateKey(record.createdAt);
  if (filters.from && created < filters.from) return false;
  if (filters.to && created > filters.to) return false;
  if (filters.lifecycle !== "all" && record.status !== filters.lifecycle) return false;
  if (filters.interval !== "all" && record.billingInterval !== filters.interval) return false;
  if (filters.cohort === "trial" && record.status !== "trial") return false;
  if (filters.cohort === "non-trial" && record.status === "trial") return false;
  if (filters.plan && record.planName !== filters.plan) return false;
  return true;
}

function hasAssignedTenantId(value: unknown) {
  return value !== undefined && value !== null && value !== "";
}

function readRecord(value: unknown): PlatformTenantRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const status = row.status;
  const interval = row.billingInterval;
  if (!tenantStatuses.includes(status as TenantStatus) || !billingIntervals.includes(interval as BillingInterval)) return null;
  if (typeof row.id !== "string" || !readTenantId(row.id) || typeof row.name !== "string" || typeof row.slug !== "string") {
    return null;
  }
  if (typeof row.planName !== "string" || typeof row.ownerName !== "string" || typeof row.ownerEmail !== "string") return null;
  if (typeof row.createdAt !== "string" || typeof row.adminId !== "string") return null;
  if (typeof row.adminName !== "string" || typeof row.adminEmail !== "string") return null;
  const parsedAmount = typeof row.monthlyAmountMinor === "string" ? Number(row.monthlyAmountMinor) : row.monthlyAmountMinor;
  if (typeof parsedAmount !== "number" || !Number.isInteger(parsedAmount) || parsedAmount < 0) return null;
  const renewal = row.renewalAt;
  if (renewal !== null && typeof renewal !== "string") return null;
  const industry = row.industry === undefined || row.industry === null ? null : row.industry;
  if (industry !== null && (typeof industry !== "string" || industry.length > 80)) return null;
  const tenantCode =
    row.tenantCode === undefined || row.tenantCode === null
      ? null
      : typeof row.tenantCode === "string"
        ? readTenantCode(row.tenantCode) || null
        : undefined;
  if (tenantCode === undefined || (row.tenantCode !== undefined && row.tenantCode !== null && !tenantCode)) return null;
  const subscriptionCode =
    row.subscriptionCode === undefined || row.subscriptionCode === null || row.subscriptionCode === ""
      ? null
      : typeof row.subscriptionCode === "string"
        ? readSubscriptionCode(row.subscriptionCode) || null
        : undefined;
  if (
    subscriptionCode === undefined ||
    (row.subscriptionCode !== undefined && row.subscriptionCode !== null && row.subscriptionCode !== "" && !subscriptionCode)
  ) {
    return null;
  }
  return {
    id: row.id,
    tenantCode,
    subscriptionCode,
    name: row.name,
    slug: row.slug,
    status: status as TenantStatus,
    planName: row.planName,
    billingInterval: interval as BillingInterval,
    ownerName: row.ownerName,
    ownerEmail: row.ownerEmail,
    monthlyAmountMinor: parsedAmount,
    renewalAt: renewal,
    createdAt: row.createdAt,
    industry,
    adminId: row.adminId,
    adminName: row.adminName,
    adminEmail: row.adminEmail,
  };
}

function text(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= max ? trimmed : "";
}

function optionalText(value: unknown, max: number) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length <= max ? trimmed : undefined;
}

function optionalDate(value: unknown) {
  if (value === undefined || value === "") return null;
  if (typeof value !== "string" || !datePattern.test(value) || Number.isNaN(Date.parse(value))) return false;
  return value;
}

function optionalEnum<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  if (value === undefined || value === "") return allowed[0] ?? null;
  return typeof value === "string" && allowed.includes(value as T) ? (value as T) : null;
}
