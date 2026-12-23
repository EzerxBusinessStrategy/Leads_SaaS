export type AdministratorRole = "Super Admin" | "Technical Administrator" | "Auditor";
export type AdministratorStatus = "invited" | "active" | "suspended" | "revoked";
export type AdministratorMfa = "Enrolled" | "Not enrolled";

export type PlatformAdministrator = {
  id: string;
  recordId: string;
  authUserId: string;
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

export type PublicPlatformAdministrator = Omit<PlatformAdministrator, "authUserId">;

export function toPublicAdministrator(administrator: PlatformAdministrator): PublicPlatformAdministrator {
  return {
    id: administrator.id,
    recordId: administrator.recordId,
    name: administrator.name,
    email: administrator.email,
    role: administrator.role,
    status: administrator.status,
    mfa: administrator.mfa,
    mustChangePassword: administrator.mustChangePassword,
    lastLoginAt: administrator.lastLoginAt,
    invitedAt: administrator.invitedAt,
    activatedAt: administrator.activatedAt,
    createdAt: administrator.createdAt,
    updatedAt: administrator.updatedAt,
  };
}

export type AdministratorInvite = {
  name: string;
  email: string;
  role: AdministratorRole;
  temporaryPassword: string;
};

export type AdministratorUpdate = {
  name?: string;
  role?: AdministratorRole;
  status?: AdministratorStatus;
};

export type AdministratorRoleCard = {
  role: AdministratorRole;
  summary: string;
  canWrite: boolean;
  canManageAdministrators: boolean;
};

export const administratorRoles: AdministratorRoleCard[] = [
  {
    role: "Super Admin",
    summary: "Full platform operations, including inviting operators and changing roles.",
    canWrite: true,
    canManageAdministrators: true,
  },
  {
    role: "Technical Administrator",
    summary: "Platform operations and company metadata. Cannot invite operators or change roles.",
    canWrite: true,
    canManageAdministrators: false,
  },
  {
    role: "Auditor",
    summary: "Read-only platform directories. Cannot change platform records or tenant business data.",
    canWrite: false,
    canManageAdministrators: false,
  },
];

const roles = new Set<AdministratorRole>(administratorRoles.map((item) => item.role));
const statuses = new Set<AdministratorStatus>(["invited", "active", "suspended", "revoked"]);
const mfaValues = new Set<AdministratorMfa>(["Enrolled", "Not enrolled"]);

export function canWritePlatform(role: AdministratorRole) {
  switch (role) {
    case "Super Admin":
    case "Technical Administrator":
      return true;
    case "Auditor":
      return false;
    default: {
      const exhaustive: never = role;
      return exhaustive;
    }
  }
}

export function canManageAdministrators(role: AdministratorRole) {
  switch (role) {
    case "Super Admin":
      return true;
    case "Technical Administrator":
    case "Auditor":
      return false;
    default: {
      const exhaustive: never = role;
      return exhaustive;
    }
  }
}

export function readAdministratorInvite(body: Record<string, unknown>): AdministratorInvite | string {
  const name = readText(body.name, 160);
  const email = readEmail(body.email);
  const role = readRole(body.role);
  const temporaryPassword = readPassword(body.temporaryPassword);
  if (!name) return "Enter the administrator name.";
  if (!email) return "Enter a valid administrator email.";
  if (!role) return "Select a platform role.";
  if (!temporaryPassword) return "Enter a temporary password of at least 12 characters.";
  return { name, email, role, temporaryPassword };
}

export function readAdministratorUpdate(body: Record<string, unknown>): AdministratorUpdate | string {
  const update: AdministratorUpdate = {};
  if (body.name !== undefined) {
    const name = readText(body.name, 160);
    if (!name) return "Enter the administrator name.";
    update.name = name;
  }
  if (body.role !== undefined) {
    const role = readRole(body.role);
    if (!role) return "Select a platform role.";
    update.role = role;
  }
  if (body.status !== undefined) {
    const status = readStatus(body.status);
    if (!status) return "Select a valid administrator status.";
    update.status = status;
  }
  if (!Object.keys(update).length) return "Change the administrator name, role, or status.";
  return update;
}

export function parsePlatformAdministrator(value: unknown): PlatformAdministrator | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.recordId !== "string" ||
    typeof row.authUserId !== "string" ||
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
    authUserId: row.authUserId,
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

export function parsePlatformAdministratorList(value: unknown): PlatformAdministrator[] | null {
  if (!Array.isArray(value)) return null;
  const parsed: PlatformAdministrator[] = [];
  for (const entry of value) {
    const administrator = parsePlatformAdministrator(entry);
    if (!administrator) return null;
    parsed.push(administrator);
  }
  return parsed;
}

export function administratorRpcMessage(error: { code?: string; message?: string } | null) {
  const message = error?.message?.toLowerCase() ?? "";
  if (error?.code === "P0002" || message.includes("administrator_not_found")) {
    return { status: 404, message: "Administrator was not found." };
  }
  if (error?.code === "23505" || message.includes("administrator_exists")) {
    return { status: 409, message: "An administrator with that email already exists." };
  }
  if (message.includes("last_super_admin")) {
    return { status: 409, message: "Keep at least one Super Admin who can sign in." };
  }
  if (message.includes("administrator_password_required")) {
    return { status: 400, message: "This administrator must change the temporary password before activation." };
  }
  if (error?.code === "22023" || message.includes("invalid_administrator")) {
    return { status: 400, message: "Check the administrator details." };
  }
  return { status: 503, message: "Administrators are unavailable." };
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

function readPassword(value: unknown) {
  if (typeof value !== "string") return "";
  return value.length >= 12 && value.length <= 72 ? value : "";
}

function readRole(value: unknown): AdministratorRole | null {
  return typeof value === "string" && roles.has(value as AdministratorRole) ? (value as AdministratorRole) : null;
}

function readStatus(value: unknown): AdministratorStatus | null {
  return typeof value === "string" && statuses.has(value as AdministratorStatus)
    ? (value as AdministratorStatus)
    : null;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}
