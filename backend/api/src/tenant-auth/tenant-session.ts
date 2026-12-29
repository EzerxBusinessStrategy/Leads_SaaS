export type TenantWorkspaceRole = "company_admin" | "employee";

export type TenantAdminLoginRecord = {
  adminId: string;
  tenantId: string;
  passwordHash: string | null;
  status: string;
  mustChangePassword: boolean;
  adminEmail: string;
  role: TenantWorkspaceRole;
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
  role: TenantWorkspaceRole;
  featurePaths: string[];
};

export function readTenantAdminLoginRecord(value: unknown): TenantAdminLoginRecord | null {
  const row = typeof value === "string" ? parseJson(value) : value;
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const record = row as Record<string, unknown>;
  const role = readRole(record.role);
  if (
    typeof record.adminId !== "string" ||
    typeof record.tenantId !== "string" ||
    !(record.passwordHash === null || typeof record.passwordHash === "string") ||
    typeof record.status !== "string" ||
    typeof record.mustChangePassword !== "boolean" ||
    typeof record.adminEmail !== "string" ||
    !role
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
    role,
  };
}

export function readTenantAdminSession(value: unknown): TenantAdminSession | null {
  const row = typeof value === "string" ? parseJson(value) : value;
  if (!row || typeof row !== "object" || Array.isArray(row)) return null;
  const record = row as Record<string, unknown>;
  const role = readRole(record.role);
  const featurePaths = readFeaturePaths(record.featurePaths);
  if (
    typeof record.tenantId !== "string" ||
    typeof record.tenantName !== "string" ||
    typeof record.slug !== "string" ||
    typeof record.planName !== "string" ||
    typeof record.status !== "string" ||
    typeof record.adminId !== "string" ||
    typeof record.adminName !== "string" ||
    typeof record.adminEmail !== "string" ||
    typeof record.mustChangePassword !== "boolean" ||
    !role ||
    !featurePaths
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
    role,
    featurePaths,
  };
}

function readRole(value: unknown): TenantWorkspaceRole | null {
  if (value === undefined) return "company_admin";
  if (value === "company_admin" || value === "employee") return value;
  return null;
}

function readFeaturePaths(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((path) => typeof path !== "string")) return null;
  return value;
}

function parseJson(value: string) {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}
