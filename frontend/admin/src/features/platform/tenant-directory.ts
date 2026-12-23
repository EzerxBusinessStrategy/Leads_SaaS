import type { PlatformRow } from "./data";
import { readSubscriptionCode, withSubscriptionCodes } from "./subscription-code";
import { withTenantCodes } from "./tenant-code";
import { isTenantCode, isTenantId } from "./tenant-route";

export { isCompanyRouteId, isTenantCode, isTenantId } from "./tenant-route";

export type PlatformTenantListItem = {
  id: string;
  tenantCode: string;
  subscriptionCode: string;
  name: string;
  slug: string;
  status: "active" | "trial" | "grace" | "provisioning" | "suspended";
  planName: string;
  billingInterval: "monthly" | "annual" | null;
  monthlyAmountMinor: number | null;
  ownerName: string;
  ownerEmail: string;
  createdAt: string;
  renewalAt: string | null;
  industry: string | null;
  adminName: string;
  adminEmail: string;
};

const tenantStatuses = new Set(["active", "trial", "grace", "provisioning", "suspended"]);
const billingIntervals = new Set(["monthly", "annual"]);
const platformTimeZone = "Asia/Kolkata";
type ParsedTenant = Omit<PlatformTenantListItem, "tenantCode" | "subscriptionCode"> & {
  tenantCode: string | null;
  subscriptionCode: string;
};

export function parsePlatformTenantList(value: unknown): PlatformTenantListItem[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const tenants = (value as { tenants?: unknown }).tenants;
  if (!Array.isArray(tenants)) return [];
  const seen = new Set<string>();
  const parsed = tenants.flatMap((entry) => {
    const record = readTenant(entry);
    if (!record || seen.has(record.id) || (record.tenantCode && seen.has(record.tenantCode))) return [];
    seen.add(record.id);
    if (record.tenantCode) seen.add(record.tenantCode);
    return [record];
  });
  return withSubscriptionCodes(withTenantCodes(parsed));
}

export function tenantDirectoryRow(record: PlatformTenantListItem): PlatformRow {
  return {
    id: record.id,
    company: record.name,
    tenant: record.tenantCode,
    subscription: record.subscriptionCode,
    slug: record.slug,
    owner: record.ownerName,
    email: record.adminEmail,
    plan: record.planName,
    interval: record.billingInterval ? intervalLabel(record.billingInterval) : "—",
    amount: record.monthlyAmountMinor === null ? "—" : formatInr(record.monthlyAmountMinor),
    status: statusLabel(record.status),
    registered: formatIstDate(record.createdAt),
    renewal: record.renewalAt ? formatIstDate(record.renewalAt) : "—",
    industry: record.industry ?? "",
  };
}

export function formatInr(amountMinor: number) {
  const rupees = Math.trunc(amountMinor / 100);
  const paise = String(amountMinor % 100).padStart(2, "0");
  const formatted = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(rupees);
  return `${formatted}.${paise}`;
}

function intervalLabel(interval: "monthly" | "annual") {
  return interval === "annual" ? "Annual" : "Monthly";
}

export function statusLabel(status: PlatformTenantListItem["status"]) {
  return status.slice(0, 1).toUpperCase() + status.slice(1);
}

function readTenant(value: unknown): ParsedTenant | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !isTenantId(row.id) || typeof row.name !== "string" || typeof row.slug !== "string") {
    return null;
  }
  if (typeof row.status !== "string" || !tenantStatuses.has(row.status)) return null;
  if (typeof row.planName !== "string" || typeof row.ownerName !== "string" || typeof row.ownerEmail !== "string") {
    return null;
  }
  if (typeof row.createdAt !== "string" || typeof row.adminName !== "string" || typeof row.adminEmail !== "string") {
    return null;
  }
  if (row.renewalAt !== null && typeof row.renewalAt !== "string") return null;
  const industry = row.industry === undefined || row.industry === null ? null : row.industry;
  if (industry !== null && (typeof industry !== "string" || industry.length > 80)) return null;
  const tenantCode =
    row.tenantCode === undefined || row.tenantCode === null
      ? null
      : typeof row.tenantCode === "string" && isTenantCode(row.tenantCode)
        ? row.tenantCode.trim()
        : undefined;
  if (tenantCode === undefined) return null;
  const subscriptionCode =
    row.subscriptionCode === undefined || row.subscriptionCode === null || row.subscriptionCode === ""
      ? ""
      : typeof row.subscriptionCode === "string"
        ? readSubscriptionCode(row.subscriptionCode)
        : undefined;
  if (subscriptionCode === undefined) return null;
  const billingInterval =
    row.billingInterval === undefined || row.billingInterval === null
      ? null
      : typeof row.billingInterval === "string" && billingIntervals.has(row.billingInterval)
        ? (row.billingInterval as "monthly" | "annual")
        : undefined;
  if (billingInterval === undefined) return null;
  const parsedAmount =
    row.monthlyAmountMinor === undefined || row.monthlyAmountMinor === null
      ? null
      : typeof row.monthlyAmountMinor === "string"
        ? Number(row.monthlyAmountMinor)
        : row.monthlyAmountMinor;
  if (
    parsedAmount !== null &&
    (typeof parsedAmount !== "number" || !Number.isInteger(parsedAmount) || parsedAmount < 0)
  ) {
    return null;
  }
  return {
    id: row.id,
    tenantCode,
    subscriptionCode,
    name: row.name,
    slug: row.slug,
    status: row.status as ParsedTenant["status"],
    planName: row.planName,
    billingInterval,
    monthlyAmountMinor: parsedAmount,
    ownerName: row.ownerName,
    ownerEmail: row.ownerEmail,
    createdAt: row.createdAt,
    renewalAt: row.renewalAt,
    industry,
    adminName: row.adminName,
    adminEmail: row.adminEmail,
  };
}

function formatIstDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: platformTimeZone,
  }).format(date);
}
