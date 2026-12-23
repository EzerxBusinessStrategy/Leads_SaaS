export type TenantAdminLoginRecord = {
  adminId: string;
  tenantId: string;
  passwordHash: string | null;
  status: string;
  mustChangePassword: boolean;
  adminEmail: string;
};

export type TenantAdminSession = {
  tenantId: string;
  tenantName: string;
  slug: string;
  planName: string;
  status: string;
  adminId: string;
  adminName: string;
  adminEmail: string;
  mustChangePassword: boolean;
};

export function readTenantAdminLoginRecord(value: unknown): TenantAdminLoginRecord | null {
  const row = typeof value === "string" ? parseJson(value) : value;
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const record = row as Record<string, unknown>;
  if (
    typeof record.adminId !== "string" ||
    typeof record.tenantId !== "string" ||
    !(record.passwordHash === null || typeof record.passwordHash === "string") ||
    typeof record.status !== "string" ||
    typeof record.mustChangePassword !== "boolean" ||
    typeof record.adminEmail !== "string"
  ) {
    return null;
  }
  return {
    adminId: record.adminId,
    tenantId: record.tenantId,
    passwordHash: record.passwordHash,
    status: record.status,
    mustChangePassword: record.mustChangePassword,
    adminEmail: record.adminEmail,
  };
}

export function readTenantAdminSession(value: unknown): TenantAdminSession | null {
  const row = typeof value === "string" ? parseJson(value) : value;
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const record = row as Record<string, unknown>;
  if (
    typeof record.tenantId !== "string" ||
    typeof record.tenantName !== "string" ||
    typeof record.slug !== "string" ||
    typeof record.planName !== "string" ||
    typeof record.status !== "string" ||
    typeof record.adminId !== "string" ||
    typeof record.adminName !== "string" ||
    typeof record.adminEmail !== "string" ||
    typeof record.mustChangePassword !== "boolean"
  ) {
    return null;
  }
  return {
    tenantId: record.tenantId,
    tenantName: record.tenantName,
    slug: record.slug,
    planName: record.planName,
    status: record.status,
    adminId: record.adminId,
    adminName: record.adminName,
    adminEmail: record.adminEmail,
    mustChangePassword: record.mustChangePassword,
  };
}

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
