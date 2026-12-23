export type PlatformAuditDirectoryEvent = {
  id: string;
  recordId: string;
  occurredAt: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  tenantId: string | null;
  tenantCode: string | null;
  company: string;
};

export type PlatformAuditDirectory = {
  limit: number;
  total: number;
  events: PlatformAuditDirectoryEvent[];
};

const eventCodePattern = /^EVT-[0-9]{6}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parsePlatformAuditDirectory(value: unknown): PlatformAuditDirectory | null {
  const payload = typeof value === "string" ? parseJson(value) : value;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const row = payload as Record<string, unknown>;
  const limit = readCount(row.limit);
  const total = readCount(row.total);
  if (limit === null || limit < 1 || total === null) return null;
  if (!Array.isArray(row.events)) return null;
  const events = row.events.flatMap((entry) => {
    const event = readDirectoryEvent(entry);
    return event ? [event] : [];
  });
  if (events.length !== row.events.length) return null;
  return { limit, total, events };
}

export function sanitizeAuditDetail(value: string) {
  return value
    .replace(/\b(password|token|secret|authorization)\b[:\s=]*\S+/gi, "$1 [redacted]")
    .slice(0, 400);
}

function readDirectoryEvent(value: unknown): PlatformAuditDirectoryEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || (!eventCodePattern.test(row.id) && !uuidPattern.test(row.id))) return null;
  if (typeof row.recordId !== "string" || !uuidPattern.test(row.recordId)) return null;
  if (typeof row.occurredAt !== "string" || typeof row.actor !== "string" || typeof row.action !== "string") {
    return null;
  }
  if (typeof row.target !== "string" || typeof row.detail !== "string" || typeof row.company !== "string") {
    return null;
  }
  if (!isNullableString(row.tenantId) || !isNullableString(row.tenantCode)) return null;
  return {
    id: row.id,
    recordId: row.recordId,
    occurredAt: row.occurredAt,
    actor: row.actor,
    action: row.action,
    target: row.target,
    detail: sanitizeAuditDetail(row.detail),
    tenantId: row.tenantId,
    tenantCode: row.tenantCode,
    company: row.company || "Platform",
  };
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function readCount(value: unknown) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
