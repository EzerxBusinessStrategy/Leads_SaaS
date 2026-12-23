export type PlatformSupportTicket = {
  id: string;
  subject: string;
  status: "open" | "waiting" | "resolved" | "closed";
  priority: "low" | "normal" | "high";
  requesterName: string;
  requesterEmail: string;
  createdAt: string;
  updatedAt: string;
};

export type PlatformSupportRecord = {
  tenantId: string;
  name: string;
  slug: string;
  tickets: PlatformSupportTicket[];
};

export type PlatformAuditEvent = {
  id: string;
  occurredAt: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
};

export type PlatformAuditPage = {
  tenantId: string;
  name: string;
  slug: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  events: PlatformAuditEvent[];
};

const ticketStatuses = new Set(["open", "waiting", "resolved", "closed"]);
const ticketPriorities = new Set(["low", "normal", "high"]);
const platformTimeZone = "Asia/Kolkata";

export function parsePlatformSupport(value: unknown): PlatformSupportRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.tenantId !== "string" || typeof row.name !== "string" || typeof row.slug !== "string") {
    return null;
  }
  if (!Array.isArray(row.tickets)) return null;
  const tickets = row.tickets.flatMap((entry) => {
    const ticket = readTicket(entry);
    return ticket ? [ticket] : [];
  });
  if (tickets.length !== row.tickets.length) return null;
  return { tenantId: row.tenantId, name: row.name, slug: row.slug, tickets };
}

export function parsePlatformAuditPage(value: unknown): PlatformAuditPage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.tenantId !== "string" || typeof row.name !== "string" || typeof row.slug !== "string") {
    return null;
  }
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

export function formatSupportStatus(status: PlatformSupportTicket["status"]) {
  switch (status) {
    case "open":
      return "Open";
    case "waiting":
      return "Waiting";
    case "resolved":
      return "Resolved";
    case "closed":
      return "Closed";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function formatSupportPriority(priority: PlatformSupportTicket["priority"]) {
  switch (priority) {
    case "low":
      return "Low";
    case "normal":
      return "Normal";
    case "high":
      return "High";
    default: {
      const exhaustive: never = priority;
      return exhaustive;
    }
  }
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
    second: "2-digit",
    hour12: true,
    timeZone: platformTimeZone,
  }).format(date);
}

function readTicket(value: unknown): PlatformSupportTicket | null {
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
    status: row.status as PlatformSupportTicket["status"],
    priority: row.priority as PlatformSupportTicket["priority"],
    requesterName: row.requesterName,
    requesterEmail: row.requesterEmail,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function readEvent(value: unknown): PlatformAuditEvent | null {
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

function readCount(value: unknown) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}
