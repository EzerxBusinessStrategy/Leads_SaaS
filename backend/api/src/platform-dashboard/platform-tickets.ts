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

export type TicketCreateDraft = {
  tenantId: string;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  requesterName: string;
  requesterEmail: string;
};

export type TicketUpdateDraft = {
  status?: TicketStatus;
  priority?: TicketPriority;
  assignee?: string;
  note?: string;
};

const statuses = new Set<TicketStatus>(["open", "waiting", "resolved", "closed"]);
const priorities = new Set<TicketPriority>(["low", "normal", "high"]);
const categories = new Set<TicketCategory>(["Billing", "Onboarding", "Access", "Technical", "Other"]);

export function readTicketCreate(body: Record<string, unknown>): TicketCreateDraft | string {
  const tenantId = readText(body.tenantId, 80);
  const subject = readText(body.subject, 160);
  const description = readText(body.description, 2000);
  const category = readCategory(body.category);
  const priority = readPriority(body.priority);
  const requesterName = readText(body.requesterName, 160);
  const requesterEmail = readEmail(body.requesterEmail);
  if (!tenantId) return "Select a company for this ticket.";
  if (!subject) return "Enter a ticket subject.";
  if (!description) return "Describe the request.";
  if (!category) return "Select a ticket category.";
  if (!priority) return "Select a ticket priority.";
  if (!requesterName) return "Enter the requester name.";
  if (!requesterEmail) return "Enter a valid requester email.";
  return { tenantId, subject, description, category, priority, requesterName, requesterEmail };
}

export function readTicketUpdate(body: Record<string, unknown>): TicketUpdateDraft | string {
  const draft: TicketUpdateDraft = {};
  if ("status" in body) {
    const status = readStatus(body.status);
    if (!status) return "Select a valid ticket status.";
    draft.status = status;
  }
  if ("priority" in body) {
    const priority = readPriority(body.priority);
    if (!priority) return "Select a ticket priority.";
    draft.priority = priority;
  }
  if ("assignee" in body) {
    const assignee = readText(body.assignee, 80);
    if (!assignee) return "Enter an assignee or Unassigned.";
    draft.assignee = assignee;
  }
  if ("note" in body) {
    const note = readText(body.note, 400);
    if (!note) return "Enter a note before saving.";
    draft.note = note;
  }
  if (!draft.status && !draft.priority && !draft.assignee && !draft.note) {
    return "Change the status, assignee, priority, or add a note.";
  }
  return draft;
}

export function parsePlatformTicketList(value: unknown): PlatformSupportTicket[] | null {
  const payload = parseJsonValue(value);
  if (!Array.isArray(payload)) return null;
  const tickets: PlatformSupportTicket[] = [];
  for (const entry of payload) {
    const ticket = readTicket(entry);
    if (!ticket) return null;
    tickets.push(ticket);
  }
  return tickets;
}

export function parsePlatformTicketDetail(value: unknown): PlatformSupportTicketDetail | null {
  const payload = parseJsonValue(value);
  const ticket = readTicket(payload);
  if (!ticket || !payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const eventsValue = (payload as { events?: unknown }).events;
  if (!Array.isArray(eventsValue)) return null;
  const events = eventsValue.flatMap((entry) => {
    const event = readEvent(entry);
    return event ? [event] : [];
  });
  if (events.length !== eventsValue.length) return null;
  return { ...ticket, events };
}

export function ticketRpcMessage(error: { message?: string } | null) {
  const message = error?.message ?? "";
  if (/ticket_not_found/i.test(message)) return { status: 404 as const, message: "Ticket was not found." };
  if (/invalid_transition/i.test(message)) {
    return { status: 400 as const, message: "That status change is not allowed for this ticket." };
  }
  if (/invalid_ticket|invalid_tenant/i.test(message)) {
    return { status: 400 as const, message: "Enter valid ticket details." };
  }
  return { status: 503 as const, message: "Support tickets are unavailable." };
}

function readTicket(value: unknown): PlatformSupportTicket | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const status = readStatus(row.status);
  const priority = readPriority(row.priority);
  const category = readCategory(row.category);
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
    !status ||
    !priority ||
    !category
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
    category,
    status,
    priority,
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

function readStatus(value: unknown): TicketStatus | null {
  return typeof value === "string" && statuses.has(value as TicketStatus) ? (value as TicketStatus) : null;
}

function readPriority(value: unknown): TicketPriority | null {
  return typeof value === "string" && priorities.has(value as TicketPriority)
    ? (value as TicketPriority)
    : null;
}

function readCategory(value: unknown): TicketCategory | null {
  return typeof value === "string" && categories.has(value as TicketCategory)
    ? (value as TicketCategory)
    : null;
}

function readText(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  const text = value.trim();
  return text && text.length <= max ? text : "";
}

function readEmail(value: unknown) {
  const email = readText(value, 254).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

function parseJsonValue(value: unknown) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
