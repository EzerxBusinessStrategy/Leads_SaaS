import type { PlatformTenantRecord } from "./dashboard-report.js";

export type TenantSupportTicket = {
  id: string;
  subject: string;
  status: "open" | "waiting" | "resolved" | "closed";
  priority: "low" | "normal" | "high";
  requesterName: string;
  requesterEmail: string;
  createdAt: string;
  updatedAt: string;
};

export type TenantSupportRecord = {
  tenantId: string;
  name: string;
  slug: string;
  tickets: TenantSupportTicket[];
};

export type TenantAuditEvent = {
  id: string;
  occurredAt: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
};

export type TenantAuditPage = {
  tenantId: string;
  name: string;
  slug: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  events: TenantAuditEvent[];
};

const ticketStatuses = new Set(["open", "waiting", "resolved", "closed"]);
const ticketPriorities = new Set(["low", "normal", "high"]);

export function readAuditPageQuery(query: Record<string, unknown>) {
  const page = readPositiveInt(query.page, 1);
  const pageSize = readPositiveInt(query.pageSize, 10);
  if (page === null || pageSize === null || pageSize > 50) return "Enter a valid audit page.";
  return { page, pageSize };
}

export function parseTenantSupport(value: unknown): TenantSupportRecord | null {
  const payload = typeof value === "string" ? parseJson(value) : value;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const row = payload as Record<string, unknown>;
  if (typeof row.tenantId !== "string" || typeof row.name !== "string" || typeof row.slug !== "string") return null;
  if (!Array.isArray(row.tickets)) return null;
  const tickets = row.tickets.flatMap((entry) => {
    const ticket = readTicket(entry);
    return ticket ? [ticket] : [];
  });
  if (tickets.length !== row.tickets.length) return null;
  return { tenantId: row.tenantId, name: row.name, slug: row.slug, tickets };
}

export function parseTenantAuditPage(value: unknown): TenantAuditPage | null {
  const payload = typeof value === "string" ? parseJson(value) : value;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const row = payload as Record<string, unknown>;
  if (typeof row.tenantId !== "string" || typeof row.name !== "string" || typeof row.slug !== "string") return null;
  const page = readCount(row.page);
  const pageSize = readCount(row.pageSize);
  const total = readCount(row.total);
  const totalPages = readCount(row.totalPages);
  if (page === null || page < 1 || pageSize === null || pageSize < 1 || total === null || totalPages === null) {
    return null;
  }
  if (!Array.isArray(row.events)) return null;
  const events = row.events.flatMap((entry) => {
    const event = readEvent(entry);
    return event ? [event] : [];
  });
  if (events.length !== row.events.length) return null;
  return {
    tenantId: row.tenantId,
    name: row.name,
    slug: row.slug,
    page,
    pageSize,
    total,
    totalPages,
    events,
  };
}

export function fallbackTenantSupport(record: PlatformTenantRecord): TenantSupportRecord {
  return { tenantId: record.id, name: record.name, slug: record.slug, tickets: [] };
}

export function fallbackTenantAudit(record: PlatformTenantRecord, page: number, pageSize: number): TenantAuditPage {
  const events: TenantAuditEvent[] = [
    {
      id: `${record.id}-registered`,
      occurredAt: record.createdAt,
      actor: "System",
      action: "Tenant registered",
      target: record.slug,
      detail: `${record.name} was registered on the ${record.planName} plan.`,
    },
    {
      id: `${record.id}-admin`,
      occurredAt: record.createdAt,
      actor: "System",
      action: "Tenant administrator created",
      target: record.adminEmail,
      detail: `${record.adminName} was created as the tenant administrator.`,
    },
  ].sort((left, right) => right.occurredAt.localeCompare(left.occurredAt) || right.id.localeCompare(left.id));
  const total = events.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  return {
    tenantId: record.id,
    name: record.name,
    slug: record.slug,
    page,
    pageSize,
    total,
    totalPages,
    events: events.slice(start, start + pageSize),
  };
}

function readTicket(value: unknown): TenantSupportTicket | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.subject !== "string") return null;
  if (typeof row.status !== "string" || !ticketStatuses.has(row.status)) return null;
  if (typeof row.priority !== "string" || !ticketPriorities.has(row.priority)) return null;
  if (typeof row.requesterName !== "string" || typeof row.requesterEmail !== "string") return null;
  if (typeof row.createdAt !== "string" || typeof row.updatedAt !== "string") return null;
  return {
    id: row.id,
    subject: row.subject,
    status: row.status as TenantSupportTicket["status"],
    priority: row.priority as TenantSupportTicket["priority"],
    requesterName: row.requesterName,
    requesterEmail: row.requesterEmail,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function readEvent(value: unknown): TenantAuditEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.occurredAt !== "string") return null;
  if (typeof row.actor !== "string" || typeof row.action !== "string") return null;
  if (typeof row.target !== "string" || typeof row.detail !== "string") return null;
  return {
    id: row.id,
    occurredAt: row.occurredAt,
    actor: row.actor,
    action: row.action,
    target: row.target,
    detail: row.detail,
  };
}

function readPositiveInt(value: unknown, fallback: number) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed >= 1 ? parsed : null;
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
