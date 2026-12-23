import type { PlatformRow } from "./data";
import { formatIstDateTime, formatSupportPriority, formatSupportStatus } from "./tenant-history";

export type TicketStatus = "open" | "waiting" | "resolved" | "closed";
export type TicketPriority = "low" | "normal" | "high";
export type TicketCategory = "Billing" | "Onboarding" | "Access" | "Technical" | "Other";

export type PlatformSupportTicket = {
  id: string;
  recordId: string;
  tenantId: string;
  tenantCode: string;
  company: string;
  slug: string;
  subject: string;
  description: string;
  category: TicketCategory;
  status: TicketStatus;
  priority: TicketPriority;
  requesterName: string;
  requesterEmail: string;
  assignee: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
};

export type PlatformSupportTicketEvent = {
  id: string;
  occurredAt: string;
  actor: string;
  action: string;
  detail: string;
};

export type PlatformSupportTicketDetail = PlatformSupportTicket & {
  events: PlatformSupportTicketEvent[];
};

export type TicketTenantOption = {
  id: string;
  name: string;
  slug: string;
  tenantCode: string;
  adminName: string;
  adminEmail: string;
};

const statuses = new Set<TicketStatus>(["open", "waiting", "resolved", "closed"]);
const priorities = new Set<TicketPriority>(["low", "normal", "high"]);
const categories = new Set<TicketCategory>(["Billing", "Onboarding", "Access", "Technical", "Other"]);

export const ticketCategories: TicketCategory[] = ["Billing", "Onboarding", "Access", "Technical", "Other"];

export function parsePlatformTicketList(value: unknown): PlatformSupportTicket[] | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const tickets = (value as { tickets?: unknown }).tickets;
  if (!Array.isArray(tickets)) return null;
  const parsed: PlatformSupportTicket[] = [];
  for (const entry of tickets) {
    const ticket = readTicket(entry);
    if (!ticket) return null;
    parsed.push(ticket);
  }
  return parsed;
}

export function parsePlatformTicketDetail(value: unknown): PlatformSupportTicketDetail | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const ticket = readTicket((value as { ticket?: unknown }).ticket);
  const eventsValue = (value as { ticket?: { events?: unknown } }).ticket;
  if (!ticket || !eventsValue || typeof eventsValue !== "object") return null;
  const eventsRaw = (eventsValue as { events?: unknown }).events;
  if (!Array.isArray(eventsRaw)) return null;
  const events = eventsRaw.flatMap((entry) => {
    const event = readEvent(entry);
    return event ? [event] : [];
  });
  if (events.length !== eventsRaw.length) return null;
  return { ...ticket, events };
}

export function ticketDirectoryRow(ticket: PlatformSupportTicket): PlatformRow {
  return {
    id: ticket.id,
    recordId: ticket.recordId,
    companyId: ticket.tenantId,
    tenant: ticket.tenantCode,
    company: ticket.company,
    slug: ticket.slug,
    subject: ticket.subject,
    description: ticket.description,
    category: ticket.category,
    openedBy: ticket.requesterName,
    requesterEmail: ticket.requesterEmail,
    assignee: ticket.assignee,
    status: formatSupportStatus(ticket.status),
    priority: formatSupportPriority(ticket.priority),
    created: formatIstDateTime(ticket.createdAt),
    updated: formatIstDateTime(ticket.updatedAt),
    closed: ticket.closedAt ? formatIstDateTime(ticket.closedAt) : "—",
  };
}

export function ticketSummary(tickets: PlatformSupportTicket[]) {
  return {
    open: tickets.filter((ticket) => ticket.status === "open").length,
    waiting: tickets.filter((ticket) => ticket.status === "waiting").length,
    unassigned: tickets.filter((ticket) => ticket.assignee === "Unassigned" && ticket.status !== "closed")
      .length,
    resolved: tickets.filter((ticket) => ticket.status === "resolved" || ticket.status === "closed").length,
  };
}

function readTicket(value: unknown): PlatformSupportTicket | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.recordId !== "string" ||
    typeof row.tenantId !== "string" ||
    typeof row.tenantCode !== "string" ||
    typeof row.company !== "string" ||
    typeof row.slug !== "string" ||
    typeof row.subject !== "string" ||
    typeof row.description !== "string" ||
    typeof row.requesterName !== "string" ||
    typeof row.requesterEmail !== "string" ||
    typeof row.assignee !== "string" ||
    typeof row.createdAt !== "string" ||
    typeof row.updatedAt !== "string" ||
    typeof row.status !== "string" ||
    !statuses.has(row.status as TicketStatus) ||
    typeof row.priority !== "string" ||
    !priorities.has(row.priority as TicketPriority) ||
    typeof row.category !== "string" ||
    !categories.has(row.category as TicketCategory)
  ) {
    return null;
  }
  if (row.closedAt !== null && typeof row.closedAt !== "string") return null;
  return {
    id: row.id,
    recordId: row.recordId,
    tenantId: row.tenantId,
    tenantCode: row.tenantCode,
    company: row.company,
    slug: row.slug,
    subject: row.subject,
    description: row.description,
    category: row.category as TicketCategory,
    status: row.status as TicketStatus,
    priority: row.priority as TicketPriority,
    requesterName: row.requesterName,
    requesterEmail: row.requesterEmail,
    assignee: row.assignee,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    closedAt: row.closedAt,
  };
}

function readEvent(value: unknown): PlatformSupportTicketEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.occurredAt !== "string" ||
    typeof row.actor !== "string" ||
    typeof row.action !== "string" ||
    typeof row.detail !== "string"
  ) {
    return null;
  }
  return {
    id: row.id,
    occurredAt: row.occurredAt,
    actor: row.actor,
    action: row.action,
    detail: row.detail,
  };
}
