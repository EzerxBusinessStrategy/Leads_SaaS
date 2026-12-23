import type { PlatformRow } from "./data";

export type PlatformUsageMeter = "storage" | "email" | "api";

export type PlatformUsageEvent = {
  id: string;
  meter: PlatformUsageMeter;
  source: string;
  quantity: number;
  occurredAt: string;
};

export type PlatformUsageItem = {
  tenantId: string;
  tenantCode: string;
  subscriptionCode: string;
  slug: string;
  name: string;
  planName: string;
  periodStart: string;
  storageBytes: number;
  storageLimitBytes: number | null;
  emailsSent: number;
  emailLimit: number | null;
  apiRequests: number;
  apiLimit: number | null;
  storageMeasuredAt: string | null;
  updatedAt: string | null;
  alert: string;
  events: PlatformUsageEvent[];
};

const meters = new Set<PlatformUsageMeter>(["storage", "email", "api"]);

const alerts = new Set([
  "Within limit",
  "Exceeded email",
  "Exceeded storage",
  "Exceeded storage and email",
  "Exceeded API",
  "Near storage limit",
  "Near email limit",
  "Near API limit",
  "Near multiple limits",
]);
const platformTimeZone = "Asia/Kolkata";
const bytesPerGb = 1024 * 1024 * 1024;

export function parsePlatformUsageList(value: unknown): PlatformUsageItem[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const usage = (value as { usage?: unknown }).usage;
  if (!Array.isArray(usage)) return [];
  return usage.flatMap((entry) => {
    const record = readUsage(entry);
    return record ? [record] : [];
  });
}

export function parsePlatformUsage(value: unknown): PlatformUsageItem | null {
  return readUsage(value);
}

export function usageDirectoryRow(record: PlatformUsageItem): PlatformRow {
  return {
    id: record.tenantId,
    companyId: record.tenantId,
    company: record.name,
    tenant: record.tenantCode,
    subscription: record.subscriptionCode,
    plan: record.planName,
    storage: formatUsagePair(record.storageBytes, record.storageLimitBytes, "storage"),
    email: formatUsagePair(record.emailsSent, record.emailLimit, "count"),
    api: formatUsagePair(record.apiRequests, record.apiLimit, "count"),
    period: formatIstMonth(record.periodStart),
    measured: record.storageMeasuredAt ? formatIstDateTime(record.storageMeasuredAt) : "—",
    updated: record.updatedAt ? formatIstDateTime(record.updatedAt) : "—",
    alert: record.alert,
    storageUsed: formatGb(record.storageBytes),
    emailUsed: String(record.emailsSent),
    apiUsed: String(record.apiRequests),
  };
}

export function formatUsagePair(
  used: number,
  limit: number | null,
  kind: "storage" | "count",
) {
  const usedLabel = kind === "storage" ? formatBytes(used) : formatCount(used);
  if (limit === null) return `${usedLabel} / Custom`;
  const limitLabel = kind === "storage" ? formatBytes(limit) : formatCount(limit);
  return `${usedLabel} / ${limitLabel}`;
}

export function usagePercent(used: number, limit: number | null) {
  if (limit === null || limit <= 0) return 0;
  return Math.min(100, (used / limit) * 100);
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${trimNumber(bytes / 1024)} KB`;
  if (bytes < bytesPerGb) return `${trimNumber(bytes / (1024 * 1024))} MB`;
  return `${trimNumber(bytes / bytesPerGb)} GB`;
}

export function formatIstMonth(value: string) {
  const date = new Date(`${value}T00:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    year: "numeric",
    timeZone: platformTimeZone,
  }).format(date);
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

function readUsage(value: unknown): PlatformUsageItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.tenantId !== "string" || typeof row.slug !== "string" || typeof row.name !== "string") {
    return null;
  }
  if (typeof row.planName !== "string" || typeof row.periodStart !== "string" || typeof row.alert !== "string") {
    return null;
  }
  if (!alerts.has(row.alert)) return null;
  const storageBytes = readCount(row.storageBytes);
  const emailsSent = readCount(row.emailsSent);
  const apiRequests = readCount(row.apiRequests);
  const storageLimitBytes = readOptionalCount(row.storageLimitBytes);
  const emailLimit = readOptionalCount(row.emailLimit);
  const apiLimit = readOptionalCount(row.apiLimit);
  if (
    storageBytes === null ||
    emailsSent === null ||
    apiRequests === null ||
    storageLimitBytes === undefined ||
    emailLimit === undefined ||
    apiLimit === undefined
  ) {
    return null;
  }
  const storageMeasuredAt =
    row.storageMeasuredAt === null || row.storageMeasuredAt === undefined
      ? null
      : typeof row.storageMeasuredAt === "string"
        ? row.storageMeasuredAt
        : undefined;
  if (storageMeasuredAt === undefined) return null;
  const updatedAt =
    row.updatedAt === null || row.updatedAt === undefined
      ? storageMeasuredAt
      : typeof row.updatedAt === "string"
        ? row.updatedAt
        : undefined;
  if (updatedAt === undefined) return null;
  const events = Array.isArray(row.events)
    ? row.events.flatMap((entry) => {
        const event = readUsageEvent(entry);
        return event ? [event] : [];
      })
    : [];
  if (Array.isArray(row.events) && events.length !== row.events.length) return null;
  return {
    tenantId: row.tenantId,
    tenantCode: typeof row.tenantCode === "string" && row.tenantCode ? row.tenantCode : row.tenantId,
    subscriptionCode:
      typeof row.subscriptionCode === "string" && row.subscriptionCode ? row.subscriptionCode : row.tenantId,
    slug: row.slug,
    name: row.name,
    planName: row.planName,
    periodStart: row.periodStart,
    storageBytes,
    storageLimitBytes,
    emailsSent,
    emailLimit,
    apiRequests,
    apiLimit,
    storageMeasuredAt,
    updatedAt,
    alert: row.alert,
    events,
  };
}

function readUsageEvent(value: unknown): PlatformUsageEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.source !== "string" || typeof row.occurredAt !== "string") {
    return null;
  }
  if (typeof row.meter !== "string" || !meters.has(row.meter as PlatformUsageMeter)) return null;
  const quantity = readCount(row.quantity);
  if (quantity === null) return null;
  return {
    id: row.id,
    meter: row.meter as PlatformUsageMeter,
    source: row.source,
    quantity,
    occurredAt: row.occurredAt,
  };
}

function readCount(value: unknown): number | null {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function readOptionalCount(value: unknown): number | null | undefined {
  if (value === null || value === undefined) return null;
  return readCount(value) ?? undefined;
}

function formatCount(value: number) {
  return new Intl.NumberFormat("en-IN").format(value);
}

function formatGb(bytes: number) {
  return trimNumber(bytes / bytesPerGb);
}

function trimNumber(value: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value);
}
