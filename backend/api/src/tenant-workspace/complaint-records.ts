export type ComplaintEvent = {
  id: string;
  occurredAt: string;
  actor: string;
  action: string;
  detail: string;
  visibility: "public" | "internal";
};

export type TenantComplaint = {
  id: string;
  subject: string;
  description: string;
  category: string;
  status: string;
  complainantName: string;
  complainantEmail: string;
  complainantPhone: string;
  leadCode: string | null;
  leadName: string | null;
  assignee: string;
  resolutionNote: string;
  createdAt: string;
  updatedAt: string;
};

export type TenantComplaintDetail = TenantComplaint & { events: ComplaintEvent[] };

export type PublicComplaint = {
  id: string;
  leadCode: string | null;
  subject: string;
  category: string;
  status: string;
  resolutionNote: string;
  createdAt: string;
  updatedAt: string;
  events: Array<Omit<ComplaintEvent, "visibility">>;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  const row = typeof value === "string" ? parseJson(value) : value;
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  return row as Record<string, unknown>;
}

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function text(row: Record<string, unknown>, key: string) {
  return typeof row[key] === "string" ? row[key] : null;
}

function parseEvent(value: unknown, allowInternal: boolean): ComplaintEvent | null {
  const row = asRecord(value);
  if (!row) return null;
  const id = text(row, "id");
  const occurredAt = text(row, "occurredAt");
  const actor = text(row, "actor");
  const action = text(row, "action");
  const detail = text(row, "detail");
  const visibility = row.visibility === "internal" || row.visibility === "public" ? row.visibility : null;
  if (!id || !occurredAt || !actor || !action || !detail || !visibility) return null;
  if (!allowInternal && visibility !== "public") return null;
  return { id, occurredAt, actor, action, detail, visibility };
}

export function parseTenantComplaint(value: unknown): TenantComplaint | null {
  const row = asRecord(value);
  if (!row) return null;
  const id = text(row, "id");
  const subject = text(row, "subject");
  const description = text(row, "description");
  const category = text(row, "category");
  const status = text(row, "status");
  const complainantName = text(row, "complainantName");
  const complainantEmail = text(row, "complainantEmail");
  const createdAt = text(row, "createdAt");
  const updatedAt = text(row, "updatedAt");
  if (!id || !subject || !description || !category || !status || !complainantName || !complainantEmail || !createdAt || !updatedAt) {
    return null;
  }
  return {
    id,
    subject,
    description,
    category,
    status,
    complainantName,
    complainantEmail,
    complainantPhone: text(row, "complainantPhone") ?? "",
    leadCode: text(row, "leadCode"),
    leadName: text(row, "leadName"),
    assignee: text(row, "assignee") ?? "Unassigned",
    resolutionNote: text(row, "resolutionNote") ?? "",
    createdAt,
    updatedAt,
  };
}

export function parseTenantComplaintDetail(value: unknown): TenantComplaintDetail | null {
  const complaint = parseTenantComplaint(value);
  const row = asRecord(value);
  if (!complaint || !row || !Array.isArray(row.events)) return null;
  const events = row.events.map((event) => parseEvent(event, true));
  if (events.some((event) => event === null)) return null;
  return { ...complaint, events: events.filter((event): event is ComplaintEvent => event !== null) };
}

export function parseTenantComplaintList(value: unknown): TenantComplaint[] | null {
  const rows = typeof value === "string" ? parseJson(value) : value;
  if (!Array.isArray(rows)) return null;
  const complaints = rows.map((row) => parseTenantComplaint(row));
  if (complaints.some((complaint) => complaint === null)) return null;
  return complaints.filter((complaint): complaint is TenantComplaint => complaint !== null);
}

export function parsePublicComplaint(value: unknown): PublicComplaint | null {
  const row = asRecord(value);
  if (!row) return null;
  const id = text(row, "id");
  const subject = text(row, "subject");
  const category = text(row, "category");
  const status = text(row, "status");
  const createdAt = text(row, "createdAt");
  const updatedAt = text(row, "updatedAt");
  if (!id || !subject || !category || !status || !createdAt || !updatedAt || !Array.isArray(row.events)) return null;
  const events = row.events.map((event) => parseEvent(event, false));
  if (events.some((event) => event === null)) return null;
  return {
    id,
    leadCode: text(row, "leadCode"),
    subject,
    category,
    status,
    resolutionNote: text(row, "resolutionNote") ?? "",
    createdAt,
    updatedAt,
    events: events
      .filter((event): event is ComplaintEvent => event !== null)
      .map((event) => ({
        id: event.id,
        occurredAt: event.occurredAt,
        actor: event.actor,
        action: event.action,
        detail: event.detail,
      })),
  };
}

export function parsePublicCompany(value: unknown): { name: string; slug: string } | null {
  const row = asRecord(value);
  if (!row) return null;
  const name = text(row, "name");
  const slug = text(row, "slug");
  if (!name || !slug) return null;
  return { name, slug };
}

export function parsePublicComplaintCreated(value: unknown): { id: string; status: string; createdAt: string } | null {
  const row = asRecord(value);
  if (!row) return null;
  const id = text(row, "id");
  const status = text(row, "status");
  const createdAt = text(row, "createdAt");
  if (!id || !status || !createdAt) return null;
  return { id, status, createdAt };
}
