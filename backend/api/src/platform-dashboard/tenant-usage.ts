export type TenantUsageMeter = "storage" | "email" | "api";

export type TenantUsageEvent = {
  id: string;
  meter: TenantUsageMeter;
  source: string;
  quantity: number;
  occurredAt: string;
};

export type TenantUsageRecord = {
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
  events: TenantUsageEvent[];
};

const meters = new Set<TenantUsageMeter>(["storage", "email", "api"]);

const alerts = new Set([
  "Within limit",
  "Exceeded email",
  "Exceeded storage",
  "Exceeded storage and email",
  "Exceeded API",
]);

export function parseTenantUsage(value: unknown): TenantUsageRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.tenantId !== "string" || typeof row.slug !== "string" || typeof row.name !== "string") return null;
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
        const event = parseTenantUsageEvent(entry);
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

export function attachTenantUsageIdentity(
  record: TenantUsageRecord,
  tenant?: { tenantCode: string | null; subscriptionCode: string | null },
): TenantUsageRecord {
  return {
    ...record,
    tenantCode: tenant?.tenantCode || record.tenantCode,
    subscriptionCode: tenant?.subscriptionCode || record.subscriptionCode,
    events: record.events.length ? record.events : fallbackUsageEvents(record),
  };
}

export function fallbackUsageEvents(record: TenantUsageRecord): TenantUsageEvent[] {
  const occurredAt = record.updatedAt ?? record.storageMeasuredAt ?? `${record.periodStart}T00:00:00+05:30`;
  const events: TenantUsageEvent[] = [];
  if (record.storageMeasuredAt) {
    events.push({
      id: `${record.tenantId}-storage`,
      meter: "storage",
      source: "Storage measured",
      quantity: record.storageBytes,
      occurredAt: record.storageMeasuredAt,
    });
  }
  events.push({
    id: `${record.tenantId}-email`,
    meter: "email",
    source: "Recorded emails",
    quantity: record.emailsSent,
    occurredAt,
  });
  events.push({
    id: `${record.tenantId}-api`,
    meter: "api",
    source: "Authenticated workspace requests",
    quantity: record.apiRequests,
    occurredAt,
  });
  return events;
}

export function parseTenantUsageEvent(value: unknown): TenantUsageEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.source !== "string" || typeof row.occurredAt !== "string") {
    return null;
  }
  if (typeof row.meter !== "string" || !meters.has(row.meter as TenantUsageMeter)) return null;
  const quantity = readCount(row.quantity);
  if (quantity === null) return null;
  return {
    id: row.id,
    meter: row.meter as TenantUsageMeter,
    source: row.source,
    quantity,
    occurredAt: row.occurredAt,
  };
}

export function parseTenantUsageList(value: unknown): TenantUsageRecord[] {
  const payload = typeof value === "string" ? parseJson(value) : value;
  if (!Array.isArray(payload)) return [];
  return payload.flatMap((entry) => {
    const record = parseTenantUsage(entry);
    return record ? [record] : [];
  });
}

export function usageAlert(record: {
  storageBytes: number;
  storageLimitBytes: number | null;
  emailsSent: number;
  emailLimit: number | null;
  apiRequests: number;
  apiLimit: number | null;
}) {
  const storageExceeded = record.storageLimitBytes !== null && record.storageBytes > record.storageLimitBytes;
  const emailExceeded = record.emailLimit !== null && record.emailsSent > record.emailLimit;
  const apiExceeded = record.apiLimit !== null && record.apiRequests > record.apiLimit;
  if (storageExceeded && emailExceeded) return "Exceeded storage and email";
  if (emailExceeded) return "Exceeded email";
  if (storageExceeded) return "Exceeded storage";
  if (apiExceeded) return "Exceeded API";
  return "Within limit";
}

export type UsageWarningThresholds = {
  storageWarningPercent: number;
  emailWarningPercent: number;
  apiWarningPercent: number;
};

/** Marks usage that is within limits but at or above a configured warning percentage. */
export function applyUsageWarnings<T extends TenantUsageRecord>(record: T, thresholds: UsageWarningThresholds): T {
  if (record.alert !== "Within limit") return record;
  const near: string[] = [];
  if (reachedPercent(record.storageBytes, record.storageLimitBytes, thresholds.storageWarningPercent)) {
    near.push("storage");
  }
  if (reachedPercent(record.emailsSent, record.emailLimit, thresholds.emailWarningPercent)) near.push("email");
  if (reachedPercent(record.apiRequests, record.apiLimit, thresholds.apiWarningPercent)) near.push("API");
  if (near.length === 0) return record;
  return { ...record, alert: near.length === 1 ? `Near ${near[0]} limit` : "Near multiple limits" };
}

function reachedPercent(used: number, limit: number | null, percent: number) {
  return limit !== null && limit > 0 && used * 100 >= limit * percent;
}

function readCount(value: unknown): number | null {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function readOptionalCount(value: unknown): number | null | undefined {
  if (value === null || value === undefined) return null;
  return readCount(value) ?? undefined;
}

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
