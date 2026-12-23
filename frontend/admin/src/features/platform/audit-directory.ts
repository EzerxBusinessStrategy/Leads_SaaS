import type { PlatformRow } from "./data";
import { formatIstDateTime } from "./tenant-history";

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

const eventCodePattern = /^EVT-[0-9]{6}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parsePlatformAuditDirectoryList(value: unknown): PlatformAuditDirectoryEvent[] | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const events = (value as { events?: unknown }).events;
  if (!Array.isArray(events)) return null;
  const parsed: PlatformAuditDirectoryEvent[] = [];
  for (const entry of events) {
    const event = readEvent(entry);
    if (!event) return null;
    parsed.push(event);
  }
  return parsed;
}

export function auditDirectoryRow(event: PlatformAuditDirectoryEvent): PlatformRow {
  return {
    id: event.id,
    recordId: event.recordId,
    actor: event.actor,
    action: event.action,
    company: event.company,
    tenant: event.tenantCode ?? "",
    companyId: event.tenantId ?? "",
    target: event.target,
    timestamp: formatIstDateTime(event.occurredAt),
    occurredAt: event.occurredAt,
    details: event.detail,
  };
}

function readEvent(value: unknown): PlatformAuditDirectoryEvent | null {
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
    detail: row.detail,
    tenantId: row.tenantId,
    tenantCode: row.tenantCode,
    company: row.company || "Platform",
  };
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}
