import type { PlatformRow } from "./data";
import { withSubscriptionCodes, readSubscriptionCode } from "./subscription-code";
import { withTenantCodes } from "./tenant-code";
import { formatInr, statusLabel } from "./tenant-directory";
import { isTenantCode, isTenantId } from "./tenant-route";

export type PlatformSubscription = {
  id: string;
  subscriptionCode: string;
  companyId: string;
  tenantCode: string | null;
  company: string;
  slug: string;
  planName: string;
  billingInterval: "monthly" | "annual";
  monthlyAmountMinor: number;
  status: "active" | "trial" | "grace" | "provisioning" | "suspended";
  createdAt: string;
  renewalAt: string | null;
};

const tenantStatuses = new Set(["active", "trial", "grace", "provisioning", "suspended"]);
const billingIntervals = new Set(["monthly", "annual"]);
const platformTimeZone = "Asia/Kolkata";

export function parsePlatformSubscriptionList(value: unknown): PlatformSubscription[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const subscriptions = (value as { subscriptions?: unknown }).subscriptions;
  if (!Array.isArray(subscriptions)) return [];
  const parsed = subscriptions.flatMap((entry) => {
    const record = readSubscription(entry);
    return record ? [record] : [];
  });
  const coded = withTenantCodes(
    withSubscriptionCodes(
      parsed.map((record) => ({
        id: record.companyId,
        createdAt: record.createdAt,
        tenantCode: record.tenantCode,
        subscriptionCode: record.subscriptionCode,
      })),
    ),
  );
  const codeByCompany = new Map(coded.map((record) => [record.id, record]));
  const seen = new Set<string>();
  return parsed.flatMap((record) => {
    const linked = codeByCompany.get(record.companyId);
    const subscriptionCode = linked?.subscriptionCode ?? record.subscriptionCode;
    const tenantCode = linked?.tenantCode ?? record.tenantCode;
    if (!subscriptionCode || !tenantCode || seen.has(subscriptionCode) || seen.has(record.companyId)) {
      return [];
    }
    seen.add(subscriptionCode);
    seen.add(record.companyId);
    return [
      {
        ...record,
        id: subscriptionCode,
        subscriptionCode,
        tenantCode,
      },
    ];
  });
}

export function subscriptionDirectoryRow(record: PlatformSubscription): PlatformRow {
  return {
    id: record.subscriptionCode,
    subscription: record.subscriptionCode,
    companyId: record.companyId,
    company: record.company,
    slug: record.slug,
    tenant: record.tenantCode ?? "",
    renewal: record.renewalAt ? formatIstDate(record.renewalAt) : "—",
    period: billingPeriod(record.createdAt, record.renewalAt, record.billingInterval),
  };
}

function readSubscription(value: unknown): PlatformSubscription | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.companyId !== "string" || !isTenantId(row.companyId)) return null;
  if (typeof row.company !== "string" || typeof row.slug !== "string") return null;
  if (typeof row.planName !== "string" || typeof row.createdAt !== "string") return null;
  if (typeof row.status !== "string" || !tenantStatuses.has(row.status)) return null;
  if (typeof row.billingInterval !== "string" || !billingIntervals.has(row.billingInterval)) {
    return null;
  }
  const amount =
    typeof row.monthlyAmountMinor === "string"
      ? Number(row.monthlyAmountMinor)
      : row.monthlyAmountMinor;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 0) return null;
  if (row.renewalAt !== null && typeof row.renewalAt !== "string") return null;
  const tenantCode =
    row.tenantCode === undefined || row.tenantCode === null || row.tenantCode === ""
      ? null
      : typeof row.tenantCode === "string" && (isTenantCode(row.tenantCode) || isTenantId(row.tenantCode))
        ? row.tenantCode.trim()
        : typeof row.tenantCode === "string"
          ? row.tenantCode.trim() || null
          : undefined;
  if (tenantCode === undefined) return null;
  const subscriptionCode =
    typeof row.subscriptionCode === "string"
      ? readSubscriptionCode(row.subscriptionCode)
      : typeof row.id === "string"
        ? readSubscriptionCode(row.id)
        : "";
  return {
    id: subscriptionCode || row.companyId,
    subscriptionCode: subscriptionCode || "",
    companyId: row.companyId,
    tenantCode,
    company: row.company,
    slug: row.slug,
    planName: row.planName,
    billingInterval: row.billingInterval as "monthly" | "annual",
    monthlyAmountMinor: amount,
    status: row.status as PlatformSubscription["status"],
    createdAt: row.createdAt,
    renewalAt: row.renewalAt,
  };
}

function billingPeriod(createdAt: string, renewalAt: string | null, interval: "monthly" | "annual") {
  const start = formatIstDate(createdAt);
  if (renewalAt) return `${start} – ${formatIstDate(renewalAt)}`;
  return interval === "annual" ? `From ${start}` : `From ${start}`;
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
