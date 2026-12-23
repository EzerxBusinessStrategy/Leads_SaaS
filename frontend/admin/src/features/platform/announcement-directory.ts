import type { PlatformRow } from "./data";
import { formatIstDateTime } from "./tenant-history";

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

export type AnnouncementTenantOption = {
  id: string;
  name: string;
  slug: string;
  tenantCode: string;
};

export const announcementKinds: AnnouncementKind[] = [
  "Maintenance",
  "Product update",
  "Billing",
  "Policy",
  "Other",
];

const kinds = new Set<AnnouncementKind>(announcementKinds);
const audiences = new Set<AnnouncementAudience>(["all_companies", "company", "plan"]);
const statuses = new Set<AnnouncementStatus>(["draft", "scheduled", "published", "archived"]);

export function parsePlatformAnnouncementList(value: unknown): PlatformAnnouncement[] | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const announcements = (value as { announcements?: unknown }).announcements;
  if (!Array.isArray(announcements)) return null;
  const parsed: PlatformAnnouncement[] = [];
  for (const entry of announcements) {
    const announcement = readAnnouncement(entry);
    if (!announcement) return null;
    parsed.push(announcement);
  }
  return parsed;
}

export function parsePlatformAnnouncementDetail(value: unknown): PlatformAnnouncement | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return readAnnouncement((value as { announcement?: unknown }).announcement);
}

export function announcementDirectoryRow(announcement: PlatformAnnouncement): PlatformRow {
  return {
    id: announcement.id,
    recordId: announcement.recordId,
    title: announcement.title,
    type: announcement.kind,
    audience: formatAnnouncementAudience(announcement),
    status: formatAnnouncementStatus(announcement.status),
    scheduled: announcement.scheduledAt ? formatIstDateTime(announcement.scheduledAt) : "—",
    author: announcement.author,
    updated: formatIstDateTime(announcement.updatedAt),
    companyId: announcement.tenantId ?? "",
    company: announcement.company ?? "",
    tenant: announcement.tenantCode ?? "",
  };
}

export function announcementSummary(announcements: PlatformAnnouncement[]) {
  return {
    draft: announcements.filter((item) => item.status === "draft").length,
    scheduled: announcements.filter((item) => item.status === "scheduled").length,
    published: announcements.filter((item) => item.status === "published").length,
    archived: announcements.filter((item) => item.status === "archived").length,
  };
}

export function formatAnnouncementStatus(status: AnnouncementStatus) {
  switch (status) {
    case "draft":
      return "Draft";
    case "scheduled":
      return "Scheduled";
    case "published":
      return "Published";
    case "archived":
      return "Archived";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function formatAnnouncementAudience(announcement: PlatformAnnouncement) {
  switch (announcement.audience) {
    case "all_companies":
      return "All companies";
    case "company":
      return announcement.company ?? "One company";
    case "plan":
      return announcement.planName ? `${announcement.planName} plan` : "One plan";
    default: {
      const exhaustive: never = announcement.audience;
      return exhaustive;
    }
  }
}

export function istLocalToIso(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return "";
  const date = new Date(`${value}:00+05:30`);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

export function isoToIstLocal(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${read("year")}-${read("month")}-${read("day")}T${read("hour")}:${read("minute")}`;
}

function readAnnouncement(value: unknown): PlatformAnnouncement | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.recordId !== "string" ||
    typeof row.title !== "string" ||
    typeof row.body !== "string" ||
    typeof row.author !== "string" ||
    typeof row.createdAt !== "string" ||
    typeof row.updatedAt !== "string" ||
    typeof row.kind !== "string" ||
    !kinds.has(row.kind as AnnouncementKind) ||
    typeof row.audience !== "string" ||
    !audiences.has(row.audience as AnnouncementAudience) ||
    typeof row.status !== "string" ||
    !statuses.has(row.status as AnnouncementStatus)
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
    kind: row.kind as AnnouncementKind,
    audience: row.audience as AnnouncementAudience,
    tenantId: row.tenantId,
    tenantCode: row.tenantCode,
    company: row.company,
    planName: row.planName,
    status: row.status as AnnouncementStatus,
    scheduledAt: row.scheduledAt,
    publishedAt: row.publishedAt,
    author: row.author,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}
