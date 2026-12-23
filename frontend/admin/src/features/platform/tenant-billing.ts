import { formatInr } from "./tenant-directory";

export type PlatformBillingHistoryItem = {
  id: string;
  type: "Subscription opened" | "Renewal scheduled" | "Renewal recorded" | "Plan changed";
  planName: string;
  billingInterval: "monthly" | "annual";
  amountMinor: number;
  status: "active" | "trial" | "grace" | "provisioning" | "suspended";
  at: string;
  detail?: string;
};

export type PlatformBillingRecord = {
  tenantId: string;
  tenantCode: string;
  subscriptionCode: string;
  name: string;
  slug: string;
  planName: string;
  billingInterval: "monthly" | "annual";
  monthlyAmountMinor: number;
  currency: "INR";
  status: "active" | "trial" | "grace" | "provisioning" | "suspended";
  ownerName: string;
  ownerEmail: string;
  adminName: string;
  adminEmail: string;
  createdAt: string;
  renewalAt: string | null;
  cancelAt: null;
  invoices: Array<{
    number: string;
    amountMinor: number;
    paidMinor: number;
    status: string;
    dueAt: string | null;
    issuedAt: string | null;
    periodStart: string | null;
    periodEnd: string | null;
    planName: string | null;
    billingInterval: "monthly" | "annual" | null;
  }>;
  payments: Array<{
    transaction: string;
    invoice: string;
    amountMinor: number;
    status: string;
    occurredAt: string | null;
    provider: string | null;
    providerRef: string | null;
    tenantCode: string | null;
    subscriptionCode: string | null;
    currency: "INR" | null;
  }>;
  history: PlatformBillingHistoryItem[];
};

const statuses = new Set(["active", "trial", "grace", "provisioning", "suspended"]);
const intervals = new Set(["monthly", "annual"]);
const historyTypes = new Set(["Subscription opened", "Renewal scheduled", "Renewal recorded", "Plan changed"]);
const platformTimeZone = "Asia/Kolkata";

export function parsePlatformBilling(value: unknown): PlatformBillingRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.tenantId !== "string" || typeof row.name !== "string" || typeof row.slug !== "string") {
    return null;
  }
  if (typeof row.tenantCode !== "string" || typeof row.subscriptionCode !== "string") return null;
  if (typeof row.planName !== "string" || typeof row.ownerName !== "string" || typeof row.ownerEmail !== "string") {
    return null;
  }
  if (typeof row.adminName !== "string" || typeof row.adminEmail !== "string" || typeof row.createdAt !== "string") {
    return null;
  }
  if (typeof row.status !== "string" || !statuses.has(row.status)) return null;
  if (typeof row.billingInterval !== "string" || !intervals.has(row.billingInterval)) return null;
  if (row.currency !== "INR" || row.cancelAt !== null) return null;
  if (!Array.isArray(row.invoices)) return null;
  const invoices = row.invoices.flatMap((entry): PlatformBillingRecord["invoices"] => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const item = entry as Record<string, unknown>;
    if (typeof item.number !== "string" || typeof item.status !== "string") return [];
    const amount = readAmount(item.amountMinor);
    const paid = item.paidMinor === undefined ? 0 : readAmount(item.paidMinor);
    if (amount === null || paid === null) return [];
    if (item.dueAt !== null && typeof item.dueAt !== "string") return [];
    if (item.issuedAt !== undefined && item.issuedAt !== null && typeof item.issuedAt !== "string") return [];
    if (item.periodStart !== undefined && item.periodStart !== null && typeof item.periodStart !== "string") {
      return [];
    }
    if (item.periodEnd !== undefined && item.periodEnd !== null && typeof item.periodEnd !== "string") return [];
    if (item.planName !== undefined && item.planName !== null && typeof item.planName !== "string") return [];
    if (
      item.billingInterval !== undefined &&
      item.billingInterval !== null &&
      (typeof item.billingInterval !== "string" || !intervals.has(item.billingInterval))
    ) {
      return [];
    }
    return [
      {
        number: item.number,
        amountMinor: amount,
        paidMinor: paid,
        status: item.status,
        dueAt: item.dueAt,
        issuedAt: typeof item.issuedAt === "string" ? item.issuedAt : null,
        periodStart: typeof item.periodStart === "string" ? item.periodStart : null,
        periodEnd: typeof item.periodEnd === "string" ? item.periodEnd : null,
        planName: typeof item.planName === "string" ? item.planName : null,
        billingInterval:
          item.billingInterval === "monthly"
            ? "monthly"
            : item.billingInterval === "annual"
              ? "annual"
              : null,
      },
    ];
  });
  if (invoices.length !== row.invoices.length) return null;
  if (!Array.isArray(row.payments)) return null;
  const payments = row.payments.flatMap((entry): PlatformBillingRecord["payments"] => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const item = entry as Record<string, unknown>;
    if (typeof item.transaction !== "string" || typeof item.invoice !== "string" || typeof item.status !== "string") {
      return [];
    }
    const paymentAmount = readAmount(item.amountMinor);
    if (paymentAmount === null) return [];
    if (item.occurredAt !== null && typeof item.occurredAt !== "string") return [];
    if (item.provider !== undefined && item.provider !== null && typeof item.provider !== "string") return [];
    if (item.providerRef !== undefined && item.providerRef !== null && typeof item.providerRef !== "string") {
      return [];
    }
    if (item.tenantCode !== undefined && item.tenantCode !== null && typeof item.tenantCode !== "string") {
      return [];
    }
    if (
      item.subscriptionCode !== undefined &&
      item.subscriptionCode !== null &&
      typeof item.subscriptionCode !== "string"
    ) {
      return [];
    }
    if (item.currency !== undefined && item.currency !== null && item.currency !== "INR") return [];
    return [{
      transaction: item.transaction,
      invoice: item.invoice,
      amountMinor: paymentAmount,
      status: item.status === "Succeeded" ? "Paid" : item.status,
      occurredAt: item.occurredAt,
      provider: typeof item.provider === "string" ? item.provider : null,
      providerRef: typeof item.providerRef === "string" ? item.providerRef : null,
      tenantCode: typeof item.tenantCode === "string" ? item.tenantCode : null,
      subscriptionCode: typeof item.subscriptionCode === "string" ? item.subscriptionCode : null,
      currency: item.currency === "INR" ? ("INR" as const) : null,
    }];
  });
  if (payments.length !== row.payments.length) return null;
  const amount = readAmount(row.monthlyAmountMinor);
  if (amount === null) return null;
  if (row.renewalAt !== null && typeof row.renewalAt !== "string") return null;
  if (!Array.isArray(row.history)) return null;
  const history = row.history.flatMap((entry) => {
    const item = readHistory(entry);
    return item ? [item] : [];
  });
  if (history.length !== row.history.length || history.length < 1) return null;
  return {
    tenantId: row.tenantId,
    tenantCode: row.tenantCode,
    subscriptionCode: row.subscriptionCode,
    name: row.name,
    slug: row.slug,
    planName: row.planName,
    billingInterval: row.billingInterval as PlatformBillingRecord["billingInterval"],
    monthlyAmountMinor: amount,
    currency: "INR",
    status: row.status as PlatformBillingRecord["status"],
    ownerName: row.ownerName,
    ownerEmail: row.ownerEmail,
    adminName: row.adminName,
    adminEmail: row.adminEmail,
    createdAt: row.createdAt,
    renewalAt: row.renewalAt,
    cancelAt: null,
    invoices,
    payments,
    history,
  };
}

export function formatBillingAmount(amountMinor: number) {
  return formatInr(amountMinor);
}

export function formatBillingInterval(interval: PlatformBillingRecord["billingInterval"]) {
  return interval === "annual" ? "Annual" : "Monthly";
}

export function formatBillingStatus(status: PlatformBillingRecord["status"]) {
  return status.slice(0, 1).toUpperCase() + status.slice(1);
}

export function formatIstDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: platformTimeZone,
  }).format(date);
}

function readHistory(value: unknown): PlatformBillingHistoryItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.type !== "string" || !historyTypes.has(row.type)) return null;
  if (typeof row.planName !== "string" || typeof row.at !== "string") return null;
  if (typeof row.status !== "string" || !statuses.has(row.status)) return null;
  if (typeof row.billingInterval !== "string" || !intervals.has(row.billingInterval)) return null;
  const amount = readAmount(row.amountMinor);
  if (amount === null) return null;
  return {
    id: row.id,
    type: row.type as PlatformBillingHistoryItem["type"],
    planName: row.planName,
    billingInterval: row.billingInterval as PlatformBillingHistoryItem["billingInterval"],
    amountMinor: amount,
    status: row.status as PlatformBillingHistoryItem["status"],
    at: row.at,
    ...(typeof row.detail === "string" && row.detail ? { detail: row.detail } : {}),
  };
}

function readAmount(value: unknown) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}
