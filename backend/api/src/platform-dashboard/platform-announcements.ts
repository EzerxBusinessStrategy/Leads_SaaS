export type AnnouncementKind = "Maintenance" | "Product update" | "Billing" | "Policy" | "Other";
export type AnnouncementAudience = "all_companies" | "company" | "plan";
export type AnnouncementStatus = "draft" | "scheduled" | "published" | "archived";

export type PlatformAnnouncement = {
  id: string;
  recordId: string;
  title: string;
  body: string;
  kind: AnnouncementKind;
  audience: AnnouncementAudience;
  tenantId: string | null;
  tenantCode: string | null;
  company: string | null;
  planName: string | null;
  status: AnnouncementStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  author: string;
  createdAt: string;
  updatedAt: string;
};

export type AnnouncementDraft = {
  title: string;
  body: string;
  kind: AnnouncementKind;
  audience: AnnouncementAudience;
  tenantId?: string;
  planName?: string;
  status: Exclude<AnnouncementStatus, "archived">;
  scheduledAt?: string;
};

export type AnnouncementUpdate = {
  title?: string;
  body?: string;
  kind?: AnnouncementKind;
  audience?: AnnouncementAudience;
  tenantId?: string | null;
  planName?: string | null;
  status?: AnnouncementStatus;
  scheduledAt?: string | null;
};

const kinds = new Set<AnnouncementKind>(["Maintenance", "Product update", "Billing", "Policy", "Other"]);
const audiences = new Set<AnnouncementAudience>(["all_companies", "company", "plan"]);
const statuses = new Set<AnnouncementStatus>(["draft", "scheduled", "published", "archived"]);
const createStatuses = new Set<Exclude<AnnouncementStatus, "archived">>(["draft", "scheduled", "published"]);

export function readAnnouncementCreate(body: Record<string, unknown>): AnnouncementDraft | string {
  const title = readText(body.title, 160);
  const text = readText(body.body, 4000);
  const kind = readKind(body.kind);
  const audience = readAudience(body.audience);
  const status = readCreateStatus(body.status ?? "draft");
  if (!title) return "Enter an announcement title.";
  if (!text) return "Write the announcement message.";
  if (!kind) return "Select an announcement type.";
  if (!audience) return "Select an audience.";
  if (!status) return "Select draft, schedule, or publish.";
  const draft: AnnouncementDraft = { title, body: text, kind, audience, status };
  if (audience === "company") {
    const tenantId = readText(body.tenantId, 80);
    if (!tenantId) return "Select a company for this announcement.";
    draft.tenantId = tenantId;
  }
  if (audience === "plan") {
    const planName = readText(body.planName, 80);
    if (!planName) return "Select a plan for this announcement.";
    draft.planName = planName;
  }
  if (status === "scheduled") {
    const scheduledAt = readFutureInstant(body.scheduledAt);
    if (!scheduledAt) return "Choose a future schedule time.";
    draft.scheduledAt = scheduledAt;
  }
  return draft;
}

export function readAnnouncementUpdate(body: Record<string, unknown>): AnnouncementUpdate | string {
  const draft: AnnouncementUpdate = {};
  if ("title" in body) {
    const title = readText(body.title, 160);
    if (!title) return "Enter an announcement title.";
    draft.title = title;
  }
  if ("body" in body) {
    const text = readText(body.body, 4000);
    if (!text) return "Write the announcement message.";
    draft.body = text;
  }
  if ("kind" in body) {
    const kind = readKind(body.kind);
    if (!kind) return "Select an announcement type.";
    draft.kind = kind;
  }
  if ("audience" in body) {
    const audience = readAudience(body.audience);
    if (!audience) return "Select an audience.";
    draft.audience = audience;
  }
  if ("tenantId" in body) {
    draft.tenantId = body.tenantId === null ? null : readText(body.tenantId, 80) || null;
  }
  if ("planName" in body) {
    draft.planName = body.planName === null ? null : readText(body.planName, 80) || null;
  }
  if ("status" in body) {
    const status = readStatus(body.status);
    if (!status) return "Select a valid announcement state.";
    draft.status = status;
  }
  if ("scheduledAt" in body) {
    draft.scheduledAt = body.scheduledAt === null ? null : readFutureInstant(body.scheduledAt);
    if (body.scheduledAt !== null && !draft.scheduledAt) return "Choose a future schedule time.";
  }
  if (draft.audience === "company" && !draft.tenantId) {
    return "Select a company for this announcement.";
  }
  if (draft.audience === "plan" && !draft.planName) {
    return "Select a plan for this announcement.";
  }
  if (
    !draft.title &&
    !draft.body &&
    !draft.kind &&
    !draft.audience &&
    draft.tenantId === undefined &&
    draft.planName === undefined &&
    !draft.status &&
    draft.scheduledAt === undefined
  ) {
    return "Change the announcement, audience, schedule, or state.";
  }
  if (draft.status === "scheduled" && !draft.scheduledAt) {
    return "Choose a future schedule time.";
  }
  return draft;
}

export function parsePlatformAnnouncementList(value: unknown): PlatformAnnouncement[] | null {
  const payload = parseJsonValue(value);
  if (!Array.isArray(payload)) return null;
  const announcements: PlatformAnnouncement[] = [];
  for (const entry of payload) {
    const announcement = readAnnouncement(entry);
    if (!announcement) return null;
    announcements.push(announcement);
  }
  return announcements;
}

export function parsePlatformAnnouncement(value: unknown): PlatformAnnouncement | null {
  return readAnnouncement(parseJsonValue(value));
}

export function announcementRpcMessage(error: { message?: string } | null) {
  const message = error?.message ?? "";
  if (/announcement_not_found/i.test(message)) {
    return { status: 404 as const, message: "Announcement was not found." };
  }
  if (/invalid_transition/i.test(message)) {
    return { status: 400 as const, message: "That state change is not allowed for this announcement." };
  }
  if (/invalid_announcement|invalid_tenant/i.test(message)) {
    return { status: 400 as const, message: "Enter valid announcement details." };
  }
  return { status: 503 as const, message: "Announcements are unavailable." };
}

function readAnnouncement(value: unknown): PlatformAnnouncement | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const kind = readKind(row.kind);
  const audience = readAudience(row.audience);
  const status = readStatus(row.status);
  if (
    typeof row.id !== "string" ||
    typeof row.recordId !== "string" ||
    typeof row.title !== "string" ||
    typeof row.body !== "string" ||
    typeof row.author !== "string" ||
    typeof row.createdAt !== "string" ||
    typeof row.updatedAt !== "string" ||
    !kind ||
    !audience ||
    !status
  ) {
    return null;
  }
  if (!isNullableString(row.tenantId) || !isNullableString(row.tenantCode) || !isNullableString(row.company)) {
    return null;
  }
  if (!isNullableString(row.planName) || !isNullableString(row.scheduledAt) || !isNullableString(row.publishedAt)) {
    return null;
  }
  return {
    id: row.id,
    recordId: row.recordId,
    title: row.title,
    body: row.body,
    kind,
    audience,
    tenantId: row.tenantId,
    tenantCode: row.tenantCode,
    company: row.company,
    planName: row.planName,
    status,
    scheduledAt: row.scheduledAt,
    publishedAt: row.publishedAt,
    author: row.author,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function readKind(value: unknown): AnnouncementKind | null {
  return typeof value === "string" && kinds.has(value as AnnouncementKind) ? (value as AnnouncementKind) : null;
}

function readAudience(value: unknown): AnnouncementAudience | null {
  return typeof value === "string" && audiences.has(value as AnnouncementAudience)
    ? (value as AnnouncementAudience)
    : null;
}

function readStatus(value: unknown): AnnouncementStatus | null {
  return typeof value === "string" && statuses.has(value as AnnouncementStatus)
    ? (value as AnnouncementStatus)
    : null;
}

function readCreateStatus(value: unknown): Exclude<AnnouncementStatus, "archived"> | null {
  return typeof value === "string" && createStatuses.has(value as Exclude<AnnouncementStatus, "archived">)
    ? (value as Exclude<AnnouncementStatus, "archived">)
    : null;
}

function readText(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  const text = value.trim();
  return text && text.length <= max ? text : "";
}

function readFutureInstant(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) return "";
  return date.toISOString();
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function parseJsonValue(value: unknown) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
