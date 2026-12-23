import type { PlatformRow } from "./data";

export type PlatformIdentityStatus =
  | "active"
  | "must_change_password"
  | "banned"
  | "disabled"
  | "unlinked";

export type PlatformIdentity = {
  id: string;
  authUserId: string | null;
  name: string;
  email: string;
  mobile: string | null;
  status: PlatformIdentityStatus;
  membershipCount: number;
  membershipRole: "administrator";
  companyId: string;
  companyName: string;
  companySlug: string;
  lastSignInAt: string | null;
  createdAt: string;
};

const statuses = new Set([
  "active",
  "must_change_password",
  "banned",
  "disabled",
  "unlinked",
]);
const platformTimeZone = "Asia/Kolkata";

export function parsePlatformIdentityList(value: unknown): PlatformIdentity[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const identities = (value as { identities?: unknown }).identities;
  if (!Array.isArray(identities)) return [];
  const seen = new Set<string>();
  return identities.flatMap((entry) => {
    const identity = readIdentity(entry);
    if (!identity || seen.has(identity.id)) return [];
    seen.add(identity.id);
    return [identity];
  });
}

export function identityDirectoryRow(identity: PlatformIdentity): PlatformRow {
  return {
    id: identity.id,
    name: identity.name,
    email: identity.email,
    mobile: identity.mobile ?? "—",
    identity: identity.authUserId ?? "—",
    status: identityStatusLabel(identity.status),
    statusKey: identity.status,
    companies: String(identity.membershipCount),
    membership: identityMembershipLabel(identity.membershipRole),
    membershipKey: identity.membershipRole,
    company: identity.companyName,
    companyId: identity.companyId,
    slug: identity.companySlug,
    lastSeen: identity.lastSignInAt ? formatIstDateTime(identity.lastSignInAt) : "—",
    lastSeenDate: identity.lastSignInAt ? formatIstDateKey(identity.lastSignInAt) : "",
    tenant: identity.companyName,
  };
}

export function identityStatusLabel(status: PlatformIdentityStatus) {
  switch (status) {
    case "active":
      return "Active";
    case "must_change_password":
      return "Must change password";
    case "banned":
      return "Banned";
    case "disabled":
      return "Disabled";
    case "unlinked":
      return "Unlinked";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function identityMembershipLabel(role: PlatformIdentity["membershipRole"]) {
  switch (role) {
    case "administrator":
      return "Administrator";
    default: {
      const exhaustive: never = role;
      return exhaustive;
    }
  }
}

function readIdentity(value: unknown): PlatformIdentity | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.companyId !== "string") return null;
  if (typeof row.name !== "string" || typeof row.email !== "string") return null;
  if (typeof row.companyName !== "string" || typeof row.companySlug !== "string") return null;
  if (typeof row.createdAt !== "string") return null;
  if (typeof row.status !== "string" || !statuses.has(row.status)) return null;
  if (row.membershipRole !== "administrator") return null;
  const membershipCount = readCount(row.membershipCount);
  if (membershipCount === null || membershipCount < 1) return null;
  const authUserId =
    row.authUserId === undefined || row.authUserId === null ? null : row.authUserId;
  if (authUserId !== null && typeof authUserId !== "string") return null;
  const lastSignInAt =
    row.lastSignInAt === undefined || row.lastSignInAt === null ? null : row.lastSignInAt;
  if (lastSignInAt !== null && typeof lastSignInAt !== "string") return null;
  const mobile = row.mobile === undefined || row.mobile === null ? null : row.mobile;
  if (mobile !== null && typeof mobile !== "string") return null;
  return {
    id: row.id,
    authUserId,
    name: row.name,
    email: row.email,
    mobile,
    status: row.status as PlatformIdentityStatus,
    membershipCount,
    membershipRole: "administrator",
    companyId: row.companyId,
    companyName: row.companyName,
    companySlug: row.companySlug,
    lastSignInAt,
    createdAt: row.createdAt,
  };
}

function readCount(value: unknown) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function formatIstDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: platformTimeZone,
  }).format(date);
}

function formatIstDateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: platformTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
