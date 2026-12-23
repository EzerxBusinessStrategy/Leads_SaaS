import type { PlatformRow } from "./data";
import { formatIstDateTime } from "./tenant-history";

export type AdministratorRole = "Super Admin" | "Technical Administrator" | "Auditor";
export type AdministratorStatus = "invited" | "active" | "suspended" | "revoked";
export type AdministratorMfa = "Enrolled" | "Not enrolled";

export type PlatformAdministrator = {
  id: string;
  recordId: string;
  name: string;
  email: string;
  role: AdministratorRole;
  status: AdministratorStatus;
  mfa: AdministratorMfa;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  invitedAt: string | null;
  activatedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdministratorRoleCard = {
  role: AdministratorRole;
  summary: string;
  canWrite: boolean;
  canManageAdministrators: boolean;
};

export type AdministratorViewer = {
  id: string | null;
  role: AdministratorRole | null;
  canWrite: boolean;
  canManageAdministrators: boolean;
};

export const administratorRoleOptions: AdministratorRole[] = [
  "Super Admin",
  "Technical Administrator",
  "Auditor",
];

const roles = new Set<AdministratorRole>(administratorRoleOptions);
const statuses = new Set<AdministratorStatus>(["invited", "active", "suspended", "revoked"]);
const mfaValues = new Set<AdministratorMfa>(["Enrolled", "Not enrolled"]);

export function parsePlatformAdministratorList(value: unknown): PlatformAdministrator[] | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const administrators = (value as { administrators?: unknown }).administrators;
  if (!Array.isArray(administrators)) return null;
  const parsed: PlatformAdministrator[] = [];
  for (const entry of administrators) {
    const administrator = readAdministrator(entry);
    if (!administrator) return null;
    parsed.push(administrator);
  }
  return parsed;
}

export function parsePlatformAdministratorDetail(value: unknown): PlatformAdministrator | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return readAdministrator((value as { administrator?: unknown }).administrator);
}

export function parseAdministratorRoles(value: unknown): AdministratorRoleCard[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const rolesValue = (value as { roles?: unknown }).roles;
  if (!Array.isArray(rolesValue)) return [];
  return rolesValue.flatMap((entry) => {
    const role = readRoleCard(entry);
    return role ? [role] : [];
  });
}

export function parseAdministratorViewer(value: unknown): AdministratorViewer {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { id: null, role: null, canWrite: false, canManageAdministrators: false };
  }
  const viewer = (value as { viewer?: unknown }).viewer;
  if (!viewer || typeof viewer !== "object" || Array.isArray(viewer)) {
    return { id: null, role: null, canWrite: false, canManageAdministrators: false };
  }
  const row = viewer as Record<string, unknown>;
  const role = typeof row.role === "string" && roles.has(row.role as AdministratorRole) ? (row.role as AdministratorRole) : null;
  return {
    id: typeof row.id === "string" ? row.id : null,
    role,
    canWrite: row.canWrite === true,
    canManageAdministrators: row.canManageAdministrators === true,
  };
}

export function administratorDirectoryRow(administrator: PlatformAdministrator): PlatformRow {
  return {
    id: administrator.id,
    recordId: administrator.recordId,
    name: administrator.name,
    email: administrator.email,
    role: administrator.role,
    status: formatAdministratorStatus(administrator.status),
    mfa: administrator.mfa,
    lastLogin: administrator.lastLoginAt ? formatIstDateTime(administrator.lastLoginAt) : "—",
  };
}

export function administratorSummary(administrators: PlatformAdministrator[]) {
  return {
    active: administrators.filter((item) => item.status === "active").length,
    invited: administrators.filter((item) => item.status === "invited").length,
    suspended: administrators.filter((item) => item.status === "suspended" || item.status === "revoked").length,
    mfa: administrators.filter((item) => item.mfa === "Enrolled").length,
  };
}

export function formatAdministratorStatus(status: AdministratorStatus) {
  switch (status) {
    case "invited":
      return "Invited";
    case "active":
      return "Active";
    case "suspended":
      return "Suspended";
    case "revoked":
      return "Revoked";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function administratorTemporaryPasswordError(value: string) {
  if (value.length < 12) return "Enter a temporary password of at least 12 characters.";
  if (value.length > 72) return "Use a temporary password of 72 characters or fewer.";
  return "";
}

function readAdministrator(value: unknown): PlatformAdministrator | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.recordId !== "string" ||
    typeof row.name !== "string" ||
    typeof row.email !== "string" ||
    typeof row.role !== "string" ||
    !roles.has(row.role as AdministratorRole) ||
    typeof row.status !== "string" ||
    !statuses.has(row.status as AdministratorStatus) ||
    typeof row.mfa !== "string" ||
    !mfaValues.has(row.mfa as AdministratorMfa) ||
    typeof row.mustChangePassword !== "boolean" ||
    typeof row.createdAt !== "string" ||
    typeof row.updatedAt !== "string" ||
    !isNullableString(row.lastLoginAt) ||
    !isNullableString(row.invitedAt) ||
    !isNullableString(row.activatedAt)
  ) {
    return null;
  }
  return {
    id: row.id,
    recordId: row.recordId,
    name: row.name,
    email: row.email,
    role: row.role as AdministratorRole,
    status: row.status as AdministratorStatus,
    mfa: row.mfa as AdministratorMfa,
    mustChangePassword: row.mustChangePassword,
    lastLoginAt: row.lastLoginAt,
    invitedAt: row.invitedAt,
    activatedAt: row.activatedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function readRoleCard(value: unknown): AdministratorRoleCard | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.role !== "string" ||
    !roles.has(row.role as AdministratorRole) ||
    typeof row.summary !== "string" ||
    typeof row.canWrite !== "boolean" ||
    typeof row.canManageAdministrators !== "boolean"
  ) {
    return null;
  }
  return {
    role: row.role as AdministratorRole,
    summary: row.summary,
    canWrite: row.canWrite,
    canManageAdministrators: row.canManageAdministrators,
  };
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}
