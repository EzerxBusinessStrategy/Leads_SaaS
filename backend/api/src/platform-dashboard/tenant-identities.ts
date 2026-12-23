export type PlatformIdentityStatus =
  | "active"
  | "must_change_password"
  | "banned"
  | "disabled"
  | "unlinked";

export type PlatformIdentityRecord = {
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

export type TenantAdminIdentitySource = {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  authUserId: string | null;
  mustChangePassword: boolean;
  createdAt: string;
};

export type TenantIdentityCompany = {
  id: string;
  name: string;
  slug: string;
};

export type AuthIdentitySnapshot = {
  id: string;
  lastSignInAt: string | null;
  bannedUntil: string | null;
  deletedAt: string | null;
  phone: string | null;
};

export function parseIdentityRecords(value: unknown): PlatformIdentityRecord[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((entry) => {
    const record = readIdentityRecord(entry);
    if (!record || seen.has(record.id)) return [];
    seen.add(record.id);
    return [record];
  });
}

export function buildIdentityRecords(
  admins: TenantAdminIdentitySource[],
  companies: TenantIdentityCompany[],
  authUsers: AuthIdentitySnapshot[],
  now = new Date(),
): PlatformIdentityRecord[] {
  const companyById = new Map(companies.map((company) => [company.id, company]));
  const authById = new Map(authUsers.map((user) => [user.id, user]));
  return admins
    .flatMap((admin) => {
      const company = companyById.get(admin.tenantId);
      if (!company) return [];
      const auth = admin.authUserId ? (authById.get(admin.authUserId) ?? null) : null;
      return [
        {
          id: admin.id,
          authUserId: admin.authUserId,
          name: admin.name,
          email: admin.email,
          mobile: auth?.phone ?? null,
          status: deriveIdentityStatus(admin, auth, now),
          membershipCount: 1,
          membershipRole: "administrator" as const,
          companyId: company.id,
          companyName: company.name,
          companySlug: company.slug,
          lastSignInAt: auth?.lastSignInAt ?? null,
          createdAt: admin.createdAt,
        },
      ];
    })
    .sort((left, right) => {
      const byCompany = left.companyName.localeCompare(right.companyName, undefined, {
        sensitivity: "base",
      });
      if (byCompany) return byCompany;
      return left.email.localeCompare(right.email, undefined, { sensitivity: "base" });
    });
}

export function deriveIdentityStatus(
  admin: Pick<TenantAdminIdentitySource, "authUserId" | "mustChangePassword">,
  auth: AuthIdentitySnapshot | null,
  now = new Date(),
): PlatformIdentityStatus {
  if (!admin.authUserId) return "unlinked";
  if (auth?.deletedAt) return "disabled";
  if (auth?.bannedUntil) {
    const bannedUntil = Date.parse(auth.bannedUntil);
    if (!Number.isNaN(bannedUntil) && bannedUntil > now.getTime()) return "banned";
  }
  if (admin.mustChangePassword) return "must_change_password";
  return "active";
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

export function identityMembershipLabel(role: PlatformIdentityRecord["membershipRole"]) {
  switch (role) {
    case "administrator":
      return "Administrator";
    default: {
      const exhaustive: never = role;
      return exhaustive;
    }
  }
}

function readIdentityRecord(value: unknown): PlatformIdentityRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.companyId !== "string") return null;
  if (typeof row.name !== "string" || typeof row.email !== "string") return null;
  if (typeof row.companyName !== "string" || typeof row.companySlug !== "string") return null;
  if (typeof row.createdAt !== "string") return null;
  if (typeof row.status !== "string" || !isIdentityStatus(row.status)) return null;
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
    status: row.status,
    membershipCount,
    membershipRole: "administrator",
    companyId: row.companyId,
    companyName: row.companyName,
    companySlug: row.companySlug,
    lastSignInAt,
    createdAt: row.createdAt,
  };
}

export function normalizeMobileNumber(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const compact = trimmed.replace(/[\s()-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact;
  if (/^[6-9]\d{9}$/.test(compact)) return `+91${compact}`;
  if (/^0[6-9]\d{9}$/.test(compact)) return `+91${compact.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(compact)) return `+${compact}`;
  return "";
}

function isIdentityStatus(value: string): value is PlatformIdentityStatus {
  return (
    value === "active" ||
    value === "must_change_password" ||
    value === "banned" ||
    value === "disabled" ||
    value === "unlinked"
  );
}

function readCount(value: unknown) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}
